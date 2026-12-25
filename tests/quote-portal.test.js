const test = require("node:test");
const assert = require("node:assert/strict");
const { quoteRecord, requestSelection, snapshot } = require("../lib/quote-portal");

function scenario() {
  const lead = {
    id: "12345678-0000-4000-8000-000000000000",
    status: "new",
    vehicle: "Test coupe",
    message: "Keep cargo space",
    catalog_target: "systems/test",
    mount_slug: "post-mount",
    publication: { id: "post", content: { example: "demo" } },
  };
  const issued = {
    scope: "Fit speakers", vehicle: lead.vehicle, parts: 10002,
    install: 30001, deposit: 10002, selection: requestSelection(lead),
  };
  const order = {
    id: 1, customer: { id: 2, email: "test@example.invalid" },
    status: "quoted", marketing_enquiry: lead.id, quote_history: [issued],
    quote_scope: issued.scope, quoted_parts_price: "100.02",
    quoted_install_price: "300.01", deposit_cents: issued.deposit,
  };
  let locked = false;
  const grant = { order_id: order.id, fingerprint: snapshot(order).fingerprint };
  async function db(method, path, body) {
    if (path.startsWith("items/quote_locks")) {
      assert.equal(locked, method === "DELETE");
      locked = method === "POST";
      return { id: "test" };
    }
    if (method === "GET" && path.startsWith("items/orders/1?"))
      return structuredClone(order);
    if (method === "GET" && path.startsWith("items/marketing_enquiries/" + lead.id + "?")) {
      assert.equal(order.status, "quoted");
      return structuredClone(lead);
    }
    assert.equal(method, "PATCH");
    assert.equal(path, "items/orders/1?fields=id");
    assert.ok(locked);
    return Object.assign(order, body);
  }
  async function access(approve = false) {
    const result = await quoteRecord(db, grant, approve ? grant.fingerprint : undefined, async () => true);
    assert.equal(locked, false);
    return result;
  }
  return { lead, order, issued, access };
}

test("portal approval locks the exact quote and subsequent visits preserve the order", async () => {
  const { lead, order, access } = scenario();
  const [code, view] = await access();
  assert.equal(code, 200);
  assert.equal(view.quote.parts + view.quote.install, 40003);
  assert.equal(view.quote.selection, undefined);
  assert.ok(!JSON.stringify(view).includes(lead.message));
  assert.equal((await access(true))[0], 200);
  assert.equal(order.portal_approval.revision, 1);
  lead.message = "Later request";
  assert.equal((await access())[0], 200);
});

for (const [field, value] of Object.entries({
  vehicle: "Another car", catalog_target: "systems/other", mount_slug: null,
  message: "Changed", status: "lost", publication: { content: { example: "other" } },
})) test("old portal link rejects changed " + field + " even after opening", async () => {
  const { lead, order, access } = scenario();
  assert.equal((await access())[0], 200);
  lead[field] = value;
  assert.deepEqual(await access(true), [403]);
  assert.deepEqual(await access(), [403]);
  assert.equal(order.status, "quoted");
});

test("deposit and sub-cent discrepancies invalidate the link", async () => {
  const { order, access } = scenario();
  order.deposit_cents = null;
  assert.deepEqual(await access(true), [403]);
  order.deposit_cents = 10002;
  order.quoted_parts_price = "100.021";
  assert.deepEqual(await access(true), [403]);
});

test("historical quotes without selection or deposit remain usable", async () => {
  const { issued, order } = scenario();
  delete issued.selection;
  delete issued.deposit;
  order.deposit_cents = null;
  const grant = { order_id: order.id, fingerprint: snapshot(order).fingerprint };
  const [code] = await quoteRecord(async (method, path) => {
    assert.match(path, /^items\/orders\//);
    return order;
  }, grant);
  assert.equal(code, 200);
});
