const assert = require("node:assert/strict");
const portal = require("../../lib/quote-portal");
const { tracking } = require("../../lib/shipment");
const at = new Date().toISOString();
const final = { method: "ship", due: 27530, credit: 10000, shipping: 2000 };
const order = {
  id: 1042,
  customer: { id: 1, email: "example@example.invalid", first_name: "Test" },
  marketing_enquiry: "EA61746",
  quote_scope: "Audiofrog",
  quoted_parts_price: "100.00",
  quoted_install_price: "255.30",
  quote_history: [
    {
      at,
      scope: "Audiofrog",
      vehicle: "Test",
      parts: 10000,
      install: 25530,
      deposit: 10000,
    },
  ],
  accepted_at: at,
  status: "completed",
  deposit_cents: 10000,
  deposit_receipt: { state: "paid", cents: 10000, at },
  final_parts_price: "100.00",
  final_install_price: "255.30",
  payment_refs: { ncswFinal: final },
};
const db = async (method, path, data) => {
  if (method === "GET") return structuredClone(order);
  if (method === "POST") return { id: "lock" };
  if (method === "PATCH") Object.assign(order, data);
};
const grant = {
  order_id: 1042,
  fingerprint: portal.snapshot(order).fingerprint,
};
const save = async (a, auth = true) =>
  (
    await portal.quoteRecord(
      db,
      grant,
      grant.fingerprint,
      async () => auth,
      undefined,
      a,
    )
  )[0];
const view = async () =>
  (await portal.quoteRecord(db, grant))[1].quote.booking.shipping;
(async () => {
  const a = {
    name: "Example",
    street1: "1 Test Way",
    city: "Cleveland",
    state: "oh",
    zip: "44101",
  };
  assert.equal(await save(a, false), 401);
  assert.equal(await save({ ...a, street1: "=formula" }), 422);
  assert.equal(await save(a), 200);
  assert.equal(await save(a), 409);
  assert.equal(order.shipment.address.state, "OH");
  order.shipment.tracking = {
    order: 1042,
    mode: "production",
    carrier: "UPS",
    number: "1Z1234567890123456",
    private: "staff-only",
  };
  assert.equal((await view()).tracking, null);
  final.receipt = { at, cents: 27530, reference: "fixture" };
  order.install_paid_at = at;
  const result = await view();
  assert.ok(result.tracking.url.startsWith("https://www.ups.com/"));
  assert.ok(!/staff-only|Test Way/.test(JSON.stringify(result)));
  order.shipment.tracking.mode = "test";
  assert.equal((await view()).tracking, null);
  assert.equal(tracking("USPS", "bad"), null);
  assert.ok(tracking("USPS", "9400111899220000000000"));
  order.deposit_receipt.state = "reversed";
  assert.equal(await view(), undefined);
  console.log(
    "Audiofrog shipping address lock, authorization, private tracking, payment and reversal gates passed",
  );
})();
