const { groups, path, visible, links } = require("./catalog");
const { query, targets } = require("./installations");
async function read(c, id) {
  if (!Object.hasOwn(groups, c)) return [];
  const fields = groups[c][1],
    pk = fields.split(",")[0];
  if (pk === "id" && id && !/^[1-9]\d{0,8}$/.test(id)) return [];
  return (
    await query(c, fields, id ? { [pk]: { _eq: id } } : {}, pk, 500)
  ).filter((r) => visible(c, r));
}
async function itemByKey(key) {
  if (typeof key !== "string" || key.length > 220 || !path(key)) return null;
  const [c, id] = key.split("/");
  const [r] = await read(c, id);
  return r && String(r.slug || r.id) === id ? r : null;
}
// Inherit only fixed relationships here. The vehicle configurator adds the
// actual amplifier, processor, mount and other choices when they are known.
async function context(k, r) {
  const keys = new Set([k]);
  const [c, id] = k.split("/");
  const parts = links(c, r);
  const direct = await Promise.all(
    parts.map(async (key) => [key, await itemByKey(key)]),
  );
  for (const [key, row] of direct) {
    if (!row) continue;
    keys.add(key);
    if (c === "system_versions")
      for (const child of links(key.split("/")[0], row)) keys.add(child);
  }
  if (c === "system_versions" || c === "front_stages") {
    for (const key of [...keys].filter((x) =>
      x.startsWith("component_sets/"),
    )) {
      const set = await itemByKey(key);
      if (set)
        for (const child of links("component_sets", set)) keys.add(child);
    }
  }
  return {
    direct: direct.filter(([, r]) => r),
    matches: (row) =>
      targets(row).some((t) => keys.has(t)) ||
      (c === "system_versions" && String(row.system_version) === id),
  };
}
module.exports = { read, itemByKey, context };
