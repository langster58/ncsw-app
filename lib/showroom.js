const engine = require("./garage-engine");
const { fit } = require("./vehicle-catalog");
const { choose, describe } = require("../public/design-spec");
function project(x, studio = false) {
  if (x.choose || x.error) return x;
  const { mapData: m, name, audio, system, uncertain, vid } = x;
  const groups = [];
  for (const g of m.groups) {
    const rows = m.systems.filter((s) => s.group === g.key);
    if (!rows.length) continue;
    const base = rows.find((s) => s.id === g.base);
    const detail = base?.choices.length
      ? describe(m, base, choose(m, base))
      : null;
    const item = {
      key: g.key,
      label: g.label,
      base: detail,
      lead: g.key === x.lead && !!detail && !uncertain,
    };
    if (g.key === "topologies/two-way-ib-front/infinite-baffle" && !uncertain)
      item.examples = rows.map((r) => ({
        id: r.id,
        sku: r.sku,
        name: r.name,
        front: r.front,
      }));
    if (studio)
      Object.assign(item, {
        reference: g.base,
        versions: rows.map((r) => r.id),
      });
    groups.push(item);
  }
  groups.sort(
    (a, b) => Number(b.lead) - Number(a.lead) || a.label.localeCompare(b.label),
  );
  return {
    name,
    audio,
    system,
    uncertain,
    vid,
    groups,
    ...(studio ? { selected: x.lead } : {}),
  };
}
async function showroom(db, a, studio = false, root) {
  const e = engine(db, root);
  if (a.vehicle) {
    if (
      !/^[1-9]\d{0,7}$/.test(String(a.vehicle)) ||
      (a.audio && !/^[a-z0-9-]{1,60}$/i.test(a.audio))
    )
      throw Error("selection");
    const q = new URLSearchParams({ vehicle: a.vehicle, map: "combined" });
    if (a.audio) q.set("audio", a.audio);
    const x = await fit(q, e, db);
    if (x.error || x.choose) return x;
    const car = await e.fetchVehicleById(x.vid);
    return {
      ...project(x, studio),
      more: e.trimHref(e.answersFor(car, x.system)),
      crv:
        car.make === "Honda" &&
        car.model === "CR-V" &&
        String(car.year) === "2015",
    };
  }
  const { year, make, model } = a;
  if (!year) return { items: await e.fetchYears() };
  if (
    !/^\d{4}$/.test(year) ||
    [make, model].some(
      (k) => k != null && (typeof k !== "string" || k.length > 100),
    )
  )
    throw Error("selection");
  if (!make) return { items: await e.fetchMakes(year) };
  if (!model) return { items: await e.fetchModels(year, make) };
  const rows = await e.fetchVehicleRows(year, make, model);
  return {
    items: rows.map((v) => ({
      id: v.vehicle_id,
      label:
        [
          v.series,
          v.cab_type_name,
          v.trim,
          v.body_style,
          e.engineKey(v),
          v.doors && v.doors + " doors",
        ]
          .filter(Boolean)
          .join(" · ") || model,
    })),
  };
}
module.exports = { showroom, project };
