const { fit } = require("./vehicle-catalog");
const engine = require("./garage-engine");
const { describe } = require("../public/design-spec");
const valid = (n) => Number.isSafeInteger(n) && n > 0;
const error = (message) => ({ error: message });
async function garageDesign(db, customer, a, e) {
  if (!valid(customer) || !a || JSON.stringify(a).length > 2500)
    return error("Invalid Garage request.");
  e = e || engine(db);
  const read = (c, fields, filter, sort = "id") =>
    db(
      "GET",
      "items/" +
        c +
        "?" +
        new URLSearchParams({
          fields,
          filter: JSON.stringify(filter),
          sort,
          limit: -1,
        }),
    );
  if (a.task === "picker") {
    const { year, make, model } = a;
    if (!year) return { rows: await e.fetchYears() };
    if (
      !/^\d{4}$/.test(year) ||
      [make, model].some(
        (v) => v != null && (typeof v !== "string" || v.length > 100),
      )
    )
      return error("Check vehicle.");
    if (!make) return { rows: await e.fetchMakes(year) };
    if (!model) return { rows: await e.fetchModels(year, make) };
    return {
      rows: (await e.fetchVehicleRows(year, make, model)).map((v) => ({
        id: v.vehicle_id,
        label:
          [v.trim, v.body_style, v.cab_type].filter(Boolean).join(" · ") ||
          "Standard",
      })),
    };
  }
  if (a.task === "add" && valid(a.vehicle)) {
    const cars = await read("garage_cars", "id,vehicle", {
      customer: { _eq: customer },
    });
    if (cars.some((x) => x.vehicle === a.vehicle))
      return error("This vehicle is already in your Garage.");
    if (cars.length >= 30 || !(await e.fetchVehicleById(String(a.vehicle))))
      return error("Contact Studio to add this vehicle.");
    return db("POST", "items/garage_cars?fields=id", {
      customer,
      vehicle: a.vehicle,
    });
  }
  if (!valid(a.car) || !["open", "save"].includes(a.task))
    return error("Select a vehicle.");
  const [car] = await read("garage_cars", "id,customer,vehicle", {
    id: { _eq: a.car },
    customer: { _eq: customer },
  });
  if (car?.customer !== customer || car.id !== a.car || !valid(car.vehicle))
    return error("Vehicle unavailable.");
  const scope = { customer, garage_car: car.id, vehicle: car.vehicle };
  const filter = Object.fromEntries(
    Object.entries(scope).map(([k, v]) => [k, { _eq: v }]),
  );
  const fields = "id,name,audio,selection,snapshot,date_created,topology";
  const saved = await read("garage_designs", fields, filter, "-date_created");
  const audio = a.audio ?? saved[0]?.audio ?? "";
  if (typeof audio !== "string" || audio.length > 64)
    return error("Check factory audio.");
  const data = await fit(
    new URLSearchParams({ vehicle: car.vehicle, audio, map: "combined" }),
    e,
    db,
  );
  if (data.error || data.choose)
    return { choose: true, audio: data.audio || [], error: data.error };
  const { mapData: map, system = null } = data;
  if (a.task === "open")
    return {
      map,
      saved,
      system,
      name: data.name,
      audio: data.audio,
      uncertain: data.uncertain,
    };
  if (
    !a.name?.trim?.() ||
    a.name.length > 64 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      a.id,
    )
  )
    return error("Check design name.");
  const s = map.systems.find((x) => x.id === a.selection?.id);
  const snapshot = describe(map, s, a.selection);
  if (
    !snapshot ||
    system !== (a.audio || null) ||
    snapshot.price !== a.price ||
    s.group !== a.group
  )
    return error(
      "Catalog or vehicle changed. Reopen the explorer to review before saving.",
    );
  const selection = Object.fromEntries(
    ["id", "sku", "box", "mount", "material", "finish"].map((k) => [
      k,
      a.selection[k] ?? null,
    ]),
  );
  const existing = saved.find((x) => x.id === a.id);
  if (existing) return { design: existing };
  const design = await db("POST", "items/garage_designs?fields=" + fields, {
    ...scope,
    id: a.id,
    name: a.name.trim(),
    topology: s.group,
    system_version: s.id,
    audio: system,
    selection,
    snapshot,
  });
  return { design };
}
module.exports = { garageDesign };
