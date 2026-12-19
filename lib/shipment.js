// Only domestic orders that do not require customs paperwork are eligible here.
const states = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  ),
);
function address(input) {
  const out = {};
  for (const key of ["name", "street1", "street2", "city", "state", "zip"]) {
    const raw = input?.[key] ?? "";
    if (
      typeof raw !== "string" ||
      raw.length > 80 ||
      /[\x00-\x1f\x7f]/.test(raw) ||
      /^[=+@-]/.test(raw.trim())
    )
      return null;
    out[key] = raw.trim();
    if (!out[key] && key !== "street2") return null;
  }
  out.state = out.state.toUpperCase();
  if (
    !states.has(out.state) ||
    !/^\d{5}(-\d{4})?$/.test(out.zip) ||
    /^(APO|FPO|DPO)$/i.test(out.city)
  )
    return null;
  return { ...out, country: "US" };
}
function tracking(carrier, number) {
  if (typeof number !== "string") return null;
  if (carrier === "USPS" && /^\d{20,34}$/.test(number))
    return {
      carrier,
      number,
      url: "https://tools.usps.com/go/TrackConfirmAction?tLabels=" + number,
    };
  if (carrier === "UPS" && /^1Z[A-Z0-9]{16}$/.test(number))
    return {
      carrier,
      number,
      url: "https://www.ups.com/track?tracknum=" + number,
    };
  return null;
}
function customerShipping(order, f) {
  if (!f || f.review || f.method !== "ship") return undefined;
  const s = order.shipment;
  const record = s?.tracking;
  const link =
    f.balance === 0 &&
    record?.mode === "production" &&
    record.order === order.id
      ? tracking(record.carrier, record.number)
      : null;
  return {
    addressSaved: !!address(s?.address),
    recipient: s?.address
      ? undefined
      : [order.customer?.first_name, order.customer?.last_name]
          .filter(Boolean)
          .join(" "),
    tracking: link,
  };
}
module.exports = { address, tracking, customerShipping };
