const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { describe, choose, reference } = require("../public/design-spec");
const { garageDesign } = require("../lib/garage-designs");
const group = {
  key: "topologies/wideband-ib-front/infinite-baffle",
  base: null,
};
const s = {
  id: 109,
  sku: "110900",
  kind: "wideband-post",
  group: group.key,
  price: 2700.27,
  parts: [["wideband_drivers", "prv", "PRV", 1, "wideband"]],
  frontOptions: [],
  choices: [
    ["basic", 500, false, []],
    ["custom", 750, true, []],
  ],
};
const m = {
  systems: [s],
  options: [
    { slug: "basic", title: "Base" },
    { slug: "custom", title: "Made to fit", custom: true },
  ],
  extras: [
    { kind: "material", label: "Birch", price: 55, large: 90 },
    { kind: "finish", label: "Carpet", price: 25, large: 30 },
  ],
};
test("Temporary V109 is scoped to one topology and never replaces a Studio base", () => {
  assert.equal(reference(m, group).snapshot.price, 270027);
  assert.equal(reference(m, { key: "another" }).id, null);
  assert.equal(reference(m, { ...group, base: 133 }).snapshot, null);
  assert.equal(reference(m, { ...group, base: 109 }).temporary, false);
});
test("Complete snapshots use current catalog amounts, stable option labels and the large-box rate", () => {
  const choice = choose(m, s, { box: "custom" });
  const saved = describe(m, s, { ...choice, price: 1 });
  assert.equal(saved.price, 307027);
  assert.equal(saved.finish, "Birch · Carpet");
  for (const change of [
    { box: "good-deal" },
    { sku: "bad" },
    { mount: "unknown" },
    { material: "unknown" },
  ])
    assert.equal(describe(m, s, { ...choice, ...change }), null);
});
test("A mismatched Garage owner cannot request designs or write to another car", async () => {
  for (const task of ["open", "save"]) {
    let requests = 0;
    const result = await garageDesign(
      async (method, path) => {
        requests++;
        assert.equal(method, "GET");
        assert.match(path, /garage_cars/);
        return [{ customer: 5, id: 7, vehicle: 92 }];
      },
      4,
      { task, car: 7 },
      {},
    );
    assert.equal(requests, 1);
    assert.ok(result.error);
  }
});
