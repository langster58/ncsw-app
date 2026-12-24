const { garageRecord } = require("../lib/garage");
// No caller-supplied Directus paths, file identifiers, fields or filters.
const { createHash, randomBytes } = require("node:crypto");
const { matches } = require("../lib/portal-password");
const { projection, details, folder } = require("../lib/handover");
const { quoteRecord } = require("../lib/quote-portal");
const pattern = /^[a-f0-9]{32}$/;
const cookie = "__Host-ncsw_build";
const attempts = new Map();
const digest = (s) => createHash("sha256").update(s).digest("hex");
const fields = [
  "id",
  "enabled",
  "expires_at",
  "build",
  "session_until",
  "session_hash",
];
const buildFields = [
  "report_copy",
  "related_order.id",
  "related_order.customer",
  "related_order.garage_car.id",
  "related_order.garage_car.customer",
  "customer_sections",
  "held_photo",
  "held_video",
  ...Object.keys(details),
  "example.title",
  "example.status",
  "example.summary",
  "example.install_type.title",
  "example.enhanced",
  "example.hero_image",
  "example.video",
];
async function upstream(path, init = {}) {
  const origin = (
    process.env.DIRECTUS_URL ||
    process.env.EXPO_PUBLIC_DIRECTUS_URL ||
    ""
  ).trim();
  if (!origin || !process.env.DIRECTUS_TOKEN)
    throw Error("Missing configuration");
  const result = await fetch(origin.replace(/\/$/, "") + "/" + path, {
    ...init,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + process.env.DIRECTUS_TOKEN.trim(),
      ...init.headers,
    },
  });
  if (!result.ok) throw Error("Upstream " + result.status);
  return result;
}
async function get(path) {
  return (await (await upstream(path)).json()).data;
}
async function db(method, path, body) {
  if (method === "GET") return get(path);
  const result = await upstream(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (method !== "DELETE") return (await result.json()).data;
}
async function update(table, id, patch) {
  await upstream("items/" + table + "/" + id + "?fields=id", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}
function limit(key) {
  const now = Date.now();
  if (attempts.size > 2000)
    for (const [k, b] of attempts) if (b.until < now) attempts.delete(k);
  if (attempts.size > 4000) return true;
  let b = attempts.get(key);
  if (!b || b.until < now) {
    b = { until: now + 60000, n: 0 };
    attempts.set(key, b);
  }
  return ++b.n > 10;
}
function session(res, value, age) {
  res.setHeader(
    "Set-Cookie",
    cookie +
      "=" +
      value +
      "; Path=/; Max-Age=" +
      age +
      "; HttpOnly; Secure; SameSite=Strict",
  );
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  function json(code, obj = {}) {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(obj));
  }
  try {
    const { action, invite } = req.query;
    if (!pattern.test(String(invite)) || typeof invite !== "string")
      return json(401);
    const garage = req.query.garage === "1";
    if (garage && req.query.quote === "1") return json(403);
    const quote = req.query.quote === "1",
      table = garage
        ? "garage_access"
        : quote
          ? "quote_access"
          : "portal_access",
      approve =
        quote && ["approve", "appointment", "destination"].includes(action);
    if (
      quote &&
      ![
        "login",
        "logout",
        "record",
        "approve",
        "appointment",
        "destination",
      ].includes(action)
    )
      return json(403);
    const login = action === "login",
      logout = action === "logout";
    if (
      login ||
      logout ||
      approve ||
      (garage && ["design", "capture", "commission", "advisor", "tuning"].includes(action))
    ) {
      if (
        req.method !== "POST" ||
        req.headers.origin !== "https://" + req.headers.host ||
        req.headers["content-type"] !== "application/json"
      )
        return json(403);
      if (login && limit(invite)) return json(429);
    } else if (
      req.method !== "GET" ||
      !["record", "photo", "video"].includes(action)
    )
      return json(400);
    const raw = req.headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    if (!login && !/^[a-f0-9]{64}$/.test(raw || "")) return json(401);
    const select = fields.filter((x) => (!garage && !quote) || x !== "build");
    if (garage) select.push("customer");
    if (quote) select.push("order_id", "fingerprint");
    if (login) select.push("password_hash");
    const lookup = () =>
      get(
        "items/" +
          table +
          "?fields=" +
          select.join(",") +
          "&limit=1&filter[invite][_eq]=" +
          invite,
      );
    const [grant] = await lookup();
    if (!grant?.enabled || !(Date.parse(grant.expires_at) > Date.now()))
      return json(401);
    if (login) {
      if (!(await matches(req.body?.password, grant.password_hash)))
        return json(401);
      const token = randomBytes(32).toString("hex");
      await update(table, grant.id, {
        session_hash: digest(invite + token),
        session_until: new Date(Date.now() + 1800000).toISOString(),
        last_login: new Date().toISOString(),
      });
      session(res, token, 1800);
      return json(200, { ok: true });
    }
    if (
      !(Date.parse(grant.session_until) > Date.now()) ||
      digest(invite + raw) !== grant.session_hash
    )
      return json(401);
    if (logout) {
      session(res, "", 0);
      await update(table, grant.id, {
        session_hash: null,
        session_until: null,
      });
      return json(200, { ok: true });
    }
    if (quote) {
      if (approve && !/^[a-f0-9]{64}$/.test(req.body?.version || ""))
        return json(400);
      const [code, result] = await quoteRecord(
        db,
        grant,
        approve ? req.body.version : undefined,
        async () => {
          const [fresh] = await lookup();
          return (
            fresh?.enabled &&
            fresh.id === grant.id &&
            fresh.order_id === grant.order_id &&
            fresh.fingerprint === grant.fingerprint &&
            Date.parse(fresh.expires_at) > Date.now() &&
            Date.parse(fresh.session_until) > Date.now() &&
            fresh.session_hash === digest(invite + raw)
          );
        },
        action === "appointment" ? req.body : undefined,
        action === "destination" ? (req.body?.address ?? null) : undefined,
      );
      return json(code, result);
    }
    if (action === "approve") return json(403);
    let doc;
    if (garage) {
      if(action==="advisor"){
        const result=await require("../lib/kit").garageThread(db,grant.customer,req.body)
        return json(result.error?400:200,result)
      }
      if(action==="commission"){
        const result=await require("../lib/garage-commissions").commission(db,grant.customer,req.body)
        return json(result.error?400:200,result)
      }
      if (action === "capture") {
        const result = await require("../lib/garage-captures").capture(
          db,
          grant.customer,
          req.body,
        );
        return json(result.error ? 400 : 200, result);
      }
      if (action === "design") {
        const result = await require("../lib/garage-designs").garageDesign(
          db,
          grant.customer,
          req.body,
        );
        return json(result.error ? 400 : 200, result);
      }
      const record = await garageRecord(get, grant.customer, buildFields);
      if (action === "tuning") {
        const result = await require("../lib/tuning-garage").issue(
          require("@vercel/functions").getCache(), record, req.body, raw, grant, Date.now()
        );
        return result ? json(200, result) : json(403);
      }
      const docs = record.vehicles.flatMap((car) =>
        car.history.flatMap((o) => o.installations),
      );
      if (action === "record") {
        for (const d of docs)
          for (const section of d.sections)
            if (["photo", "video"].includes(section.key)) delete section.value;
        return json(200, record);
      }
      doc = docs.find((d) => d.id === req.query.build);
      if (!doc) return json(403);
    } else {
      const b = await get(
        "items/build_records/" +
          grant.build +
          "?fields=" +
          buildFields.join(","),
      );
      const e = b.example;
      if (!e || !["draft", "published"].includes(e.status)) return json(403);
      doc = projection({
        b,
        e,
        photo: e.hero_image || b.held_photo,
        video: e.video || b.held_video,
      });
    }
    if (!doc.sections.length) return json(403);
    if (action === "record") {
      for (const section of doc.sections)
        if (["photo", "video"].includes(section.key)) delete section.value;
      return json(200, doc);
    }
    const id = doc.sections.find((s) => s.key === action)?.value;
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) return json(403);
    const file = await get("files/" + id + "?fields=type,folder,filesize");
    if (
      file.folder !== folder ||
      !(
        action === "photo"
          ? ["image/jpeg", "image/webp", "image/png"]
          : ["video/mp4"]
      ).includes(file.type)
    )
      return json(403);
    const size = Number(file.filesize);
    if (!(size > 0 && size < 32000000)) return json(413);
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = range ? Number(range[1]) : 0,
      end = Math.min(range?.[2] ? Number(range[2]) : size - 1, size - 1);
    if (start > end || start < 0 || !Number.isSafeInteger(start))
      return json(416);
    const response = await upstream("assets/" + id, {
      headers: range ? { Range: "bytes=" + start + "-" + end } : {},
    });
    if (response.status === 206) {
      res.statusCode = 206;
      res.setHeader("Content-Range", response.headers.get("content-range"));
    }
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", file.type);
    for await (const chunk of response.body) res.write(chunk);
    res.end();
  } catch (err) {
    console.error(
      "Portal request failed",
      /^Upstream \d+$/.test(err.message) ? err.message : "Service unavailable",
    );
    if (!res.headersSent) {
      // Support references distinguish deployment issues without returning upstream data.
      const reference =
        {
          "Missing configuration": "P01",
          "Upstream 401": "P02",
          "Upstream 403": "P03",
          "Upstream 400": "P04",
          "Upstream 404": "P05",
        }[err.message] || (err.name === "TypeError" ? "P06" : "P07");
      return json(503, { reference });
    }
    res.end();
  }
};
