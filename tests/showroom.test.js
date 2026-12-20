const { test } = require("node:test");
const assert = require("node:assert/strict");
const { project } = require("../lib/showroom");
const key = "topologies/two-way-ib-front/infinite-baffle";
function setup() {
  return {
    vid: "35938",
    lead: key,
    uncertain: false,
    mapData: {
      groups: [{ key, label: "Two-way", base: 17 }],
      systems: [
        {
          group: key,
          id: 17,
          sku: "101700",
          choices: [["ib", 0, false, []]],
          price: 2200,
          parts: [],
          kind: "two-way",
          frontOptions: [],
        },
      ],
      options: [{ slug: "ib", title: "IB" }],
    },
  };
}
test("the lead follows the exact designated, eligible topology base", () => {
  const x = setup();
  assert.equal(project(x).groups[0].lead, true);
  assert.equal(project(x).groups[0].base.price, 220000);
  assert.equal(project(x).groups[0].versions, undefined);
  assert.deepEqual(project(x, true).groups[0].versions, [17]);
  x.lead = null;
  assert.equal(project(x).groups[0].lead, false);
});
test("no substituted recommendation for absent base, incompatible version or unresolved fit", () => {
  const x = setup();
  for (const id of [null, 28]) {
    x.mapData.groups[0].base = id;
    assert.equal(project(x).groups[0].lead, false);
  }
  x.mapData.groups[0].base = 17;
  x.uncertain = true;
  assert.equal(project(x).groups[0].lead, false);
  x.mapData.systems = [];
  assert.deepEqual(project(x).groups, []);
});
