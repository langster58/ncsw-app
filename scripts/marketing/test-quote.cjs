const assert = require("node:assert/strict");
const { snapshot, quoteRecord } = require("../../lib/quote-portal");
const order = {
  id: 7,
  customer: { id: 8, email: "private@example.invalid" },
  marketing_enquiry: "original",
  status: "quoted",
  quoted_parts_price: "100.00",
  quoted_install_price: "255.30",
  quote_scope: "Audiofrog",
  quote_history: [
    {
      at: "2026-12-18",
      parts: 10000,
      install: 25530,
      scope: "Audiofrog",
      vehicle: "Car",
    },
  ],
};
let patches = 0,
  lock = false;
async function db(method, path, body) {
  if (method === "POST") {
    assert.ok(!lock);
    lock = true;
    return { id: "guard" };
  }
  if (method === "DELETE") {
    lock = false;
    return;
  }
  assert.match(path, /^items\/orders\/7\?/);
  if (method === "GET") return structuredClone(order);
  assert.ok(lock);
  patches++;
  Object.assign(order, body);
}
async function test() {
  const { fingerprint } = snapshot(order);
  const grant = { order_id: 7, fingerprint };
  const read = () => quoteRecord(db, grant);
  const approve = (code = fingerprint, ok = true) =>
    quoteRecord(db, grant, code, async () => ok);
  assert.equal((await read())[0], 200);
  assert.ok(!JSON.stringify(await read()).includes("private@"));
  assert.equal((await approve("wrong"))[0], 409);
  assert.equal((await approve(fingerprint, false))[0], 401);
  order.customer.id++;
  assert.equal((await approve())[0], 403);
  order.customer.id--;
  order.quote_history.push({ ...order.quote_history[0] });
  assert.equal((await approve())[0], 403);
  order.quote_history.pop();
  order.status = "cancelled";
  assert.equal((await approve())[0], 403);
  order.status = "quoted";
  assert.equal(patches, 0);
  assert.equal((await approve())[0], 200);
  assert.equal((await approve())[0], 200);
  assert.equal(order.status, "accepted");
  assert.equal(order.marketing_enquiry, "original");
  assert.equal(patches, 1);
  assert.ok(!lock);
  console.log(
    "Quote approval, session recheck, duplicate, customer, revision and cancellation checks passed",
  );
}
test();
