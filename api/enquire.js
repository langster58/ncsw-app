const { pages } = require("../lib/installations");
const origin = "https://northcoastsoundworks.com";
const rates = new Map();
function clean(s, n) {
  if (typeof s !== "string" || !s.trim() || s.length > n || /[\0{}]/.test(s))
    throw Error();
  return s.trim();
}
function payload(b) {
  if (
    b.company ||
    typeof b.id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      b.id,
    )
  )
    throw Error();
  const contact = clean(b.contact, 160);
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) &&
    !/^\+?[\d ()-]{10,23}$/.test(contact)
  )
    throw Error();
  const path =
    typeof b.landing === "string" &&
    /^\/[a-z0-9/-]{0,150}$/i.test(b.landing) &&
    !b.landing.includes("//")
      ? b.landing
      : null;
  return {
    id: b.id,
    vehicle: clean(b.vehicle, 120),
    message: clean(b.message, 800),
    contact,
    status: "new",
    source: path ? "google_organic" : "website",
    search_landing: path,
    search_phrase: path && b.phrase?.trim() ? clean(b.phrase, 120) : null,
  };
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "POST" ||
    req.headers.origin !== origin ||
    req.headers["content-type"] !== "application/json"
  )
    return res.status(403).end();
  let data;
  try {
    data = payload(req.body);
  } catch {
    return res.status(400).end();
  }
  const ip = req.headers["x-real-ip"] || req.socket?.remoteAddress;
  const now = Date.now();
  for (const [k, v] of rates) if (v.until < now) rates.delete(k);
  const rate = rates.get(ip) || { count: 0, until: now + 60000 };
  rates.set(ip, rate);
  if (++rate.count > 8) return res.status(429).end();
  try {
    const base = (
      process.env.DIRECTUS_URL ||
      process.env.EXPO_PUBLIC_DIRECTUS_URL ||
      ""
    )
      .trim()
      .replace(/\/$/, "");
    if (!base || !process.env.DIRECTUS_TOKEN) throw Error();
    if (req.body.catalog) {
      const { itemByKey, context } = require("../lib/catalog-context");
      const { approvedRows } = require("../lib/installations");
      const key = req.body.catalog;
      const row = await itemByKey(key);
      if (!row || req.body.work) return res.status(400).end();
      data.catalog_target = key;
      if (req.body.example) {
        const scope = await context(key, row);
        const match = (await approvedRows()).find(
          (x) => x.example.id === req.body.example && scope.matches(x),
        );
        if (!match) return res.status(400).end();
        data.studio_example = match.example.id;
      }
    }
    if (req.body.work) {
      const [page] = await pages(req.body.work);
      if (!page) return res.status(400).end();
      if (page.works) {
        data.mount_slug = page.slug;
        const selected = req.body.example
          ? page.works.find((w) => w.id === req.body.example)
          : page.works.length === 1
            ? page.works[0]
            : null;
        if (req.body.example && !selected) return res.status(400).end();
        if (selected) data.studio_example = selected.id;
      } else data.studio_example = page.id;
    }
    const r = await fetch(base + "/items/marketing_enquiries?fields=id", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!r.ok) {
      if (
        r.status !== 400 ||
        !(await r.json()).errors?.some(
          (e) => e.extensions?.code === "RECORD_NOT_UNIQUE",
        )
      )
        throw Error();
    }
    return res.status(204).end();
  } catch {
    return res.status(503).end();
  }
};
