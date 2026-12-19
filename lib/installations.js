// Use the same eligibility rules for discovery, detail and enquiry matching.
const slugOK = (s) =>
  typeof s === "string" &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) &&
  s.length <= 112;
const approved = ["owner_approved", "customer_approved"];
const asset = (id) =>
  typeof id === "string" && /^[a-f0-9-]{36}$/.test(id)
    ? "/directus/assets/" + id
    : null;
function project(row) {
  const e = row.example;
  if (
    !row.seo_enabled ||
    !approved.includes(row.publication_basis) ||
    e?.status !== "published" ||
    !slugOK(row.seo_slug) ||
    !e.title?.trim() ||
    !e.summary?.trim()
  )
    return null;
  return {
    slug: row.seo_slug,
    path: "/installations/" + row.seo_slug,
    id: e.id,
    title: e.title.trim(),
    summary: e.summary.trim(),
    photo: asset(e.hero_image),
    video: asset(e.video),
    enhanced: !!e.enhanced,
    service: e.install_type?.title,
    category:
      e.install_type?.parent_category === "tweeters"
        ? "Tweeter mounting"
        : null,
  };
}
async function pages(slug) {
  if (slug !== undefined && !slugOK(slug)) return [];
  const base = (
    process.env.DIRECTUS_URL ||
    process.env.EXPO_PUBLIC_DIRECTUS_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  if (!base || !process.env.DIRECTUS_TOKEN) throw Error();
  const filter = {
    seo_enabled: { _eq: true },
    publication_basis: { _in: approved },
    example: { status: { _eq: "published" } },
    seo_slug: slug ? { _eq: slug } : { _nnull: true },
  };
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const q = new URLSearchParams({
      fields:
        "seo_slug,seo_enabled,publication_basis,example.id,example.status,example.title,example.summary,example.hero_image,example.enhanced,example.video,example.install_type.title,example.install_type.parent_category",
      filter: JSON.stringify(filter),
      sort: "seo_slug",
      limit: "100",
      offset: String(offset),
    });
    const r = await fetch(base + "/items/build_records?" + q, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim() },
    });
    if (!r.ok) throw Error();
    const { data } = await r.json();
    out.push(
      ...data.map(project).filter((p) => p && (!slug || p.slug === slug)),
    );
    if (data.length < 100) return out;
  }
}
module.exports = { pages, project };
