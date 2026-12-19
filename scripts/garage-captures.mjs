// Run from app with scripts/directus-api.sh run node scripts/garage-captures.mjs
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
const collection = "garage_captures";
const fields = Object.entries({
  id: "uuid",
  customer: "integer",
  garage_car: "integer",
  vehicle: "integer",
  audio: "uuid",
  side: "string",
  protocol: "string",
  status: "string",
  revision: "integer",
  views: "json",
  context_photo: "text",
  scale_photo: "text",
  profile_photo: "text",
  sight_photo: "text",
  reuse: "boolean",
  submitted: "timestamp",
  review: "json",
  updated: "timestamp",
  slot: "string",
}).map(([field, type]) => ({
  field,
  type,
  meta: {
    hidden: field.endsWith("_photo"),
    readonly: true,
    ...(field === "id" ? { special: ["uuid"] } : {}),
  },
  schema: {
    is_primary_key: field === "id",
    is_unique: field === "slot",
    is_nullable:
      field.endsWith("_photo") ||
      ["submitted", "review", "audio"].includes(field),
  },
}));
if (!(await call("collections")).some((c) => c.collection === collection))
  await call("collections", {
    collection,
    meta: {
      icon: "photo_camera",
      note: "Private Garage evidence. No public access or media publication.",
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
  audio: "factory_audio_systems",
})) {
  if (!rel.some((r) => r.collection === collection && r.field === field))
    await call("relations", {
      collection,
      field,
      related_collection,
      schema: { on_delete: field === "garage_car" ? "CASCADE" : "RESTRICT" },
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
