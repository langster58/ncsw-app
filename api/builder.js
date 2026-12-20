const { query } = require("../lib/installations");
const { showroom } = require("../lib/showroom");
async function read(method, path) {
  if (method !== "GET" || !path.startsWith("items/")) throw Error("read");
  const base = (
    process.env.DIRECTUS_URL || process.env.EXPO_PUBLIC_DIRECTUS_URL
  )
    .trim()
    .replace(/\/$/, "");
  const r = await fetch(base + "/" + path, {
    headers: { Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim() },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("catalog");
  return (await r.json()).data;
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    if (req.method === "GET") {
      if (req.query?.view === "showroom") {
        const result = await showroom(read, req.query);
        return res.status(result.error ? 400 : 200).json(result);
      }
      const rows = await query(
        "builder_settings",
        "target,traits,reference_version",
        {},
        "target",
      );
      return res
        .status(200)
        .json(
          Object.fromEntries(
            rows.map((r) => [
              r.target,
              { ...r.traits, reference: r.reference_version },
            ]),
          ),
        );
    }
    if (req.method === "POST") {
      const configuration = req.body?.configuration;
      if (
        typeof configuration !== "string" ||
        configuration.length > 1800 ||
        !configuration.startsWith('["v1",')
      )
        return res.status(400).end();
      const [measurement] = await query(
        "builder_measurements",
        "clean_db,listening_db,limiter,method",
        { configuration: { _eq: configuration }, published: { _eq: true } },
        "id",
      );
      return res.status(200).json({ measurement: measurement || null });
    }
    return res.status(405).end();
  } catch {
    return res.status(503).end();
  }
};
