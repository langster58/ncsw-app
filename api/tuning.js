// Ephemeral simulator only. No network/device forwarding, PC-Tool or catalog access.
const { randomBytes, createHash } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const processors = require("../public/processor");
const shop = "43bbb9bde808bd66285523c48ac56dc45548db72e00fecebe40b44da97d3d54e";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const random = (n = 32) => randomBytes(n).toString("hex");
const requireOk = (ok, status = 403) => {
  if (!ok) throw Object.assign(Error(), { status });
};
const valid = (s, n = 64) =>
  typeof s === "string" && s.length === n && /^[a-f0-9]+$/.test(s);
const prefix = "ncsw-sim-v1-";
async function run(cache, token, b, now, cookie) {
  const get = (k) => cache.get(prefix + k);
  const set = (k, v, until) =>
    cache.set(prefix + k, v, {
      ttl: Math.max(1, Math.ceil((until - now) / 1000)),
    });
  const { op } = b;
  if (op === "create") {
    requireOk(hash(token) === shop);
    requireOk(
      processors.list().some((p) => p.id === b.device),
      400,
    );
    const owner = random(),
      invite = random(16),
      sid = random(16),
      until = now + 1800000;
    await set(sid, { device: b.device, until }, until);
    await set(
      "state" + sid,
      { revision: 0, project: processors.blank(b.device) },
      until,
    );
    await set("auth" + hash(owner), { sid, role: "operator" }, until);
    await set(
      "invite" + hash(invite),
      { sid, expires: now + 300000 },
      now + 300000,
    );
    return { token: owner, invite, until };
  }
  if (op === "join") {
    requireOk(b.consent === true);
    const invite = await get("invite" + hash(token));
    requireOk(invite && invite.expires > now);
    const { sid } = invite;
    const s = await get(sid);
    requireOk(
      s &&
        s.until > now &&
        !(await get("ended" + sid)) &&
        !(await get("paired" + sid)),
    );
    let vehicle = null;
    if ("garage" in b) {
      requireOk(b.shareVehicle === true);
      vehicle = await require("../lib/tuning-garage").redeem(
        cache,
        b.garage,
        cookie,
        now,
      );
      requireOk(vehicle);
    }
    const customer = random(),
      pair = random(16);
    const candidate = {
      pair,
      vehicle,
      number: String(parseInt(pair.slice(0, 10), 16) % 1000000).padStart(
        6,
        "0",
      ),
      expires: invite.expires,
    };
    await set("candidate" + sid, candidate, invite.expires);
    await set(
      "auth" + hash(customer),
      { sid, role: "customer", pair },
      s.until,
    );
    return {
      token: customer,
      device: s.device,
      number: candidate.number,
      vehicle,
      until: s.until,
    };
  }
  const auth = await get("auth" + hash(token));
  requireOk(auth);
  const { sid, role, pair } = auth;
  const operator = role === "operator";
  const [s, ended, paired, candidate, state] = await Promise.all(
    ["", "ended", "paired", "candidate", "state"].map((k) => get(k + sid)),
  );
  requireOk(s && s.until > now && !ended && state, 410);
  if (!operator)
    requireOk(
      paired
        ? paired === pair
        : candidate?.pair === pair && candidate.expires > now,
    );
  if (op === "end") {
    await set("ended" + sid, true, s.until);
    await cache.delete(prefix + sid);
    return { ended: true };
  }
  if (op === "approve") {
    requireOk(
      operator &&
        !paired &&
        candidate &&
        candidate.expires > now &&
        candidate.pair === b.pair,
    );
    if (candidate.vehicle)
      await set("vehicle" + sid + candidate.pair, candidate.vehicle, s.until);
    await set("paired" + sid, candidate.pair, s.until);
    return { approved: true };
  }
  if (!paired) {
    requireOk(op === "poll");
    return {
      waiting: true,
      until: s.until,
      ...(operator && candidate?.expires > now ? { candidate } : {}),
    };
  }
  const pulse = "pulse" + sid + paired;
  const spectrum = "rta" + sid + paired;
  if (op === "silence") {
    requireOk(!operator);
    await cache.delete(prefix + spectrum);
    return { stopped: true };
  }
  const pendingKey = "cmd" + sid + paired + "-" + state.revision;
  const queued = await get(pendingKey);
  const pending = queued?.expires > now ? queued : null;
  const online = (await get(pulse)) > now - 12000;
  if (op === "poll") {
    let measurement = null;
    if ("measurement" in b) {
      requireOk(!operator);
      const m = b.measurement;
      requireOk(
        m &&
          Array.isArray(m.levels) &&
          m.levels.length === 31 &&
          m.levels.every((v) => Number.isFinite(v) && v >= -160 && v <= 60) &&
          ["test", "microphone"].includes(m.source) &&
          typeof m.corrected === "boolean" &&
          Number.isInteger(m.revision) &&
          m.revision === state.revision,
        400,
      );
      await set(
        spectrum,
        {
          levels: m.levels,
          source: m.source,
          corrected: m.corrected,
          revision: m.revision,
          at: now,
        },
        now + 7000,
      );
    }
    if (!operator) await set(pulse, now, now + 12000);
    else {
      const frame = await get(spectrum);
      if (frame && frame.at + 7000 > now && frame.revision === state.revision)
        measurement = frame;
    }
    return {
      until: s.until,
      revision: state.revision,
      online,
      measurement,
      vehicle: (await get("vehicle" + sid + paired)) || null,
      last: state.last,
      ...(b.revision === state.revision ? {} : { project: state.project }),
      ...(pending?.expires > now
        ? {
            pending: operator
              ? { id: pending.id, expires: pending.expires }
              : pending,
          }
        : {}),
    };
  }
  if (op === "send") {
    requireOk(operator);
    requireOk(
      online && b.base === state.revision && !pending && s.until - now > 12000,
      409,
    );
    let channel;
    try {
      channel = processors.inspect(s.device, b.index, b.channel);
    } catch {
      requireOk(false, 400);
    }
    const cmd = {
      device: s.device,
      index: b.index,
      base: b.base,
      channel,
      id: random(16),
      expires: now + 10000,
    };
    await set(pendingKey, cmd, cmd.expires);
    return { id: cmd.id };
  }
  if (op === "ack") {
    requireOk(!operator);
    if (state.last === b.id && valid(b.id, 32)) return { accepted: true };
    requireOk(
      pending &&
        pending.id === b.id &&
        pending.expires > now &&
        state.revision + 1 === b.revision &&
        isDeepStrictEqual(b.channel, pending.channel),
      409,
    );
    state.project.channels[pending.index] = pending.channel;
    await set(
      "state" + sid,
      { ...state, last: b.id, revision: b.revision },
      s.until,
    );
    return { accepted: true };
  }
  requireOk(false, 400);
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const h = req.headers;
    requireOk(
      req.method === "POST" &&
        h.origin === "https://" + h.host &&
        h["content-type"] === "application/json" &&
        +h["content-length"] <= 12000 &&
        typeof req.body?.op === "string",
      400,
    );
    const token = /^Bearer ([0-9a-f]{32,64})$/.exec(h.authorization || "")?.[1];
    requireOk(valid(token, req.body.op === "join" ? 32 : 64));
    const { getCache } = require("@vercel/functions");
    return res.json(
      await run(getCache(), token, req.body, Date.now(), h.cookie),
    );
  } catch (e) {
    return res
      .status([400, 403, 409, 410].includes(e.status) ? e.status : 503)
      .json({ available: false });
  }
};
