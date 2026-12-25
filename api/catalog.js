const {
  groups,
  families,
  label,
  path,
  links,
  valid,
} = require("../lib/catalog");
const { query, approvedRows, project } = require("../lib/installations");
const site = "https://northcoastsoundworks.com";
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const category = (c) => "/catalog/" + c.replaceAll("_", "-");
const link = (url, name) => `<a href="${esc(url)}">${esc(name)} →</a>`;
const groupLink = (c) => link(category(c), groups[c][0]);
const key = (c, r) => c + "/" + (r.slug || r.id);
const filterBox =
  '<label class="filter">Find a model or version<input type="search" id="catalogSearch" placeholder="Search this list" autocomplete="off"></label><span role="status" id="matchCount"></span><script defer src="/catalog-search.js"></script>';
const grid = (items) => `<div class="links">${items.join("")}</div>`;
const specs = {
  driver_size: "Driver size",
  driver_count: "Driver count",
  volume_ft3: "Volume (ft³)",
  rms_watts: "RMS power (W)",
  impedance: "Impedance",
  nominal_impedance_ohm: "Nominal impedance (Ω)",
  fs_hz: "Resonance (Hz)",
  channels: "Channels",
  rms_power: "Rated output",
  amp_class: "Amplifier class",
  inputs: "Inputs",
  outputs: "Outputs",
  chemistry: "Chemistry",
  capacity_ah: "Capacity (Ah)",
  voltage_v: "Voltage (V)",
  category: "Category",
  kind: "Type",
  radio_opening: "Radio opening",
  alignment: "Alignment",
  subwoofer_quantity: "Subwoofers",
  front_sub_quantity: "Front subwoofers",
  bass_installation: "Bass alignment",
};
function facts(r) {
  const values = Object.entries(specs).filter(
    ([k]) => r[k] != null && r[k] !== "" && typeof r[k] !== "object",
  );
  return values.length
    ? "<dl>" +
        values
          .map(
            ([k, name]) => `<div><dt>${name}</dt><dd>${esc(r[k])}</dd></div>`,
          )
          .join("") +
        "</dl>"
    : "";
}
function work(w, k) {
  return `<article>${w.photo ? `<figure><img loading="lazy" alt="${esc(w.title)}" src="${w.photo}">${w.enhanced ? "<figcaption>Digitally enhanced photograph</figcaption>" : ""}</figure>` : ""}<section><h2>${esc(w.title)}</h2><p>${esc(w.summary)}</p>${w.video ? `<video controls playsinline preload="none" src="${w.video}"></video>` : ""}${link("/enquire?catalog=" + encodeURIComponent(k) + "&example=" + w.id, "Ask about this work")}</section></article>`;
}
function render(res, url, title, description, body, index = true) {
  const full = esc(title + " | North Coast Soundworks");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!index) res.setHeader("X-Robots-Tag", "noindex, follow");
  res
    .status(200)
    .end(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${full}</title><link rel="canonical" href="${site + url}"><meta name="description" content="${esc(description)}"><link rel="stylesheet" href="/studio-info.css"><link rel="stylesheet" href="/installations.css"><link rel="stylesheet" href="/catalog.css"><script src="/search-entry.js"></script><script type="module" src="/kit.mjs"></script></head><body><main><header><a href="/"><img src="/brand/NCSW-wordmark.svg" alt="North Coast Soundworks"></a><a href="/catalog">System and component catalog</a></header>${body}<footer><a href="/#find">Find your car</a><a href="/installations">Workshop installations</a><a href="/enquire">Ask about your vehicle</a></footer></main></body></html>`,
    );
}
const enclosures = require("../lib/enclosure-pages");
async function enclosurePage(res, item, missing) {
  const pages = await enclosures.load(item);
  if (item === undefined) {
    return render(res, enclosures.base, "Subwoofer enclosure simulations",
      "Find a driver and explore its sealed and ported enclosure simulations.",
      '<h1>Subwoofer enclosure simulations</h1><p>Find a driver, then choose a box to explore its frequency response and cone travel.</p>' +
      filterBox + grid(pages.map(p => link(p.path, p.title))), pages.length > 0);
  }
  const p = pages.find(page => page.id === item);
  if (!p) return missing();
  const r = p.row;
  const volume = p.total + " ft³ net" + (p.tuning ? " tuned to " + p.tuning + " Hz" : "");
  const intro = "Model " + (p.count === 1 ? "one driver" : "two identical drivers") +
    " in " + volume + " at " + p.watts + " W total. Compare response and excursion as you change the box.";
  const peers = pages.filter(page => page.id !== item);
  const facts = [["Net volume", volume], ["Input per driver", Number(r.rms_watts) + " W"],
    ["Fs", Number(r.fs_hz) + " Hz"], ["Qts", Number(r.qts)], ["Vas", Number(r.vas_l) + " L"],
    ["Modeled Xmax", p.travel + " mm"]];
  return render(res, p.path, p.title, intro,
    link(enclosures.base, "All enclosure simulations") +
    '<h1>' + esc(p.title) + '</h1><p>' + esc(intro) + '</p>' +
    '<p>' + link(p.url, "Open full modeler") + '</p>' +
    '<iframe title="' + esc(p.title) + '" src="' + esc(p.url + "&embed=1") +
    '" style="width:100%;height:82vh;min-height:540px;border:0;display:block"></iframe>' +
    '<h2>Starting values</h2><dl>' + facts.map(([k,v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join("") +
    '</dl><p>Airspace excludes the driver, bracing and any ports. The model assumes half-space at one meter with no cabin gain. Check excursion before choosing amplifier power. This simulation does not establish physical fit.</p>' +
    '<h2>Compare this driver</h2>' + grid(peers.map(page => link(page.path, page.title))));
}
const { read, context } = require("../lib/catalog-context");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  const { group, item } = req.query;
  const missing = () => res.status(404).end("Catalog item unavailable");
  try {
    if (group === "enclosures") return await enclosurePage(res, item, missing);
    if (group === undefined && item === undefined) {
      const rows = await read("systems");
      const desc =
        "Start with a sound system, then explore the components and installation options that fit your vehicle.";
      return render(
        res,
        "/catalog",
        "System and component catalog",
        desc,
        `<h1>Build your system</h1><p>${desc}</p><h2>System families</h2>${grid(rows.map((r) => link(path(key("systems", r)), label("systems", r))))}<h2>Explore the catalog</h2>${grid(
          [link(enclosures.base, "Subwoofer enclosure simulations"), ...Object.keys(groups)
            .filter((c) => c !== "systems")
            .map(groupLink)],
        )}`,
      );
    }
    if (typeof group !== "string" || !/^[a-z-]+$/.test(group)) return missing();
    const c = group.replaceAll("-", "_");
    if (
      !Object.hasOwn(groups, c) ||
      (item !== undefined &&
        (typeof item !== "string" || !valid(item) || item.length > 200))
    )
      return missing();
    const name = groups[c][0];
    if (!item) {
      const rows = await read(c);
      const desc =
        "Browse " +
        name.toLowerCase() +
        " for North Coast Soundworks installations.";
      const sections = new Map();
      for (const r of rows) {
        const heading =
          c === "system_versions" ? label("systems", { id: r.system }) : "";
        if (!sections.has(heading)) sections.set(heading, []);
        sections.get(heading).push(link(path(key(c, r)), label(c, r)));
      }
      return render(
        res,
        category(c),
        name,
        desc,
        `<h1>${esc(name)}</h1><p>${rows.length} catalog entries</p>${rows.length > 10 ? filterBox : ""}${[...sections].map(([h, items]) => (h ? "<h2>" + esc(h) + "</h2>" : "") + grid(items)).join("")}`,
      );
    }
    const url = path(c + "/" + item);
    if (!url) return missing();
    if (url.startsWith("/installations/")) return res.redirect(308, url);
    const [r] = await read(c, item);
    if (!r || key(c, r) !== c + "/" + item) return missing();
    const title = label(c, r),
      k = key(c, r);
    const [rows, versions] = await Promise.all([
      approvedRows(),
      c === "systems"
        ? query(
            "system_versions",
            "id,system,front_stage,sub_stage,front_sub_stage",
            { system: { _eq: item } },
            "id",
            500,
          )
        : [],
    ]);
    const scope = await context(k, r);
    const matches = rows.filter(scope.matches);
    const description =
      c === "systems" && families[item]
        ? families[item].blurb
        : title +
          " · " +
          name +
          " from North Coast Soundworks in Cleveland, Ohio.";
    const parts = links(c, r);
    const img =
      r.slug &&
      [
        "component_sets",
        "midbass_drivers",
        "tweeters",
        "wideband_drivers",
        "subwoofers",
        "multichannel_amps",
        "mono_amps",
        "dsp_processors",
        "accessories",
        "head_units",
        "batteries",
      ].includes(c);
    const details = facts(r);
    const copy = c === "installation" ? r.description : null;
    const intro = `<nav>${groupLink(c)}</nav><section class="lead"><div><small>NORTH COAST SOUNDWORKS &nbsp; / &nbsp; ${esc(name)}</small><h1>${esc(title)}</h1>${c === "systems" ? "<p>" + esc(description) + "</p>" : ""}${copy ? `<p>${esc(copy)}</p>` : ""}${details}<a class="ask" href="/enquire?catalog=${encodeURIComponent(k)}">Ask about vehicle fit →</a></div>${img ? `<img hidden data-photo="${esc(r.slug)}" alt="${esc(title)}"><script defer src="/catalog-photo.js"></script>` : ""}</section>`;
    const workList = matches.length
      ? `<h2>From the workshop</h2>${matches.map((x) => work(project(x, false), k)).join("")}`
      : "";
    const relatedList = parts.length
      ? "<h2>In this selection</h2>" +
        grid(
          scope.direct.map(([key, row]) =>
            link(path(key), label(key.split("/")[0], row)),
          ),
        )
      : "";
    const [fronts, subs] = versions.length
      ? await Promise.all(
          ["front_stages", "sub_stages"].map(
            async (c) =>
              new Map((await read(c)).map((x) => [x.id, label(c, x)])),
          ),
        )
      : [];
    const options = versions.length
      ? "<h2>Package versions</h2><p>Choose your vehicle in the configurator to check fit and installed pricing.</p>" +
        filterBox +
        grid(
          versions.map((v) =>
            link(
              path(key("system_versions", v)),
              "Version " +
                v.id +
                " · " +
                fronts.get(v.front_stage) +
                " / " +
                subs.get(v.sub_stage),
            ),
          ),
        )
      : "";
    return render(
      res,
      url,
      title,
      description,
      intro + workList + relatedList + options,
      !!matches.length || c === "systems" || !!details,
    );
  } catch {
    res.setHeader("Retry-After", "300");
    return res.status(503).end("Catalog temporarily unavailable");
  }
};
