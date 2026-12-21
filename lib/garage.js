// Called only after validating the dedicated Garage session. Resolve ownership
// on every read, including photo and video requests.
const { projection } = require("./handover");
const carFields =
  "id,customer,nickname,mileage,vin,vehicle.vehicle_id,vehicle.year,vehicle.make,vehicle.model,vehicle.trim,vehicle.body_style,vehicle.factory_audio_system.manufacturer,vehicle.factory_audio_system.system_name";
function carLabel(car) {
  const v = car.vehicle;
  return (
    [v?.year, v?.make, v?.model, v?.trim, v?.body_style]
      .filter(Boolean)
      .join(" ") || "Vehicle " + car.id
  );
}
function binding(o) {
  const g = o?.garage_car;
  return o?.id && o.customer && g?.id && g.customer === o.customer
    ? { order: o.id, customer: o.customer, car: g.id }
    : null;
}
function matchesBinding(b, customer) {
  const link = b.garage_visibility,
    owner = binding(b.related_order);
  return (
    !!owner &&
    owner.customer === customer &&
    link?.customer === customer &&
    link.car === owner.car &&
    link.order === owner.order
  );
}
async function garageRecord(get, customer, fields) {
  if (!Number.isSafeInteger(customer) || customer <= 0)
    throw Error("Invalid Garage");
  const query = async (c, select, filter, sort = "id") =>
    get(
      "items/" +
        c +
        "?" +
        new URLSearchParams({
          fields: select,
          filter: JSON.stringify(filter),
          sort,
          limit: -1,
        }),
    );
  const mine = { customer: { _eq: customer } };
  const [profile, cars, orders, assessments = [], builds] = await Promise.all([
    get("items/customers/" + customer + "?fields=id,first_name"),
    query("garage_cars", carFields, mine),
    query(
      "orders",
      "id,customer,garage_car,status,install_date,completed_at,warranty_start,system_version,component_set,install_type.title,quote_history",
      mine,
      "-id",
    ),
    query("vehicle_assessments", "order_id,car_id,owner_id,shared", {
      owner_id: { _eq: customer },
      shared: { _nnull: true },
    }),
    query("build_records", ["id", "garage_visibility", ...fields].join(","), {
      related_order: mine,
      garage_visibility: { _nnull: true },
    }),
  ]);
  if (profile.id !== customer) throw Error("Invalid Garage");
  const vehicles = cars
    .filter((c) => c.customer === customer)
    .map((c) => {
      const audio = c.vehicle?.factory_audio_system;
      const history = orders
        .filter((o) => o.customer === customer && o.garage_car === c.id)
        .map((o) => {
          // Recheck both the live order binding and the binding at release.
          // Only text sections leave this server, never raw scan or file data.
          const shared = assessments.find((a) =>
            a.owner_id === customer && a.car_id === c.id && a.order_id === o.id &&
            a.shared?.owner === customer && a.shared.car === c.id && a.shared.order === o.id
          )?.shared;
          const assessment = Array.isArray(shared?.sections)
            ? shared.sections
                .filter((s) => typeof s?.label === "string" && typeof s.value === "string")
                .map(({ label, value }) => ({ label, value }))
            : [];
          const installations = [];
          for (const b of builds) {
            if (
              !matchesBinding(b, customer) ||
              b.related_order.id !== o.id ||
              b.related_order.garage_car.id !== c.id
            )
              continue;
            const e = b.example;
            if (!e || !["published", "draft"].includes(e.status)) continue;
            const doc = projection({
              b,
              e,
              photo: e.hero_image || b.held_photo,
              video: e.video || b.held_video,
            });
            if (doc.sections.length) installations.push({ id: b.id, ...doc });
          }
          const issued = Array.isArray(o.quote_history)
            ? o.quote_history.at(-1)
            : null;
          return {
            id: o.id,
            status: o.status,
            install: o.install_date,
            completed: o.completed_at,
            warranty: o.warranty_start,
            service: o.install_type?.title,
            system: o.system_version,
            set: o.component_set,
            scope: issued?.scope || null,
            ...(assessment.length ? { assessment } : {}),
            installations,
          };
        });
      return {
        id: c.id,
        name: carLabel(c),
        ...(c.vehicle?.vehicle_id===3482?{pillarCapture:true}:{}),
        nickname: c.nickname,
        mileage: c.mileage,
        vin: c.vin?.slice(-6),
        audio: [audio?.manufacturer, audio?.system_name]
          .filter(Boolean)
          .join(" "),
        history,
      };
    });
  return {
    title: profile.first_name
      ? profile.first_name + "’s Garage"
      : "Your Garage",
    sections: [],
    vehicles,
  };
}
module.exports = { garageRecord, carFields, carLabel, binding, matchesBinding };
