// Only third-octave measurements cross the relay. The audio graph has no output.
(function () {
  "use strict";
  const hz = [
    20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
    800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000,
    12500, 16000, 20000,
  ];
  const clamp = (v) => Math.max(-160, Math.min(60, Math.round(v * 10) / 10));
  function corrections(raw) {
    const points = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim() || /^[\s]*[*#;"]/.test(line)) continue;
      const cells = line
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      const [f, db] = cells;
      if (
        cells.length < 2 ||
        cells.length > 3 ||
        !cells.every(Number.isFinite) ||
        !(f > 0 && f <= 200000) ||
        Math.abs(db) > 40 ||
        points.at(-1)?.[0] >= f
      )
        throw Error(
          "Use ascending Hz and additive correction in dB. Optional phase is ignored.",
        );
      points.push([f, db]);
    }
    if (points.length < 2 || points[0][0] > 20 || points.at(-1)[0] < 20000)
      throw Error("Correction data must cover 20 Hz to 20 kHz.");
    let i = 1;
    return hz.map((f) => {
      while (points[i][0] < f) i++;
      const [a, x] = points[i - 1],
        [b, y] = points[i];
      return x + ((y - x) * Math.log(f / a)) / Math.log(b / a);
    });
  }
  function spectrum(bins, rate, cal) {
    if (!Number.isFinite(rate) || rate < 44100 || bins.length < 16384)
      throw Error("Use a 44.1 kHz or higher input.");
    const step = rate / (2 * bins.length);
    return hz.map((f, i) => {
      const lo = Math.max(
          1,
          Math.ceil((i ? Math.sqrt(f * hz[i - 1]) : f / 2 ** (1 / 6)) / step),
        ),
        hi = Math.min(
          bins.length,
          Math.ceil(
            (i < 30 ? Math.sqrt(f * hz[i + 1]) : f * 2 ** (1 / 6)) / step,
          ),
        );
      let power = 0;
      for (let j = lo; j < hi; j++)
        if (Number.isFinite(bins[j])) power += 10 ** (bins[j] / 10);
      return clamp(10 * Math.log10(Math.max(1e-16, power)) + (cal?.[i] || 0));
    });
  }
  function average(rows) {
    if (!rows.length) throw Error("No measurement");
    return hz.map((_, i) =>
      clamp(
        10 *
          Math.log10(
            rows.reduce((sum, r) => sum + 10 ** (r[i] / 10), 0) / rows.length,
          ),
      ),
    );
  }
  if (typeof module !== "undefined") {
    module.exports = { hz, corrections, spectrum, average };
    return;
  }
  const $ = (id) => document.getElementById(id);
  let stream,
    context,
    interval,
    frame,
    epoch = 0,
    age,
    stopRemote,
    local = false,
    reading,
    history = [],
    revision = -1;
  function draw(data) {
    reading = data;
    $("capture").disabled = !data;
    const cv = $("rta"),
      g = cv.getContext("2d"),
      width = cv.width / 31;
    g.fillStyle = "#142e28";
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = "#dce8dd";
    g.font = "21px system-ui";
    if (!data) {
      g.fillText("No spectrum shared", 22, 42);
      return;
    }
    const max = Math.ceil(Math.max(...data.levels) / 10) * 10;
    data.levels.forEach((db, i) => {
      const h = Math.max(1, Math.min(230, ((db - max + 70) * 230) / 70));
      g.fillStyle = data.source === "test" ? "#ff976d" : "#72d9aa";
      g.fillRect(width * i + 5, 261 - h, width - 9, h);
      g.fillStyle = "#f1f4ef";
      if (i % 3 === 0)
        g.fillText(
          hz[i] >= 1000 ? hz[i] / 1000 + "k" : hz[i],
          width * i + 3,
          294,
        );
    });
    $("rtaLabel").textContent =
      (data.source === "test"
        ? "Synthetic test · no microphone"
        : "Microphone · " +
          (data.corrected ? "frequency correction on" : "uncorrected")) +
      " · Relative dB · top " +
      max +
      " · 70 dB span · revision " +
      data.revision;
  }
  function stop(reason = "Sharing off") {
    epoch++;
    clearInterval(interval);
    clearTimeout(age);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    context?.close().catch(() => {});
    context = null;
    frame = null;
    history = [];
    draw(null);
    $("rtaLabel").textContent = reason;
    $("micOptions").disabled = false;
    $("stopMic").disabled = true;
  }
  async function devices() {
    const list = await navigator.mediaDevices.enumerateDevices();
    const el = $("inputMic"),
      previous = el.value;
    el.replaceChildren(new Option("Default microphone", ""));
    for (const d of list.filter(
      (d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default",
    ))
      el.add(new Option(d.label || "Microphone " + el.length, d.deviceId));
    el.value = previous;
  }
  function receive(row) {
    if (!local || (row.source==="microphone" && document.hidden)) return;
    frame = { ...row, revision };
    draw(frame);
  }
  function begin() {
    stop();
    $("micOptions").disabled = true;
    $("stopMic").disabled = false;
    return epoch;
  }
  $("testMic").onclick = () => {
    if (!local) return;
    begin();
    const tick = () =>
      receive({
        source: "test",
        corrected: false,
        levels: hz.map((f, i) =>
          clamp(
            -55 + 7 * Math.sin(i * 0.65 + performance.now() / 1600) - i * 0.35,
          ),
        ),
      });
    tick();
    interval = setInterval(tick, 350);
  };
  $("startMic").onclick = async () => {
    if (!local) return;
    if(document.hidden)return;
    const id = begin();
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("Microphone input is unavailable in this browser.");
      const file = $("correction").files[0];
      if (file?.size > 300000)
        throw Error("Choose a smaller calibration file.");
      const ctx = (context = new AudioContext());
      await ctx.resume();
      const cal = file ? corrections(await file.text()) : null;
      if (id !== epoch) return;
      const device = $("inputMic").value;
      const input = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(device ? { deviceId: { exact: device } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      if (id !== epoch) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = input;
      devices().catch(() => {});
      const track = input.getAudioTracks()[0],
        settings = track.getSettings();
      $("inputInfo").textContent =
        (track.label || "Mic") +
        " · " +
        ctx.sampleRate +
        " Hz" +
        (settings.echoCancellation ||
        settings.autoGainControl ||
        settings.noiseSuppression
          ? " · Input processing active"
          : "");
      track.onended = () => {
        if (epoch === id) $("stopMic").click();
      };
      if (ctx.sampleRate < 44100)
        throw Error("Choose an input at 44.1 kHz or above.");
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32768;
      analyser.smoothingTimeConstant = 0;
      ctx.createMediaStreamSource(input).connect(analyser);
      const bins = new Float32Array(analyser.frequencyBinCount),
        ready = performance.now() + (1000 * analyser.fftSize) / ctx.sampleRate;
      $("rtaLabel").textContent = "Microphone active · waiting for signal";
      interval = setInterval(() => {
        if (id !== epoch || performance.now() < ready) return;
        analyser.getFloatFrequencyData(bins);
        if (!bins.some((v) => v > -110)) {
          frame = null;
          history = [];
          draw(null);
          $("rtaLabel").textContent = "Microphone active · no signal";
          return;
        }
        history.push(spectrum(bins, ctx.sampleRate, cal));
        if (history.length > 6) history.shift();
        receive({
          source: "microphone",
          corrected: !!cal,
          levels: average(history),
        });
      }, 250);
    } catch (e) {
      if (id === epoch) stop(e.message);
    }
  };
  $("stopMic").onclick = () => {
    stop();
    stopRemote?.();
  };
  $("capture").onclick = () => {
    if (!reading) return;
    const a = document.createElement("a");
    const csv = [
      "frequency_hz,relative_db,source,frequency_corrected,revision",
      ...hz.map((f, i) =>
        [
          f,
          reading.levels[i],
          reading.source,
          reading.corrected,
          reading.revision,
        ].join(","),
      ),
    ].join("\r\n");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "NCSW-" + reading.source + "-R" + reading.revision + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && local && context) $("stopMic").click();
  });
  window.addEventListener("pagehide", () => stop());
  window.TuningSpectrum = {
    init(customer, fn) {
      stop();
      local = customer;
      stopRemote = fn;
      revision = -1;
      $("inputInfo").textContent = "";
      $("correction").value = "";
      $("micLocal").hidden = !customer;
      if (customer) devices().catch(() => {});
    },
    update(rev, data) {
      if (rev !== revision) {
        revision = rev;
        history = [];
        frame = null;
        draw(null);
        $("rtaLabel").textContent = "Waiting for a spectrum";
      }
      if (local) return;
      clearTimeout(age);
      draw(data);
      if (!data) $("rtaLabel").textContent = "Waiting for customer";
      else age = setTimeout(() => stop("Reading expired"), 7000);
    },
    outgoing() {
      return local && frame && (frame.source==="test"||!document.hidden) ? { measurement: frame } : {};
    },
    close() {
      stop();
      local = false;
      stopRemote = null;
    },
  };
})();
