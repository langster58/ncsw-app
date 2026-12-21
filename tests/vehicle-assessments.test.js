const { test } = require("node:test");
const assert = require("node:assert/strict");
const { garageRecord } = require("../lib/garage");
test("Garage assessment needs current ownership, snapshot binding and released text", async () => {
  const a = {
    order_id: 4,
    owner_id: 5,
    car_id: 6,
    shared: {
      order: 4,
      owner: 5,
      car: 6,
      private: "SECRET",
      sections: [{ label: "Arrival", value: "Checked", private: "SECRET" }],
    },
  };
  const data = {
    customers: { id: 5 },
    garage_cars: [{ id: 6, customer: 5 }],
    orders: [{ id: 4, customer: 5, garage_car: 6 }],
    build_records: [],
    vehicle_assessments: [a],
  };
  const read = async () =>
    (await garageRecord(async (path) => data[path.split(/[/?]/)[1]], 5, []))
      .vehicles[0].history[0]?.assessment;
  assert.deepEqual(await read(), [{ label: "Arrival", value: "Checked" }]);
  for (const [object, key] of [
    [a, "owner_id"],
    [a, "car_id"],
    [a, "order_id"],
    [a.shared, "order"],
    [a.shared, "car"],
    [a.shared, "owner"],
    [data.orders[0], "customer"],
    [data.orders[0], "garage_car"],
  ]) {
    const old = object[key];
    object[key] = 90;
    assert.equal(await read(), undefined);
    object[key] = old;
  }
  a.shared = null;
  assert.equal(await read(), undefined);
});
