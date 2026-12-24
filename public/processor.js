// Same adapter contract in the customer browser, relay validator and operator editor.
(function (root, core) {
  "use strict";
  const { profiles, limits, preset, validate, response, crossoverSlopes } =
    core;
  const registry = new Map();
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const keys = (obj, names) =>
    check(
      obj &&
        Object.getPrototypeOf(obj) === Object.prototype &&
        Object.keys(obj).every((k) => names.includes(k)),
      "Unknown tuning parameter",
    );
  const units = { gain: "dB", delay: "ms", hz: "Hz", db: "dB", q: "" };
  function register(id, driver) {
    check(
      !registry.has(id) &&
        Object.hasOwn(profiles, id) &&
        driver.mode === "simulation" &&
        typeof driver.open === "function",
      "Invalid simulated driver",
    );
    registry.set(id, driver);
  }
  function describe(id) {
    const d = registry.get(id);
    check(d, "Unsupported processor");
    return structuredClone(d.capabilities);
  }
  function inspect(id, index, c) {
    const cap = describe(id);
    check(
      Number.isInteger(index) && index >= 0 && index < cap.count,
      "Unknown output",
    );
    keys(c, [
      "name",
      "gain",
      "delay",
      "invert",
      "mute",
      "hp",
      "lp",
      "hpFilter",
      "lpFilter",
      "bands",
    ]);
    check(
      typeof c.mute === "boolean" &&
        Array.isArray(c.bands) &&
        c.bands.length <= cap.bands,
      "Check mute and EQ band count",
    );
    for (const f of ["hpFilter", "lpFilter"])
      if (f in c) keys(c[f], ["family", "slope", "q"]);
    for (const b of c.bands) keys(b, ["hz", "db", "q"]);
    const p = preset(id);
    p.channels[index] = c;
    validate(p);
    for (const [k, v] of [
      ["gain", c.gain],
      ["delay", c.delay],
      ["hz", c.hp],
      ["hz", c.lp],
      ...c.bands.flatMap((b) => Object.entries(b)),
    ]) {
      const [min, max, step] = cap.limits[k];
      if (k === "hz" && v === 0) continue;
      check(
        v >= min &&
          v <= max &&
          Math.abs(v / step - Math.round(v / step)) < 1e-6,
        k + " requires increments of " + step + " " + units[k],
      );
    }
    return structuredClone(c);
  }
  function blank(id) {
    describe(id);
    const p = preset(id);
    for (const channel of p.channels) channel.mute = false;
    return p;
  }
  function simulation(id) {
    let project = blank(id),
      revision = 0,
      last = null,
      closed = false;
    function read() {
      check(!closed, "Simulator closed");
      return { revision, project: structuredClone(project) };
    }
    return {
      read,
      close() {
        closed = true;
      },
      apply(cmd, now = Date.now()) {
        check(
          !closed &&
            cmd.device === id &&
            typeof cmd.id === "string" &&
            /^[a-f0-9]{32}$/.test(cmd.id),
          "Wrong command or device",
        );
        if (last?.id === cmd.id) return structuredClone(last);
        check(
          cmd.base === revision &&
            Number.isSafeInteger(cmd.expires) &&
            now < cmd.expires,
          "Stale command",
        );
        project.channels[cmd.index] = inspect(id, cmd.index, cmd.channel);
        revision++;
        last = {
          id: cmd.id,
          revision,
          channel: read().project.channels[cmd.index],
        };
        return structuredClone(last);
      },
    };
  }
  for (const [id, p] of Object.entries(profiles)) {
    register(id, {
      mode: "simulation",
      capabilities: {
        ...p,
        id,
        mode: "simulation",
        hardware: false,
        bands: p.bands || 30,
        limits,
        crossoverSlopes,
      },
      open: () => simulation(id),
    });
  }
  const api = {
    list: () => Array.from(registry.keys(), describe),
    describe,
    inspect,
    blank,
    open(id) {
      describe(id);
      return registry.get(id).open();
    },
    response,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.Processors = api;
})(
  globalThis,
  typeof module !== "undefined"
    ? require("./tuning-core.js")
    : { profiles, limits, preset, validate, response, crossoverSlopes },
);
