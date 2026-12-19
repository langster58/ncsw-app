const { booking, paid, valid } = require("./installation-calendar");
const { createHash } = require("node:crypto");
const { statement } = require("./final-balance");
const { address, customerShipping } = require("./shipment");
const orderFields =
  "id,status,shipment,customer.first_name,customer.last_name,final_parts_price,final_install_price,payment_refs,install_paid_at,customer.id,customer.email,marketing_enquiry,quote_scope,quote_history,quoted_parts_price,quoted_install_price,accepted_at,portal_approval,deposit_cents,deposit_checkout,deposit_receipt,install_date,install_arrival,appointment_reply";
function snapshot(order) {
  const history = order?.quote_history;
  const q = Array.isArray(history) && history.at(-1);
  if (
    !q ||
    !order.customer?.email ||
    !order.marketing_enquiry ||
    !q.scope ||
    !q.vehicle ||
    q.scope !== order.quote_scope ||
    !Number.isSafeInteger(q.parts) ||
    !Number.isSafeInteger(q.install) ||
    q.parts < 0 ||
    q.install < 0 ||
    order.quoted_parts_price == null ||
    order.quoted_install_price == null ||
    Math.round(Number(order.quoted_parts_price) * 100) !== q.parts ||
    Math.round(Number(order.quoted_install_price) * 100) !== q.install
  )
    return null;
  const quote = {
    order: order.id,
    revision: history.length,
    issued: q.at,
    vehicle: q.vehicle,
    scope: q.scope,
    parts: q.parts,
    install: q.install,
  };
  if (q.deposit != null) {
    if (q.deposit !== q.parts || order.deposit_cents !== q.parts) return null;
    quote.deposit = q.deposit;
  }
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        quote,
        order.customer.id,
        order.customer.email.trim().toLowerCase(),
        order.marketing_enquiry,
      ]),
    )
    .digest("hex");
  return { quote, fingerprint };
}
// Studio edits and portal approvals must re-read the order while holding the same unique key.
async function locked(db, id, work) {
  if (!Number.isSafeInteger(id) || id <= 0) throw Error("Invalid order");
  const row = await db("POST", "items/quote_locks?fields=id", { order_id: id });
  try {
    return await work();
  } finally {
    await db("DELETE", "items/quote_locks/" + row.id);
  }
}
async function quoteRecord(db, grant, approval, authorize, reply, destination) {
  const run = async () => {
    if (approval !== undefined && !(await authorize())) return [401];
    const order = await db(
      "GET",
      "items/orders/" + grant.order_id + "?fields=" + orderFields,
    );
    const view = snapshot(order);
    if (
      !view ||
      view.fingerprint !== grant.fingerprint ||
      !["quoted", "accepted", "scheduled", "completed"].includes(order.status)
    )
      return [403];
    const { quote, fingerprint } = view;
    if (approval !== undefined && approval !== fingerprint) return [409];
    if (destination !== undefined) {
      const f = statement(order);
      if (
        !approval ||
        !order.accepted_at ||
        !f ||
        f.review ||
        f.method !== "ship" ||
        order.shipment?.address ||
        order.shipment?.tracking ||
        order.shipment?.exported
      )
        return [409];
      const value = address(destination);
      if (!value) return [422];
      await db("PATCH", "items/orders/" + order.id + "?fields=id", {
        shipment: {
          ...order.shipment,
          address: value,
          confirmedAt: new Date().toISOString(),
        },
      });
      return [200, { saved: true }];
    }
    if (reply) {
      if (
        !approval ||
        !order.accepted_at ||
        !paid(order) ||
        order.status !== "scheduled" ||
        !["confirm", "change"].includes(reply.answer) ||
        order.install_date !== reply.day ||
        order.install_arrival !== reply.arrival ||
        !valid(reply.day, reply.arrival)
      )
        return [409];
      if (order.appointment_reply?.answer !== reply.answer)
        await db("PATCH", "items/orders/" + order.id + "?fields=id", {
          appointment_reply: {
            answer: reply.answer,
            day: reply.day,
            arrival: reply.arrival,
            at: new Date().toISOString(),
          },
        });
      return [200, { saved: true }];
    }
    let accepted = order.accepted_at;
    if (approval !== undefined && !accepted && order.status === "quoted") {
      accepted = new Date().toISOString();
      await db("PATCH", "items/orders/" + order.id + "?fields=id", {
        status: "accepted",
        accepted_at: accepted,
        portal_approval: {
          at: accepted,
          revision: quote.revision,
          parts: quote.parts,
          install: quote.install,
          fingerprint,
        },
      });
    }
    if (order.status !== "quoted" && !accepted) return [403];
    return [
      200,
      {
        title: (accepted ? "Order #" : "Quote #") + order.id,
        sections: [],
        quote: {
          ...quote,
          accepted,
          version: fingerprint,
          ...(accepted &&
          (quote.deposit != null || order.payment_refs?.ncswFinal)
            ? {
                booking: {
                  ...booking(order),
                  ...(order.payment_refs?.ncswFinal
                    ? {
                        final: statement(order),
                        shipping: customerShipping(order, statement(order)),
                      }
                    : {}),
                },
              }
            : {}),
        },
      },
    ];
  };
  return approval === undefined ? run() : locked(db, grant.order_id, run);
}
module.exports = { snapshot, locked, quoteRecord, orderFields };
