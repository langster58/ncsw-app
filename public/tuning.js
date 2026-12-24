(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    P = window.Processors;
  const text = (id, v) => ($(id).textContent = v);
  const show = (id, v) => ($(id).hidden = !v);
  const meter = window.TuningSpectrum;
  let garage = null;
  if (location.hash === "#garage") {
    try {
      garage = JSON.parse(sessionStorage.getItem("ncsw-tuning-handoff"));
      sessionStorage.removeItem("ncsw-tuning-handoff");
      if (!garage || garage.until <= Date.now()) throw Error();
      text("garageLabel", garage.label);
      show("shareRow", true);
    } catch {
      garage = null;
      text(
        "garageLabel",
        "Garage link expired. Return to Garage or join as a guest.",
      );
    }
    history.replaceState(null, "", location.pathname);
  }
  let token,
    invite,
    operator,
    device,
    sim,
    until,
    candidate,
    revision = -1,
    project,
    index = 0,
    online = false,
    pending,
    dirty = false,
    timer,
    ack,
    active = true;
  const letters = "ABCDEFGHIJKL";
  for (const p of P.list()) $("model").add(new Option(p.name, p.id));
  $("model").onchange = () => {
    const p = P.describe($("model").value);
    text(
      "spec",
      p.count +
        " outputs · " +
        p.rate / 1000 +
        " kHz · " +
        p.bands +
        " EQ slots per output" +
        (p.estimated ? " · Estimated" : ""),
    );
  };
  $("model").onchange();
  async function api(op, body = {}, secret = token) {
    const r = await fetch("/api/tuning", {
      method: "POST",
      credentials: body.garage ? "same-origin" : "omit",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + secret,
      },
      body: JSON.stringify({ op, ...body }),
    });
    if (!r.ok)
      throw Object.assign(
        Error(
          {
            400: "Check the input values.",
            403: "Key or invitation unavailable. Check the code and expiry.",
            409: "Session out of sync. Check the latest readback.",
            410: "Session ended or expired.",
          }[r.status] || "Relay unavailable.",
        ),
        { status: r.status },
      );
    return r.json();
  }
  function action(id, fn) {
    $(id).onclick = async () => {
      $(id).disabled = true;
      text("error", "");
      try {
        await fn();
      } catch (e) {
        text("error", e.message);
      } finally {
        $(id).disabled = false;
        buttons();
      }
    };
  }
  function buttons() {
    $("fields").disabled = !!pending || !active;
    $("send").disabled = !dirty || !online || !!pending || !active;
  }
  function finish(msg) {
    meter.close();
    clearTimeout(timer);
    active = false;
    token = invite = null;
    sim?.close();
    show("session", false);
    show("welcome", true);
    text("error", msg);
    $("consent").checked = false;
  }
  async function start(isOperator) {
    const field = isOperator ? "key" : "code",
      value = $(field).value.trim();
    if (!isOperator && !$("consent").checked)
      throw Error("Confirm consent before joining.");
    if (!(isOperator ? /^[a-f0-9]{64}$/ : /^[a-f0-9]{32}$/).test(value))
      throw Error(
        "Check the " + (isOperator ? "operator key." : "invitation code."),
      );
    if (!isOperator && garage && !$("shareVehicle").checked)
      throw Error(
        "Confirm the vehicle label or reopen this page for a guest session.",
      );
    const selected = $("model").value;
    $(field).value = "";
    $("create").disabled = $("join").disabled = true;
    let r;
    try {
      r = await api(
        isOperator ? "create" : "join",
        isOperator
          ? { device: selected }
          : {
              consent: true,
              ...(garage ? { garage: garage.ticket, shareVehicle: true } : {}),
            },
        value,
      );
    } finally {
      $("create").disabled = $("join").disabled = false;
    }
    garage = null;
    show("shareRow", false);
    text("garageLabel", "Guest session");
    text("identity", "");
    operator = isOperator;
    device = r.device || selected;
    token = r.token;
    invite = r.invite;
    until = r.until;
    sim = operator ? null : P.open(device);
    active = true;
    revision = -1;
    project = ack = candidate = pending = null;
    index = 0;
    dirty = online = false;
    text("role", operator ? "Operator" : "Customer");
    text("device", P.describe(device).name);
    text("time", "Ends " + new Date(until).toLocaleTimeString());
    text("number", r.number || "");
    text(
      "prompt",
      operator
        ? "Waiting for customer…"
        : "Read this number to the operator. Waiting for approval.",
    );
    text("log", "");
    text("status", "");
    text("copy", "Copy invitation code");
    show("welcome", false);
    show("session", true);
    show("pair", true);
    show("invite", operator);
    show("approve", false);
    show("desk", false);
    show("editor", operator);
    meter.init(!operator, () => api("silence").catch(() => {}));
    poll(token);
  }
  action("create", () => start(true));
  action("join", () => start(false));
  action("copy", async () => {
    await navigator.clipboard.writeText(invite);
    text("copy", "Invitation copied");
  });
  action("approve", async () => {
    await api("approve", { pair: candidate });
    show("approve", false);
    invite = null;
  });
  action("end", async () => {
    const key = token;
    finish("Session closed on this device.");
    try {
      await api("end", {}, key);
      text("error", "Session ended.");
    } catch {
      text(
        "error",
        "Closed locally. The relay could not confirm shutdown. Access expires automatically.",
      );
    }
  });
  function note(message) {
    const item = document.createElement("li");
    item.textContent = new Date().toLocaleTimeString() + " · " + message;
    $("log").prepend(item);
  }
  async function poll(key) {
    if (key !== token) return;
    try {
      const previous = pending;
      const r = await api("poll", { revision, ...meter.outgoing() }, key);
      if (key !== token || previous !== pending || pending === "sending")
        return;
      if (r.waiting) {
        if (operator)
          text(
            "identity",
            r.candidate?.vehicle
              ? "Garage · " + r.candidate.vehicle
              : r.candidate
                ? "Guest"
                : "",
          );
        if (operator) {
          candidate = r.candidate?.pair;
          text("number", r.candidate?.number || "");
          text(
            "prompt",
            candidate
              ? "Confirm the customer sees this same number."
              : Date.now() > until - 1500000
                ? "Invitation expired. End this session and create another."
                : "Waiting for customer…",
          );
          show("approve", !!candidate);
        }
        return;
      }
      text("identity", r.vehicle ? "Garage · " + r.vehicle : "Guest session");
      show("pair", false);
      show("desk", true);
      if (!operator && r.pending) {
        ack = sim.apply(r.pending);
        await api("ack", ack, key);
        if (key !== token) return;
        const local = sim.read();
        r.revision = local.revision;
        r.project = local.project;
        r.last = ack.id;
        ack = null;
      }
      if (!operator && sim.read().revision !== r.revision) {
        finish("Readback mismatch. Start a new simulation.");
        return;
      }
      if (r.project && r.revision !== revision) {
        const first = !project;
        const changed = first
          ? 0
          : r.project.channels.findIndex(
              (c, i) =>
                JSON.stringify(c) !== JSON.stringify(project.channels[i]),
            );
        revision = r.revision;
        project = r.project;
        if (!operator && changed >= 0) index = changed;
        note(
          first
            ? "Paired · baseline received"
            : "Revision " +
                revision +
                " · Output " +
                letters[changed >= 0 ? changed : index] +
                " confirmed",
        );
        if (first || !operator || pending === r.last || !dirty) load();
        else {
          dirty = false;
          load();
          text("error", "Readback changed. Review the output again.");
        }
      }
      if (operator && pending && !r.pending && r.last !== pending)
        note("Command unconfirmed · review before retrying");
      pending = operator ? r.pending?.id : null;
      meter.update(revision, r.measurement);
      online = r.online;
      text(
        "status",
        "Revision " +
          revision +
          " · " +
          (operator
            ? pending
              ? "Awaiting customer readback…"
              : online
                ? "Customer simulator online"
                : "Waiting for customer heartbeat…"
            : "Simulator ready · listening for edits"),
      );
      buttons();
    } catch (e) {
      if (key !== token) return;
      meter.close();
      meter.init(!operator, () => api("silence").catch(() => {}));
      online = false;
      buttons();
      if ([403, 410].includes(e.status)) {
        finish("Session ended or expired.");
        return;
      }
      text("status", "Connection interrupted · edits paused. Reconnecting…");
    } finally {
      if (key === token) timer = setTimeout(() => poll(key), 2200);
    }
  }
  function input(parent, label, value, step) {
    const el = document.createElement("input");
    el.type = "number";
    el.step = step;
    el.value = value;
    const l = document.createElement("label");
    l.textContent = label;
    l.append(el);
    parent.append(l);
    return el;
  }
  function menu(parent, label, values, value) {
    const el = document.createElement("select");
    const l = document.createElement("label");
    l.textContent = label;
    l.append(el);
    parent.append(l);
    for (const v of values) el.add(new Option(familyName(v), v));
    el.value = value;
    return el;
  }
  let filters = [],
    bands = [];
  function addBand(b) {
    const row = document.createElement("div");
    row.className = "row band";
    $("bands").append(row);
    const band = {
      hz: input(row, "Hz", b.hz, 0.1),
      db: input(row, "dB", b.db, 0.1),
      q: input(row, "Q", b.q, 0.01),
    };
    bands.push(band);
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.className = "alt";
    remove.onclick = () => {
      bands.splice(bands.indexOf(band), 1);
      row.remove();
      edit();
    };
    row.append(remove);
  }
  function load() {
    const c = project.channels[index],
      cap = P.describe(device);
    text("channels", "");
    project.channels.forEach((channel, i) => {
      const button = document.createElement("button");
      button.textContent = letters[i];
      button.setAttribute("aria-pressed", i === index);
      button.title = channel.name;
      button.onclick = () => {
        if (pending || dirty) {
          text(
            "error",
            "Send or discard the current edits before switching outputs.",
          );
          return;
        }
        index = i;
        load();
      };
      $("channels").append(button);
    });
    text("output", c.name);
    text(
      "read",
      [
        c.gain + " dB",
        c.delay + " ms",
        c.invert ? "Inverted" : "Normal polarity",
        c.mute ? "Muted" : "Unmuted",
        "HP " + filterText(c, "hp"),
        "LP " + filterText(c, "lp"),
        c.bands.length + " EQ bands",
      ].join(" · "),
    );
    stage(c);
    dirty = false;
    buttons();
  }
  function stage(c) {
    $("gain").value = c.gain;
    $("delay").value = c.delay;
    $("invert").checked = c.invert;
    $("mute").checked = c.mute;
    text("filters", "");
    filters = ["hp", "lp"].map((k) => {
      const row = document.createElement("div");
      $("filters").append(row);
      const s = shape(c, k),
        freq = input(
          row,
          (k === "hp" ? "High" : "Low") + "-pass Hz (0 off)",
          c[k],
          0.1,
        );
      const type = menu(row, "Filter", Object.keys(crossoverSlopes), s.family);
      const slope = menu(row, "dB/oct", crossoverSlopes[s.family], s.slope);
      const q = input(row, "Custom Q", s.q ?? 0.7, 0.1);
      q.parentNode.hidden = type.value !== "Self-define";
      type.onchange = () => {
        slope.replaceChildren(
          ...crossoverSlopes[type.value].map((v) => new Option(v, v)),
        );
        q.parentNode.hidden = type.value !== "Self-define";
        edit();
      };
      return { k, freq, type, slope, q };
    });
    text("bands", "");
    bands = [];
    c.bands.forEach(addBand);
    edit();
  }
  function draft() {
    const c = structuredClone(project.channels[index]);
    c.gain = $("gain").valueAsNumber;
    c.delay = $("delay").valueAsNumber;
    c.invert = $("invert").checked;
    c.mute = $("mute").checked;
    for (const { k, freq, type, slope, q } of filters) {
      c[k] = freq.valueAsNumber;
      const f = {
        family: type.value,
        slope: +slope.value,
        q: type.value === "Self-define" ? q.valueAsNumber : null,
      };
      if (c[k + "Filter"] || f.family !== "Linkwitz" || f.slope !== 24)
        c[k + "Filter"] = f;
    }
    c.bands = bands.map((b) => ({
      hz: b.hz.valueAsNumber,
      db: b.db.valueAsNumber,
      q: b.q.valueAsNumber,
    }));
    return P.inspect(device, index, c);
  }

  function plot(c, d) {
    const cv = $("chart"),
      g = cv.getContext("2d"),
      w = cv.width,
      h = cv.height;
    g.fillStyle = "#142e28";
    g.fillRect(0, 0, w, h);
    g.font = "22px system-ui";
    g.fillStyle = "#b1c9bc";
    g.strokeStyle = "#36524b";
    g.lineWidth = 1;
    const x = (f) => 70 + ((w - 150) * Math.log10(f / 20)) / 3,
      y = (db) => 20 + ((12 - db) * (h - 70)) / 48;
    for (const v of [12, 0, -12, -24, -36]) {
      g.beginPath();
      g.moveTo(70, y(v));
      g.lineTo(w - 60, y(v));
      g.stroke();
      g.fillText(v, 10, y(v) + 7);
    }
    for (const f of [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]) {
      g.beginPath();
      g.moveTo(x(f), 20);
      g.lineTo(x(f), h - 50);
      g.stroke();
      g.fillText(f < 1000 ? f : f / 1000 + "k", x(f) - 12, h - 12);
    }
    for (const [channel, color] of [
      [c, "#71e3ad"],
      [d, "#ff905a"],
    ]) {
      if (!channel) continue;
      const db = P.response(channel, P.describe(device).rate);
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i <= 600; i++) {
        const f = 20 * 10 ** (i / 200);
        g.lineTo(
          x(f),
          y(channel.mute ? -36 : Math.max(-36, Math.min(12, db(f)))),
        );
      }
      g.stroke();
    }
  }
  function edit() {
    text("error", "");
    $("add").disabled = bands.length >= P.describe(device).bands;
    const c = project.channels[index];
    try {
      const d = draft();
      const changes = Object.keys(d).filter(
        (k) => JSON.stringify(c[k]) !== JSON.stringify(d[k]),
      );
      dirty = changes.length > 0;
      text(
        "diff",
        dirty ? "Staged · " + changes.join(", ") : "Matches confirmed output",
      );
      plot(c, dirty ? d : null);
    } catch (e) {
      dirty = true;
      text("diff", e.message);
      plot(c);
    }
    buttons();
  }
  $("fields").oninput = edit;
  $("add").onclick = () => {
    addBand({ hz: 1000, db: 0, q: 1 });
    edit();
  };
  $("discard").onclick = load;
  $("restore").onclick = () => stage(P.blank(device).channels[index]);
  action("send", async () => {
    const key = token;
    const channel = draft();
    pending = "sending";
    buttons();
    try {
      const r = await api("send", { base: revision, index, channel }, key);
      if (key === token) {
        pending = r.id;
        text("status", "Awaiting customer readback…");
      }
    } catch (e) {
      pending = null;
      throw e;
    }
  });
  action("save", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "NCSW-simulation-" + device + "-r" + revision + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
