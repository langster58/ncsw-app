// Fixed, read-only projection. Never forward caller-supplied filters or authentication.
const { publicReel } = require("../lib/reel-catalog");
const filter = {
  channel: { _eq: "instagram" },
  status: { _eq: "published" },
  instagram_code: { _nnull: true },
  published_at: { _nnull: true },
  content: {
    status: { _eq: "approved" },
    example: { status: { _eq: "published" } },
  },
};
const fields =
  "id,channel,status,published_at,instagram_code,first_cut_key,tracking_url,workshop_edit.id,workshop_edit.example,workshop_edit.status,content.status,content.example.id,content.example.title,content.example.status,content.example.enhanced,content.example.hero_image";
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return res.status(405).end();
  const page = Number(
    new URL(req.url, "https://northcoastsoundworks.com").searchParams.get(
      "page",
    ) ?? 1,
  );
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
    return res.status(400).end();
  try {
    const base = (
      process.env.DIRECTUS_URL ||
      process.env.EXPO_PUBLIC_DIRECTUS_URL ||
      ""
    )
      .trim()
      .replace(/\/$/, "");
    if (!base || !process.env.DIRECTUS_TOKEN) throw Error();
    const params = new URLSearchParams({
      fields,
      filter: JSON.stringify(filter),
      limit: "25",
      offset: String(24 * (page - 1)),
      sort: "-published_at,id",
    });
    const r = await fetch(base + "/items/social_publications?" + params, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim() },
    });
    if (!r.ok) throw Error();
    const { data } = await r.json();
    return res
      .status(200)
      .json({
        reels: data.slice(0, 24).map(publicReel).filter(Boolean),
        more: data.length > 24,
      });
  } catch {
    return res.status(503).json({ error: "Workshop unavailable" });
  }
};
