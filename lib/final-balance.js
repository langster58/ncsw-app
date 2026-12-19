const { paid, nickelURL } = require("./installation-calendar");
function invoiceURL(value) {
  if (typeof value !== "string") return null;
  return /^https:\/\/(?:app\.)?mercury\.com\/pay\/[a-zA-Z0-9_-]{6,120}$/.test(
    value,
  )
    ? value
    : nickelURL(value);
}
function cents(v) {
  return /^\d{1,8}(\.\d{1,2})?$/.test(String(v))
    ? Math.round(Number(v) * 100)
    : NaN;
}
function statement(order) {
  const f = order.payment_refs?.ncswFinal;
  if (order.status !== "completed" || !f) return null;
  const parts = cents(order.final_parts_price),
    install = cents(order.final_install_price);
  const credit = order.deposit_cents ?? 0;
  const due = parts + install + f.shipping - credit;
  const receipt = f.receipt;
  if (
    !["pickup", "ship"].includes(f.method) ||
    !Number.isSafeInteger(f.shipping) ||
    f.shipping < 0 ||
    (f.method === "pickup" && (f.shipping || f.url)) ||
    !Number.isSafeInteger(credit) ||
    credit < 0 ||
    (order.deposit_cents != null && !paid(order)) ||
    (order.deposit_receipt?.cents ?? 0) !== credit ||
    !Number.isSafeInteger(due) ||
    parts + install < credit ||
    due !== f.due ||
    credit !== f.credit ||
    !!order.install_paid_at !== !!receipt ||
    (receipt && (!receipt.reference || !receipt.at || receipt.cents !== due)) ||
    (f.url && (!invoiceURL(f.url) || f.url === order.deposit_checkout?.url))
  )
    return { review: true };
  const balance = receipt ? 0 : due;
  return {
    method: f.method,
    parts,
    install,
    shipping: f.shipping,
    credit,
    received: receipt ? due : 0,
    balance,
    url: balance && f.method === "ship" ? invoiceURL(f.url) : null,
  };
}
module.exports = { statement, invoiceURL };
