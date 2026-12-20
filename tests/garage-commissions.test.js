const test = require("node:test"),
  assert = require("node:assert/strict");
const { commission } = require("../lib/garage-commissions");
const body = {
  task: "request",
  car: 3,
  driver: "morel",
  service: "kit",
  side: "left",
  notes: "Trial",
};
test("E90 ownership and allowed request fields", async () => {
  for (const owner of [
    { id: 3, vehicle: 3482, customer: 7 },
    { id: 3, customer: 6, vehicle: 9999 },
  ]) {
    assert.ok((await commission(async () => [owner], 6, body)).error);
  }
  let written;
  const db = async (m, path, b) => {
    if (m === "POST") {
      written = b;
      return { id: "1" };
    }
    if (path.startsWith("items/garage_cars?"))
      return [{ id: 3, vehicle: 3482, customer: 6 }];
    if (path.startsWith("items/garage_captures?"))
      return [{ id: "photo", status: "submitted", revision: 4 }];
    return [];
  };
  assert.ok((await commission(db, 6, { ...body, service: ["kit"] })).error);
  assert.ok((await commission(db, 6, { ...body, driver: "unknown" })).error);
  assert.ok(
    (
      await commission(db, 6, {
        ...body,
        customer: 8,
        order_id: 9,
        stage: "released",
        report: "ignore",
        fabrication: "ignore",
      })
    ).saved,
  );
  assert.equal(written.capture_revision, 4);
  assert.equal(written.customer, 6);
  assert.equal(written.stage, "requested");
  assert.equal(written.fabrication, undefined);
  assert.equal(written.order_id, undefined);
  assert.equal(written.report, undefined);
});
test("private projections withhold mismatched orders, internal notes and unapproved kit", async () => {
  const owner = { id: 3, vehicle: 3482, customer: 6 };
  const row = {
    ...owner,
    id: "request",
    garage_car: 3,
    kit: { id: 1, code: "test", state: "open" },
    stage: "testing",
    service: "kit",
    internal: "hidden",
    order_id: { customer: 7, garage_car: 3 },
  };
  const db = async (m, p) =>
    p.startsWith("items/garage_cars?") ? [owner] : [row];
  const list = () => commission(db, 6, { car: 3, task: "list" });
  assert.equal((await list()).items.length, 0);
  row.order_id.customer = 6;
  const item = (await list()).items[0];
  assert.equal(item.internal, undefined);
  assert.equal(item.kit, undefined);
  assert.ok(
    (
      await commission(db, 6, {
        task: "observe",
        car: 3,
        id: "request",
        check: "a",
      })
    ).error,
  );
});
