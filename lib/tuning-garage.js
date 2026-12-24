// Only a signed-in Garage may mint a short-lived vehicle handoff.
const { randomBytes, createHash } = require("node:crypto");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const name = (t) => "tuning-garage-v1-" + digest(t);
async function issue(cache, record, body, raw, grant, now) {
  const car = record.vehicles.find((c) => c.id === body?.car);
  if (!car || !raw) return null;
  const order =
    body.order == null ? null : car.history.find((o) => o.id === body.order);
  if (body.order != null && !order) return null;
  const until = Math.min(
    now + 300000,
    Date.parse(grant.session_until),
    Date.parse(grant.expires_at),
  );
  if (!(until > now)) return null;
  const ticket = randomBytes(32).toString("hex");
  const label = car.name.slice(0, 140) + (order ? " · Order #" + order.id : "");
  await cache.set(
    name(ticket),
    { label, binding: digest(raw), until },
    { ttl: Math.ceil((until - now) / 1000) },
  );
  return { ticket, label, until };
}
async function redeem(cache, ticket, cookie, now) {
  if (typeof ticket !== "string" || !/^[a-f0-9]{64}$/.test(ticket)) return null;
  const raw = cookie
    ?.split(/;\s*/)
    .find((x) => x.startsWith("__Host-ncsw_build="))
    ?.split("=")[1];
  if (!raw) return null;
  const row = await cache.get(name(ticket));
  if (!row || row.until <= now || digest(raw) !== row.binding) return null;
  await cache.delete(name(ticket));
  return row.label;
}
module.exports = { issue, redeem };
