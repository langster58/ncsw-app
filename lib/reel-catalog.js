const { createHash } = require("node:crypto");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function reference(id) {
  return createHash("sha256")
    .update("ncsw-reel:" + id)
    .digest("hex")
    .slice(0, 7)
    .toUpperCase();
}
function publicReel(p) {
  const e = p.content?.example;
  if (
    p.channel !== "instagram" ||
    p.status !== "published" ||
    p.content?.status !== "approved" ||
    e?.status !== "published" ||
    !uuid.test(p.id) ||
    !uuid.test(e.id) ||
    !e.title ||
    !p.published_at ||
    !Number.isFinite(Date.parse(p.published_at)) ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(p.instagram_code || "") ||
    (p.workshop_edit &&
      (p.workshop_edit.status !== "approved" ||
        p.workshop_edit.example !== e.id))
  )
    return null;
  const params = new URLSearchParams({
    post: p.id,
    utm_source: "instagram",
    utm_medium: "organic_social",
    utm_campaign: e.id,
  });
  const href = "/workshop?" + params;
  if (p.tracking_url !== "https://northcoastsoundworks.com" + href) return null;
  return {
    title: e.title,
    photo: uuid.test(e.hero_image) ? e.hero_image : null,
    enhanced: !!e.enhanced,
    date: p.published_at,
    ref: reference((p.first_cut_key && p.workshop_edit?.id) || p.id),
    reel: "https://www.instagram.com/reel/" + p.instagram_code + "/",
    href,
  };
}
module.exports = { reference, publicReel };
