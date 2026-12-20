// Run from app with scripts/directus-api.sh run node scripts/garage-commissions.mjs
const base = process.env.DIRECTUS_URL.replace(/\/$/, "");
async function call(path, body) {
  const r = await fetch(base + "/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.DIRECTUS_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(path + " " + r.status + " " + (await r.text()).slice(0, 240));
  return (await r.json()).data;
}
const collection = "garage_commissions";
const fields = Object.entries({
  id: "uuid",
  customer: "integer",
  garage_car: "integer",
  vehicle: "integer",
  side: "string",
  service: "string",
  driver: "string",
  notes: "text",
  stage: "string",
  submitted: "timestamp",
  capture: "uuid",
  capture_revision: "integer",
  fabrication: "uuid",
  order_id: "integer",
  kit: "uuid",
  report: "text",
  slot: "string",
  updated: "timestamp",
}).map(([field, type]) => ({
  field,
  type,
  meta: {
    hidden: field === "slot",
    readonly: true,
    ...(field === "id" ? { special: ["uuid"] } : {}),
  },
  schema: {
    is_primary_key: field === "id",
    is_unique: ["slot", "order_id", "kit"].includes(field),
    is_nullable: [
      "capture",
      "capture_revision",
      "fabrication",
      "kit",
      "order_id",
      "report",
      "slot",
    ].includes(field),
  },
}));
if (!(await call("collections")).some((c) => c.collection === collection))
  await call("collections", {
    collection,
    meta: {
      icon: "engineering",
      note: "Private standalone engineering, trial kit and fabrication requests. Staff review required.",
      accountability: null,
    },
    schema: {},
    fields,
  });
const rel = await call("relations");
for (const [field, related_collection] of Object.entries({
  garage_car: "garage_cars",
  vehicle: "vehicles",
  customer: "customers",
  capture: "garage_captures",
  fabrication: "fabrication_revisions",
  order_id: "orders",
  kit: "fitting_kits",
})) {
  if (!rel.some((r) => r.collection === collection && r.field === field))
    await call("relations", {
      collection,
      field,
      related_collection,
      schema: { on_delete: field === "capture" ? "SET NULL" : "RESTRICT" },
    });
}
console.log(
  (await call("fields/" + collection)).length,
  "fields",
  (await call("collections/" + collection)).meta.accountability,
);
const pub = await fetch(base + "/items/" + collection + "?fields=id&limit=1");
if (pub.status !== 403) throw Error("Review public access " + pub.status);
console.log("Anonymous access denied");
