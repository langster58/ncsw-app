const engine = require("./garage-engine");
const { referenceId } = require("../public/design-spec");
const key = "topologies/wideband-ib-front/infinite-baffle";
async function catalog(db) {
  const [[g], versions] = await Promise.all([
    db(
      "GET",
      "items/builder_settings?fields=traits,reference_version&filter[target][_eq]=" +
        encodeURIComponent(key),
    ),
    db(
      "GET",
      "items/system_versions?fields=id,system,sub_stage.bass_installation&limit=-1&sort=id",
    ),
  ]);
  const e = engine(db);
  const ref = referenceId({ key, base: g.reference_version });
  // Compare catalog configurations only. Never pass these into a vehicle fit or checkout.
  const designs = [];
  for (const v of versions) {
    if (
      !g.traits.systems.includes(v.system) ||
      g.traits.alignment !== v.sub_stage?.bass_installation
    )
      continue;
    const d = await e.fetchPackageBySku(String(100000 + 100 * v.id));
    if (!d) continue;
    const parts = { mount: d.topology.replaceAll("-", " ") };
    for (const p of d.parts) {
      const label =
        d.price_breakdown.components.find(
          (c) => c.collection === p.part_collection && c.slug === p.part_slug,
        )?.name || p.part_slug;
      const value =
        (["subwoofer", "front_sub"].includes(p.role) || p.quantity > 1
          ? (p.quantity || 1) + " × "
          : "") + label;
      parts[p.role] = [parts[p.role], value].filter(Boolean).join(" + ");
    }
    designs.push({
      id: v.id,
      parts,
      price: d.price_total == null ? null : Math.round(d.price_total * 100),
    });
  }
  if (!designs.some((d) => d.id === ref.id)) throw Error("missing reference");
  return { ...ref, designs };
}
module.exports = { catalog };

// Offer the closest complete version for each alternative. Include all linked changes.
function menu(map, id, question) {
  const current =
    map.designs.find((d) => d.id === id) ||
    map.designs.find((d) => d.id === map.id);
  const diff = (d) =>
    Object.fromEntries(
      [...new Set([...Object.keys(current.parts), ...Object.keys(d.parts)])]
        .filter((k) => d.parts[k] !== current.parts[k])
        .map((k) => [k, d.parts[k] || null]),
    );
  const ranked = map.designs
    .map((d) => ({ d, changes: diff(d) }))
    .sort(
      (a, b) =>
        Object.keys(a.changes).length - Object.keys(b.changes).length ||
        Math.abs(a.d.price - current.price) -
          Math.abs(b.d.price - current.price),
    );
  const picks = new Set([map.id, current.id]);
  const seen = new Set();
  const named = Array.from(question.matchAll(/\bV(\d+)\b/gi), (m) =>
    Number(m[1]),
  ).slice(0, 5);
  for (const { d, changes } of ranked) {
    if (named.includes(d.id)) picks.add(d.id);
    for (const role of [
      "wideband",
      "front_sub",
      "subwoofer",
      "mount",
      "midbass",
      "tweeter",
    ]) {
      const value = role + ":" + changes[role];
      if (changes[role] && !seen.has(value)) {
        seen.add(value);
        picks.add(d.id);
      }
    }
  }
  const cheapest = ranked
    .filter((x) => x.d.price > 0)
    .sort((a, b) => a.d.price - b.d.price)[0];
  if (cheapest) picks.add(cheapest.d.id);
  return {
    current,
    reference: map.id,
    temporary: map.temporary,
    options: ranked
      .filter((x) => picks.has(x.d.id))
      .map(({ d, changes }) => ({ id: d.id, changes, price: d.price })),
  };
}
module.exports.menu = menu;
