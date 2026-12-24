const assert = require("node:assert/strict"),
  test = require("node:test"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const P = require("../public/processor");
const shop = "e".repeat(64);
function harness() {
  const store = new Map(),
    mod = {};
  const cache = {
    get: (k) => structuredClone(store.get(k)),
    set: (k, v) => store.set(k, structuredClone(v)),
    delete: (k) => store.delete(k),
  };
  const src = fs
    .readFileSync(__dirname + "/../api/tuning.js", "utf8")
    .replace(
      /const shop\s*=\s*['"][0-9a-f]+['"]/,
      'const shop="' +
        crypto.createHash("sha256").update(shop).digest("hex") +
        '"',
    );
  let now = Date.now();
  new Function("module", "require", "Date", src)(
    mod,
    (k) => (k === "@vercel/functions" ? { getCache: () => cache } : require(k)),
    { now: () => now },
  );
  async function call(
    token,
    op,
    body = {},
    expected = 200,
    origin = "https://example.org",
    cookie,
  ) {
    const res = {
      setHeader() {},
      status(status) {
        this.code = status;
        return this;
      },
      json(data) {
        assert.equal(this.code || 200, expected, op);
        return data;
      },
    };
    return mod.exports(
      {
        method: "POST",
        headers: {
          host: "example.org",
          origin,
          cookie,
          "content-length": 500,
          "content-type": "application/json",
          authorization: "Bearer " + token,
        },
        body: { op, ...body },
      },
      res,
    );
  }
  return { call, cache, advance: (ms) => (now += ms) };
}
for (const p of P.list())
  test(p.name + " simulated contract", () => {
    const host = P.open(p.id),
      project = host.read().project;
    assert.equal(p.hardware, false);
    assert.equal(project.channels.length, p.count);
    const channel = {
      ...project.channels[0],
      mute: true,
      delay: 0.23,
      gain: -3,
      hp: 80,
      bands: [{ hz: 250, db: -3, q: 1.2 }],
    };
    const cmd = {
      id: "1".repeat(32),
      index: 0,
      base: 0,
      channel,
      device: p.id,
      expires: 100,
    };
    assert.throws(() => host.apply(cmd, 100));
    const ack = host.apply(cmd, 10);
    assert.deepEqual(host.apply(cmd, 15), ack);
    assert.equal(host.read().revision, 1);
    assert.throws(() => host.apply({ ...cmd, id: "2".repeat(32) }, 10));
    assert.throws(() => P.inspect(p.id, p.count, channel));
    for (const bad of [
      { gain: 0.01 },
      { mute: 1 },
      { hp: 100, lp: 80 },
      { bands: Array(p.bands + 1).fill(channel.bands[0]) },
      { command: "run" },
      { delay: Infinity },
    ])
      assert.throws(() => P.inspect(p.id, 0, { ...channel, ...bad }));
    host.close();
    assert.throws(() => host.read());
  });
test("roles, consent, approval, exact readback, revocation and isolation", async () => {
  const { call, advance } = harness();
  const device = "msix";
  await call("a".repeat(64), "create", { device }, 403);
  await call(shop, "create", { device }, 400, "https://other.test");
  await call(shop, "create", { device: "usb" }, 400);
  const { token: op, invite } = await call(shop, "create", { device });
  const other = await call(shop, "create", { device });
  await call(invite, "join", {}, 403);
  const { token: client, number } = await call(invite, "join", {
    consent: true,
  });
  const { candidate } = await call(op, "poll");
  assert.equal(number, candidate.number);
  assert.equal((await call(client, "poll")).project, undefined);
  await call(other.token, "approve", candidate, 403);
  await call(client, "approve", candidate, 403);
  await call(op, "approve", candidate);
  await call(invite, "join", { consent: true }, 403);
  const host = P.open(device);
  const channel = { ...host.read().project.channels[2], gain: -2 };
  const req = { index: 2, channel, base: 0 };
  await call(op, "send", req, 409);
  await call(client, "poll");
  await call(client, "send", req, 403);
  await call(op, "send", { ...req, channel: { ...channel, gain: 20 } }, 400);
  const sent = await call(op, "send", req);
  await call(op, "send", req, 409);
  const { pending } = await call(client, "poll");
  assert.equal(pending.id, sent.id);
  const ack = host.apply(pending);
  await call(op, "ack", ack, 403);
  await call(client, "ack", { ...ack, channel: { ...channel, gain: 3 } }, 409);
  assert.equal((await call(op, "poll")).revision, 0);
  await call(client, "ack", ack);
  await call(client, "ack", ack);
  const result = await call(op, "poll");
  assert.equal(result.revision, 1);
  assert.deepEqual(result.project, host.read().project);
  await call(op, "send", req, 409);
  await call(op, "send", { ...req, base: 1 });
  const delayed = host.apply((await call(client, "poll")).pending);
  advance(11000);
  await call(client, "ack", delayed, 409);
  await call(client, "end");
  await call(op, "poll", {}, 410);
});
test("invite and session deadlines", async () => {
  const { call, advance } = harness();
  const { token, invite } = await call(shop, "create", { device: "mini" });
  advance(300001);
  await call(invite, "join", { consent: true }, 403);
  advance(1500000);
  await call(token, "poll", {}, 410);
});

const garage = require("../lib/tuning-garage"),
  { hz, spectrum, corrections, average } = require("../public/tuning-rta");
test("Garage handoff requires existing ownership, cookie, explicit sharing and unexpired invitation", async () => {
  const { cache, call } = harness();
  const now = Date.now(),
    raw = "b".repeat(64),
    cookie = "__Host-ncsw_build=" + raw;
  const record = {
    vehicles: [
      {
        id: 7,
        name: "Test vehicle",
        vin: "excluded",
        history: [{ id: 19, scope: "excluded" }],
      },
    ],
  };
  const grant = {
    session_until: new Date(now + 900000),
    expires_at: new Date(now + 1000000),
  };
  const issue = (body) => garage.issue(cache, record, body, raw, grant, now);
  assert.equal(await issue({ car: 8 }), null);
  assert.equal(await issue({ car: 7, order: 20 }), null);
  const expired = await issue({ car: 7 });
  assert.equal(
    await garage.redeem(cache, expired.ticket, cookie, now + 300001),
    null,
  );
  const { ticket } = await issue({ car: 7, order: 19 });
  const { token, invite } = await call(shop, "create", { device: "msix" });
  const body = { consent: true, garage: ticket, shareVehicle: true };
  await call(
    invite,
    "join",
    { ...body, shareVehicle: false },
    403,
    undefined,
    cookie,
  );
  await call(invite, "join", body, 403);
  const customer = await call(invite, "join", body, 200, undefined, cookie);
  assert.equal(customer.vehicle, "Test vehicle · Order #19");
  await call(invite, "join", body, 403, undefined, cookie);
  const { candidate } = await call(token, "poll");
  await call(token, "approve", candidate);
  assert.equal((await call(token, "poll")).vehicle, customer.vehicle);
});
test("calibration, FFT band assignment and energy averaging", () => {
  const bins = new Float32Array(16384).fill(-Infinity);
  bins[Math.round((1000 * 32768) / 48000)] = -30;
  const a = spectrum(bins, 48000, null);
  assert.equal(hz[a.indexOf(Math.max(...a))], 1000);
  const cal = corrections("* mic file\n20 0\n1000 2\n20000 0");
  assert.equal(spectrum(bins, 48000, cal)[17], -28);
  assert.equal(average([a, a])[17], -30);
  assert.throws(() => corrections("20 1\n10 3\n20000 3"));
  assert.throws(() => corrections("50 1\n100 3"));
});
test("remote analyzer rejects unpaired or operator spectra, strips extras and expires", async () => {
  const { call, advance } = harness();
  const { token, invite } = await call(shop, "create", { device: "mini" });
  const { token: customer } = await call(invite, "join", { consent: true });
  const measurement = {
    source: "test",
    corrected: false,
    levels: Array(31).fill(-45),
    revision: 0,
    extra: "omit",
  };
  await call(customer, "poll", { measurement });
  await call(token, "approve", (await call(token, "poll")).candidate);
  assert.equal((await call(token, "poll")).measurement, null);
  await call(token, "poll", { measurement }, 403);
  await call(
    customer,
    "poll",
    { measurement: { ...measurement, levels: [1] } },
    400,
  );
  await call(customer, "poll", { measurement });
  const read = await call(token, "poll");
  assert.deepEqual(read.measurement.levels, measurement.levels);
  assert.equal(read.measurement.extra, undefined);
  await call(customer, "silence");
  assert.equal((await call(token, "poll")).measurement, null);
  await call(customer, "poll", { measurement });
  advance(8000);
  assert.equal((await call(token, "poll")).measurement, null);
});
