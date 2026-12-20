// Private E90 pilot. Never accept a customer, revision, price or kit ID from a browser.
const { randomUUID } = require("node:crypto");
const table = "items/garage_commissions";
const ideas = {
  custom: "Custom A-pillars",
  post: "Another post mount",
  other: "Special request",
};
async function options(db) {
  const rows = await db(
    "GET",
    "items/wideband_drivers?fields=slug,brand,model,pods_ok&sort=brand&limit=-1",
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.brand + " " + r.model,
    post: r.pods_ok !== false,
  }));
}
const services = {
  ...ideas,
  review: "Engineering review and written fit recommendation",
  kit: "Engineering review and one physical fitting kit",
  fabrication: "Fabricate one post mount after engineering review",
};
const drivers = { prv: "prv-audio-2mr50-ndy", morel: "morel-ip-vwb25-4" };
const labels = { prv: "PRV 2MR50-NDY", morel: "Morel IP-VWB25.4" };
const failure = () => ({
  error: "Refresh your Garage and check the vehicle and request.",
});
const query = (path, fields, filter, sort = "id") =>
  path +
  "?" +
  new URLSearchParams({
    fields,
    filter: JSON.stringify(
      Object.fromEntries(
        Object.entries(filter).map(([k, v]) => [k, { _eq: v }]),
      ),
    ),
    sort,
    limit: -1,
  });
const approved = (o) =>
  o?.accepted_at &&
  ["accepted", "scheduled", "completed", "paid"].includes(o.status);
async function commission(db, customer, b) {
  if (
    !Number.isSafeInteger(customer) ||
    customer < 1 ||
    !Number.isSafeInteger(b?.car) ||
    b.car < 1
  )
    return failure();
  const car = b.car;
  const [owner] = await db(
    "GET",
    query("items/garage_cars", "id,customer,vehicle", {
      id: car,
      customer,
      vehicle: 3482,
    }),
  );
  if (
    owner?.customer !== customer ||
    owner.id !== car ||
    owner.vehicle !== 3482
  )
    return failure();
  const scope = { customer, garage_car: car, vehicle: 3482 };
  if (b.task === "options") return { options: await options(db) };
  const rows = (
    await db(
      "GET",
      query(
        table,
        "id,customer,garage_car,vehicle,side,driver,service,notes,stage,submitted,report,kit.id,kit.code,kit.state,order_id.id,order_id.customer,order_id.garage_car,order_id.status,order_id.accepted_at",
        scope,
        "-submitted",
      ),
    )
  ).filter(
    (r) =>
      r.customer === customer && r.garage_car === car && r.vehicle === 3482,
  );
  if (b.task === "request") {
    const { driver, service, side, notes } = b;
    if (
      typeof driver !== "string" ||
      typeof service !== "string" ||
      (!Object.hasOwn(ideas, service) && !Object.hasOwn(drivers, driver)) ||
      !Object.hasOwn(services, service) ||
      !["left", "right"].includes(side) ||
      typeof notes !== "string" ||
      notes.length > 700
    )
      return failure();
    let description = notes.trim();
    if (Object.hasOwn(ideas, service)) {
      if (!description) return failure();
      if (driver !== "advise") {
        const choice = (await options(db)).find(
          (o) => o.slug === driver && (service !== "post" || o.post),
        );
        if (!choice) return failure();
        description = choice.name + " · " + description;
      }
    }
    const slot = [customer, car, side, driver, service].join(":");
    if (
      rows.some(
        (r) =>
          r.side === side &&
          r.service === service &&
          r.driver === driver &&
          !["released", "closed"].includes(r.stage),
      )
    )
      return {
        error: "That request is already open. Refresh to see its progress.",
      };
    const [photo] = await db(
      "GET",
      query("items/garage_captures", "id,revision,status", { ...scope, side }),
    );
    const evidence = ["submitted", "reviewed"].includes(photo?.status)
      ? { capture: photo.id, capture_revision: photo.revision }
      : {};
    const now = new Date().toISOString();
    await db("POST", table + "?fields=id", {
      ...scope,
      ...evidence,
      slot,
      driver,
      side,
      service,
      notes: description,
      stage: "requested",
      submitted: now,
      updated: now,
    });
    return { saved: true };
  }
  if (!["list", "observe"].includes(b.task)) return failure();
  const items = [];
  for (const r of rows) {
    const order = r.order_id;
    if (order && (order.customer !== customer || order.garage_car !== car))
      continue;
    const item = {
      id: r.id,
      title: services[r.service],
      driver:
        labels[r.driver] ||
        (r.driver === "advise" ? "Help me choose" : "Speaker preference"),
      side: r.side,
      notes: r.notes,
      stage: r.stage,
      submitted: r.submitted,
      order: order?.id,
      status: order?.status,
      report: r.report,
    };
    items.push(item);
    if (
      !r.kit ||
      r.service !== "kit" ||
      !approved(order) ||
      r.stage !== "testing" ||
      r.kit.state !== "open"
    )
      continue;
    item.kit = r.kit.code;
    const checks = await db(
      "GET",
      query("items/fitting_checks", "id,kit,title,instructions,target", {
        kit: r.kit.id,
      }),
    );
    item.checks = [];
    for (const c of checks) {
      if (c.kit !== r.kit.id) continue;
      const [last] = await db(
        "GET",
        query(
          "items/fitting_results",
          "outcome,review",
          { check_item: c.id, source: "garage" },
          "-observed_at",
        ),
      );
      if (b.task === "observe" && b.id === r.id && b.check === c.id) {
        if (
          ["pending", "accepted"].includes(last?.review) ||
          !["fits", "tight", "loose", "uncertain", "interference"].includes(
            b.outcome,
          ) ||
          typeof b.notes !== "string" ||
          b.notes.length > 700
        )
          return failure();
        await db("POST", "items/fitting_results?fields=id", {
          id: randomUUID(),
          check_item: c.id,
          outcome: b.outcome,
          notes: b.notes.trim(),
          source: "garage",
          observed_at: new Date().toISOString(),
          review: "pending",
        });
        return { saved: true };
      }
      item.checks.push({
        id: c.id,
        title: c.title,
        instructions: c.instructions,
        target: c.target,
        outcome: last?.outcome,
        review: last?.review,
      });
    }
  }
  return b.task === "list" ? { items } : failure();
}
module.exports = {
  commission,
  ideas,
  options,
  services,
  drivers,
  labels,
  approved,
};
