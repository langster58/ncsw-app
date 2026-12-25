const { test } = require("node:test");
const assert = require("node:assert/strict");
const { designs, load } = require("../lib/enclosure-pages");
const { parsePreset, startingBox, hasRequestedDriver } = require("../src/lib/enclosure-preset.ts");
const { deriveDriver, solveAt, voltsForWatts, LITERS_PER_FT3 } = require("../src/lib/driver-model.ts");

// Arithmetic fixture only. No catalog connection or product data required.
const input = {
  slug: "test-12-d2", brand: "Test", model: "Fixture", driver_size: "12",
  fs_hz: 30, qts: 0.4, vas_l: 40, sd_cm2: 450, xmax_mm: 12, rms_watts: 500, re_ohm: 4,
  sealed_design_vb_ft3: 1.25, ported_design_vb_ft3: 2, ported_fb_hz: 32,
};
const parse = url => parsePreset(Object.fromEntries(new URL(url, "https://example.org").searchParams));

test("each canonical URL loads its own alignment, power and total volume", () => {
  const pages = designs(input);
  assert.equal(new Set(pages.map(p => p.path)).size, 4);
  for (const page of pages) {
    const p = parse(page.url);
    assert.equal(p.driver, input.slug);
    assert.equal(page.id, [p.driver, p.count === 2 ? "dual" : "single", p.mode].join("-"));
    const settings = startingBox(p, {rmsWatts:500, sealedVbFt3:0.8, vbFt3:1, fbHz:30, portCount:1}, 2);
    assert.equal(settings.driveW, 500*p.count);
    const ported = p.mode === "ported";
    const volume = ported ? settings.vbFt3 : settings.sealedVbFt3;
    assert.equal(volume, (ported ? 2 : 1.25)*p.count);
    if (ported) assert.equal(settings.fbHz,32);
    const d = deriveDriver({fsHz:30,qts:0.4,qes:0.45,vasL:40,sdCm2:450,xmaxMm:12,rmsWatts:500,reOhm:4});
    const alignment = {kind:p.mode, vbL:volume*LITERS_PER_FT3/p.count,fbHz:settings.fbHz};
    const result = solveAt(d, alignment, 40, voltsForWatts(d.ts, settings.driveW/p.count));
    assert.ok(Number.isFinite(result.spl) && result.excursion>0);
    assert.equal(result.portFlow>0,ported);
  }
});
test("missing specs, unsupported designs and absent tuning do not create pages",()=>{
  assert.equal(designs({...input, qts:null}).length,0);
  assert.equal(designs({...input, cat_sealed:false, ported_fb_hz:null}).length,0);
  assert.equal(designs({...input, sealed_design_vb_ft3:22}).length,2);
  assert.equal(designs({...input, slug:"bad/path"}).length,0);
});
test("invalid modeler links fail closed",async()=>{
  const url=designs(input).find(p=>p.mode==="ported").url;
  for(const changed of [url.replace("32","100"),url.replace("count=1","count=0"),url.replace("volume=2","volume=-1"),url.replace("test-12-d2","")])
    assert.equal(parse(changed),null);
  assert.equal(hasRequestedDriver([input], "retired-12"), false);
  assert.equal(hasRequestedDriver([input], input.slug), true);
  assert.deepEqual(await load("bad/slug"),[]);
});
