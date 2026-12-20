import { execFileSync } from "node:child_process";
const api = (method, path, data) =>
  JSON.parse(
    execFileSync(
      "scripts/directus-api.sh",
      [method, "/" + path, ...(data ? ["--data-binary", "@-"] : [])],
      { input: JSON.stringify(data), maxBuffer: 12e6 },
    ),
  ).data;
const schema = {
  garage_advisor_threads: {
    code: "string",
    customer: "@customers",
    garage_car: "@garage_cars",
    conversation: "json",
    revision: "string",
  },
  advisor_daily_slots: { code: "string" },
};
const existing = await api("GET", "collections");
for (const [collection, defs] of Object.entries(schema)) {
  const fields = Object.entries({ id: "uuid", ...defs }).map(([field, t]) => {
    const rel = t.startsWith("@"),
      type = rel
        ? {
            "@jobs": "string",
            "@customers": "integer",
            "@garage_cars": "integer",
            "@orders": "integer",
            "@system_versions": "integer",
            "@vehicles": "integer",
          }[t] || "uuid"
        : t;
    return {
      field,
      type,
      ...(field === "id"
        ? {
            schema: { is_primary_key: true },
            meta: { special: ["uuid"], hidden: true },
          }
        : rel
          ? { meta: { special: ["m2o"], interface: "select-dropdown-m2o" } }
          : type === "json"
            ? { meta: { special: ["cast-json"], interface: "input-code" } }
            : field === "code"
              ? { schema: { is_unique: true, is_nullable: false } }
              : {}),
    };
  });
  if (!existing.some((c) => c.collection === collection))
    await api("POST", "collections", {
      collection,
      fields,
      schema: {},
      meta: { icon: "handyman", display_template: "{{code}}" },
    });
  const links = await api("GET", "relations/" + collection);
  for (const [field, t] of Object.entries(defs))
    if (t.startsWith("@") && !links.some((l) => l.field === field))
      await api("POST", "relations", {
        collection,
        field,
        related_collection: t.slice(1),
        schema: { on_delete: "RESTRICT" },
      });
  console.log(collection, "ready");
}
