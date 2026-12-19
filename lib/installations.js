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
function eligible(row) {
  const e = row.example;
  return (
    approved.includes(row.publication_basis) &&
    e?.status === "published" &&
    !!e.title?.trim() &&
    !!e.summary?.trim()
  );
}
function project(row, standalone = true) {
  const e = row.example;
  if (
    (standalone && (!row.seo_enabled || !slugOK(row.seo_slug))) ||
    !eligible(row)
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
async function query(collection, fields, filter, sort, size = 100) {
  const base = (
    process.env.DIRECTUS_URL ||
    process.env.EXPO_PUBLIC_DIRECTUS_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  if (!base || !process.env.DIRECTUS_TOKEN) throw Error();

  const out = [];
  for (let offset = 0; ; offset += size) {
    const q = new URLSearchParams({
      fields,
      filter: JSON.stringify(filter),
      sort,
      limit: String(size),
      offset: String(offset),
    });
    const r = await fetch(base + "/items/" + collection + "?" + q, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim() },
    });
    if (!r.ok) throw Error();
    const { data } = await r.json();

    out.push(...data);
    if (data.length < size) return out;
  }
}
const fields =
  "system_version,package_dsp,component_set,seo_slug,seo_enabled,publication_basis,example.id,example.status,example.title,example.summary,example.hero_image,example.enhanced,example.video,example.catalog_targets,example.install_type.slug,example.install_type.title,example.install_type.parent_category,example.install_type.price";
async function approvedRows() {
  return (
    await query(
      "build_records",
      fields,
      {
        publication_basis: { _in: approved },
        example: { status: { _eq: "published" } },
      },
      "example.sort,example.title,id",
    )
  ).filter(eligible);
}
function matches(e, slug) {
  return (
    e.install_type?.slug === slug ||
    (Array.isArray(e.catalog_targets) &&
      e.catalog_targets.includes("install_types/" + slug))
  );
}
function group(rows, services) {
  const result = [];
  const seen = new Set();
  const unique = rows.filter(
    (r) => eligible(r) && !seen.has(r.example.id) && seen.add(r.example.id),
  );
  for (const service of services) {
    const { slug, title, price, mount_page_intro } = service;
    if (
      !slugOK(slug) ||
      !mount_page_intro?.trim() ||
      service.parent_category !== "tweeters"
    )
      continue;
    const works = unique
      .filter((r) => matches(r.example, slug))
      .map((r) => project(r, false));
    result.push({
      slug,
      title,
      path: "/installations/" + slug,
      category: "Tweeter mounting",
      summary: mount_page_intro.trim(),
      price,
      works,
      photo: works.find((w) => w.photo)?.photo,
      enhanced: works.find((w) => w.photo)?.enhanced,
    });
  }
  for (const row of unique) {
    const page = project(row);
    if (page && !result.some((p) => p.slug === page.slug)) result.push(page);
  }
  return result;
}
async function pages(slug) {
  if (slug !== undefined && !slugOK(slug)) return [];
  const [rows, services] = await Promise.all([
    approvedRows(),
    query(
      "install_types",
      "slug,title,price,parent_category,mount_page_intro",
      {
        parent_category: { _eq: "tweeters" },
        mount_page_intro: { _nnull: true },
      },
      "sort,slug",
    ),
  ]);
  return group(rows, services).filter((p) => !slug || p.slug === slug);
}
function targets(row) {
  const keys = new Set(row.example.catalog_targets || []);
  if (row.component_set) keys.add("component_sets/" + row.component_set);
  if (row.system_version)
    keys.add(
      row.package_dsp
        ? "variants/" + row.system_version + "/" + row.package_dsp
        : "system_versions/" + row.system_version,
    );
  if (row.example.install_type?.slug)
    keys.add("install_types/" + row.example.install_type.slug);
  return [...keys];
}
async function examples() {
  return (await approvedRows()).map((row) => {
    const { id, title, summary, hero_image, video, enhanced, install_type } =
      row.example;
    return {
      id,
      title,
      summary,
      hero_image,
      video,
      enhanced,
      install_type,
      catalog_targets: targets(row),
    };
  });
}
module.exports = {
  pages,
  project,
  group,
  examples,
  query,
  approvedRows,
  targets,
};
