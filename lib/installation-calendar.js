// Dates are civil days in Cleveland. Never parse an appointment as browser-local midnight.
function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((k) => parts.find((x) => x.type === k).value)
    .join("-");
}
function valid(day, arrival) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day &&
    day > today() &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(arrival)
  );
}
function paid(order) {
  return (
    order.deposit_cents === 0 ||
    Boolean(
      order.deposit_receipt?.at &&
      order.deposit_receipt.cents === order.deposit_cents &&
      order.deposit_receipt.state === "paid",
    )
  );
}
function nickelURL(value) {
  if (typeof value !== "string" || value.length > 500) return null;
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^[a-z0-9-]+\.nickelpayments\.com$/.test(u.hostname) &&
      /^\/pay\/[A-Za-z0-9_-]+\/?$/.test(u.pathname) &&
      !u.search &&
      !u.hash
    )
      return u.href;
  } catch {}
  return null;
}
function booking(order) {
  const paidInFull = paid(order);
  const state = order.deposit_receipt?.state || order.deposit_checkout?.state;
  return {
    paid: paidInFull,
    pending: state === "pending",
    review: state === "review",
    url:
      !paidInFull && state === "active" && order.status === "accepted"
        ? nickelURL(order.deposit_checkout.url)
        : null,
    day: order.install_date || null,
    arrival: order.install_arrival || null,
    reply: order.appointment_reply?.answer || null,
    completed: order.status === "completed",
  };
}
async function assign(db, order, day, arrival) {
  if (
    !valid(day, arrival) ||
    !paid(order) ||
    !["accepted", "scheduled"].includes(order.status)
  )
    return {
      error: "Check deposit and choose a future drop-off in Cleveland time.",
    };
  const busy = await db(
    "GET",
    "items/orders?fields=id&filter[install_date][_eq]=" +
      day +
      "&filter[status][_neq]=cancelled&limit=-1",
  );
  if (busy.some((o) => o.id !== order.id))
    return { error: "Another order already has this installation date." };
  await db("PATCH", "items/orders/" + order.id + "?fields=id", {
    install_date: day,
    reserved_day: day,
    install_arrival: arrival,
    status: "scheduled",
    appointment_reply: null,
  });
  return { saved: true };
}
module.exports = { today, valid, paid, nickelURL, booking, assign };
