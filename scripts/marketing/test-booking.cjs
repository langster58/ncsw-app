const assert = require("node:assert/strict");
const { quoteRecord, snapshot } = require("../../lib/quote-portal");
const {
  assign,
  booking,
  nickelURL,
  paid,
  today,
} = require("../../lib/installation-calendar");
const order = {
  id: 7,
  customer: { id: 1, email: "demo@example.invalid" },
  marketing_enquiry: "source",
  status: "quoted",
  quoted_parts_price: "100.00",
  quoted_install_price: "255.30",
  quote_scope: "Audiofrog",
  deposit_cents: 10000,
  quote_history: [
    {
      at: "2026-12-18",
      parts: 10000,
      deposit: 10000,
      install: 25530,
      scope: "Audiofrog",
      vehicle: "Car",
    },
  ],
};
const grant = { order_id: 7, fingerprint: snapshot(order).fingerprint };
let busy = [];
const db = async (method, path, body) => {
  if (method === "GET")
    return path.includes("filter") ? busy : structuredClone(order);
  if (method === "POST") return { id: "lock" };
  if (method === "PATCH") Object.assign(order, body);
};
async function test() {
  assert.equal(today(new Date("2028-03-11T01:00:00Z")), "2028-03-10");
  assert.equal(
    nickelURL("https://nickel.nickelpayments.com.example.invalid/pay/demo"),
    null,
  );
  const submit = (reply) =>
    quoteRecord(db, grant, grant.fingerprint, async () => true, reply);
  assert.equal((await submit())[0], 200);
  const day = "2099-01-13",
    arrival = "10:00";
  assert.ok((await assign(db, order, day, arrival)).error);
  order.deposit_checkout = {
    state: "active",
    url: "https://nickel.nickelpayments.com/pay/demo",
    id: "internal",
  };
  assert.ok(booking(order).url);
  assert.ok(!JSON.stringify(await quoteRecord(db, grant)).includes("internal"));
  order.deposit_receipt = { at: "now", state: "paid", cents: 9999 };
  assert.ok(!paid(order));
  order.deposit_receipt.cents++;
  assert.ok(paid(order));
  busy = [{ id: 8 }];
  assert.ok((await assign(db, order, day, arrival)).error);
  busy = [];
  await assign(db, order, day, arrival);
  assert.equal(order.status, "scheduled");
  assert.equal(
    (await submit({ day, arrival: "11:00", answer: "confirm" }))[0],
    409,
  );
  assert.equal((await submit({ day, arrival, answer: "change" }))[0], 200);
  assert.equal(order.install_arrival, arrival);
  assert.equal(order.appointment_reply.answer, "change");
  assert.equal((await submit({ day, arrival, answer: "confirm" }))[0], 200);
  assert.equal(order.appointment_reply.answer, "confirm");
  assert.ok(paid({ deposit_cents: 0 }));
  const f = { method: "pickup", credit: 10000, due: 25530, shipping: 0 };
  Object.assign(order, {
    status: "completed",
    final_parts_price: "100.00",
    final_install_price: "255.30",
    payment_refs: { private: "private-ref", ncswFinal: f },
  });
  const read = async () => {
    const [code, view] = await quoteRecord(db, grant);
    assert.equal(code, 200);
    assert.ok(!JSON.stringify(view).includes("private-ref"));
    return view.quote.booking.final;
  };
  assert.equal((await read()).balance, 25530);
  Object.assign(f, {
    method: "ship",
    shipping: 2000,
    due: 27530,
    url: "https://sandbox.mercury.com/pay/test123",
  });
  assert.ok((await read()).review);
  f.url = "https://app.mercury.com/pay/test123";
  assert.equal((await read()).url, f.url);
  assert.equal((await read()).balance, 27530);
  order.install_paid_at = new Date().toISOString();
  f.receipt = {
    reference: "private-ref",
    at: order.install_paid_at,
    cents: 27530,
  };
  assert.equal((await read()).balance, 0);
  assert.equal((await read()).url, null);
  order.deposit_receipt.state = "reversed";
  assert.ok((await read()).review);
  console.log(
    "Private final statements, deposit credit, shipping, receipt and reversal passed",
  );
  console.log(
    "Parts gate, private payment link, workshop-only scheduling, busy dates and customer responses passed",
  );
}
test();
