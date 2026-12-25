// One canonical page per model, count and alignment. Read the same design
// fields on every request so new drivers need no hand-written page or deploy.
const { valid } = require("./catalog");
const { query } = require("./installations");
const base = "/catalog/box-models";
const fields = [
  "slug", "brand", "model", "driver_size", "fs_hz", "qts", "vas_l",
  "sd_cm2", "effective_xmax_mm", "xmax_mm", "rms_watts", "re_ohm",
  "sealed_design_vb_ft3", "ported_design_vb_ft3", "ported_fb_hz",
  "cat_sealed", "cat_ported",
].join(",");
const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
function designs(row) {
  const { slug, brand, model, driver_size: size } = row;
  const travel = row.effective_xmax_mm ?? row.xmax_mm;
  if (!slug || !valid(slug) || slug.length > 180 || !brand || !model ||
      ![size, row.fs_hz, row.qts, row.vas_l, row.sd_cm2, travel, row.rms_watts, row.re_ohm].every(positive)) return [];
  const results = [];
  for (const mode of ["sealed", "ported"]) {
    const vented = mode === "ported";
    const perDriver = Number(row[mode + "_design_vb_ft3"]);
    const tuning = Number(row.ported_fb_hz);
    if (row["cat_" + mode] === false || !positive(perDriver) ||
        perDriver < (vented ? 0.15 : 0.1) || perDriver > (vented ? 12 : 8) ||
        (vented && !(tuning >= 18 && tuning <= 50))) continue;
    for (const count of [1, 2]) {
      const total = Number((perDriver * count).toFixed(3));
      const quantity = count === 1 ? "single" : "dual";
      const id = slug + "-" + quantity + "-" + mode;
      const title = brand + " " + model + " · " + quantity + " " + size + "″ " + mode + " subwoofer box";
      const params = new URLSearchParams({ driver: slug, mode, count: String(count), volume: String(total) });
      if (vented) params.set("tuning", String(tuning));
      results.push({
        id, title, path: base + "/" + id, url: "/modeler?" + params,
        mode, count, total, tuning: vented ? tuning : null,
        watts: Number(row.rms_watts) * count, travel: Number(travel),
      });
    }
  }
  return results;
}
async function load(id) {
  let filter = {};
  if (id !== undefined) {
    if (typeof id !== "string" || !valid(id) || id.length > 200) return [];
    const match = /^(.+)-(single|dual)-(sealed|ported)$/.exec(id);
    if (!match) return [];
    filter = {slug: {_eq: match[1]}};
  }
  const rows = await query("subwoofers", fields, filter, "slug", 500);
  return rows.flatMap(row => designs(row).map(page => ({...page, row})));
}
module.exports = { base, designs, load };
