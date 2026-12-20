const guestKey = document.querySelector("nav #kit") ? "ncsw.showroom.kit" : "ncsw.kit.v1",
  transferKey = "ncsw.kit.transfer";
function read(store, key) {
  try {
    const v = JSON.parse(store.getItem(key));
    if (v && Array.isArray(v.turns) && Date.now() < v.expires) return v;
    store.removeItem(key);
  } catch {}
}
const blank = () => ({ brief: "", turns: [], e90: false });
const inGarage = /^\/portal(\.html)?\/?$/.test(location.pathname);
let guest = blank();
if (!inGarage)
  try {
    guest = read(sessionStorage, guestKey) || guest;
  } catch {}
const vehicle = "2010 BMW 328i · E90";
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
const icon =
  '<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M4 14v4m6-9v14m6-20v26m6-19v12m6-8v4"/></svg>';
let stash = null;
export async function openKit(access = null) {
  if (inGarage && !access) return;
  document.querySelector("ncsw-kit")?.remove();
  const host = node("ncsw-kit"),
    shadow = host.attachShadow({ mode: "open" });
  document.body.append(host);
  shadow.innerHTML = `<link rel="stylesheet" href="/kit.css"><dialog aria-label="Kit, system advisor">
 <header><span class="badge">${icon}</span><div><strong>Kit</strong><small>NCSW · AI SYSTEM ADVISOR</small></div><button id="close" aria-label="Close advisor">×</button></header>
 <div class="grid">
 <aside><div class="eyebrow">YOUR DESIGN</div><h2 id="car"></h2><button id="pick">Explore a BMW E90</button>
 <div id="spec"><div class="hold">Design study · Fit unverified<br>The E90 record has no door woofer location. Brett needs to check midbass, IB locations and electronics.</div><div id="compare" aria-live="polite"></div>
 <button data-q="Explain the PRV and Eminence post mount. How visible would it be?">P01 pillar mounts <span>↗</span></button>
 <button data-q="How would one versus two infinite baffle front subs change this design?">Front bass <span>↗</span></button>
 <button data-q="I need my trunk for luggage. What would the rear IB installation change?">Rear bass & cargo <span>↗</span></button>
 <p>P01 is a visible PRV + Eminence prototype. Other combinations need separate fit checks.</p></div>
 <div id="briefbox"><label for="brief">My listening brief</label><textarea id="brief" maxlength="600" rows="5"></textarea><small>Your words, up to 600 characters. Edit before sharing.</small></div>
 <div id="actions"></div><button id="review">Request review →</button><button id="reset">Start over</button></aside>
 <section><button id="toggle" aria-expanded="false">Design & brief</button><div id="history" role="log" aria-label="Conversation"></div>
 <div id="prompts"></div><div id="msg" role="status"></div>
 <form><textarea rows="2" id="ask" maxlength="700" required aria-label="Message Kit" placeholder="What would you like to hear?"></textarea><button id="send" aria-label="Send message">↑</button></form>
 <small class="notice">AI can make mistakes. Messages and brief go to Vercel AI Gateway and OpenAI. Leave out contact, payment and access details.</small>
 </section></div></dialog>`;
  const $ = (q) => shadow.querySelector(q),
    d = $("dialog"),
    say = (s) => ($("#msg").textContent = s);
  let data = access
      ? stash?.car === access.car
        ? stash.data
        : blank()
      : guest,
    revision = null,
    loading = false;
  if (access) data.e90 = true;
  const persist = () => {
    if (!host.isConnected) return;
    if (access) {
      stash = { car: access.car, data };
      return;
    }
    guest = data;
    try {
      sessionStorage.setItem(
        guestKey,
        JSON.stringify({ ...data, expires: Date.now() + 86400000 }),
      );
    } catch {}
  };
  const mobile = (on) => {
    d.classList.toggle("design", on);
    $("#toggle").textContent = on ? "← Back to chat" : "Design & brief";
    if (!on) compare();
    $("#toggle").setAttribute("aria-expanded", String(on));
  };
  $("#toggle").onclick = () => mobile(!d.classList.contains("design"));
  const close = () => {
    d.close();
    host.remove();
  };
  $("#close").onclick = close;
  d.oncancel = close;
  const history = $("#history"),
    ask = $("#ask");
  let map,
    fetching = false,
    preview = null,
    previous = null;
  const find = (id) => map?.designs.find((d) => d.id === id);
  function compare() {
    const panel = $("#compare");
    if (!data.e90) {
      $("#toggle").textContent = "Design & brief";
      preview = previous = null;
      panel.replaceChildren();
      return;
    }
    if (!map) {
      if (fetching) return;
      fetching = true;
      panel.textContent = "Opening System Explorer…";
      fetch("/api/advisor?view=explorer", { referrerPolicy: "no-referrer" })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const result = await r.json();
          if (!host.isConnected) return;
          map = result;
          compare();
        })
        .catch(() => {
          const retry = node("button", "Comparison unavailable · Retry");
          retry.onclick = compare;
          panel.replaceChildren(retry);
        })
        .finally(() => (fetching = false));
      return;
    }
    const ref = find(map.id),
      chosen = find(data.version) || ref,
      shown = find(preview) || chosen;
    const pending = shown.id !== chosen.id;
    const money = (n) =>
      n == null
        ? "Pending"
        : (n / 100).toLocaleString("en-US", {
            style: "currency",
            currency: "USD",
          });
    panel.replaceChildren();
    const status = node(
      "small",
      pending
        ? "PREVIEW · YOUR DESIGN IS V" + chosen.id
        : "SYSTEM EXPLORER · " + map.designs.length + " VERSIONS",
    );
    const table = node("table");
    const row = (title, a, b, tag = "td") => {
      const tr = node("tr");
      if (a !== b) tr.className = "changed";
      tr.append(node("th", title), node(tag, a || "—"), node(tag, b || "—"));
      table.append(tr);
    };
    row(
      "Wideband IB",
      (pending ? "Preview" : "Yours") + " · V" + shown.id,
      (map.temporary ? "Temporary" : "NCSW base") + " · V" + ref.id,
      "th",
    );
    row("Parts", money(shown.price), money(ref.price));
    const diff =
      shown.price == null || ref.price == null ? null : shown.price - ref.price;
    const delta = node(
      "p",
      (diff === null
        ? "Parts subtotal pending"
        : diff === 0
          ? "Same parts cost"
          : money(Math.abs(diff)) +
            (diff > 0 ? " more" : " less") +
            " in parts") + " · Excludes labor and fabrication. No quote.",
    );
    const roles = {
      wideband: "Wideband",
      tweeter: "Tweeter",
      mount: "Mount",
      front_sub: "Front IB",
      subwoofer: "Rear IB",
      midbass: "Midbass",
      multichannel_amp: "Channel amps",
      mono_amp: "Mono amp",
      dsp: "DSP",
    };
    for (const k of new Set([
      ...Object.keys(roles),
      ...Object.keys(shown.parts),
      ...Object.keys(ref.parts),
    ])) {
      if (shown.parts[k] || ref.parts[k])
        row(roles[k] || k.replaceAll("_", " "), shown.parts[k], ref.parts[k]);
    }
    const tools = node("div", null, "tools");
    const btn = (text, fn) => {
      const b = node("button", text);
      b.disabled = loading;
      b.onclick = () => {
        if (loading) return;
        fn();
        persist();
        compare();
        say(
          access
            ? "Draft updated · Save to Garage to keep it."
            : "Draft updated in this tab.",
        );
      };
      tools.append(b);
    };
    if (pending) {
      btn("Keep V" + shown.id, () => {
        previous = chosen.id;
        data.version = shown.id;
        preview = null;
      });
      btn("Discard", () => (preview = null));
    } else {
      if (previous)
        btn("Undo", () => {
          data.version = previous;
          previous = null;
        });
      if (chosen.id !== ref.id)
        btn("Use reference", () => {
          previous = chosen.id;
          data.version = ref.id;
        });
    }
    const select = node("select");
    select.setAttribute("aria-label", "Preview catalog version");
    select.disabled = loading;
    select.append(new Option("Browse all versions…", ""));
    for (const d of map.designs)
      select.append(
        new Option(
          "V" +
            d.id +
            " · " +
            d.parts.wideband +
            " · " +
            d.parts.front_sub +
            " · " +
            d.parts.subwoofer +
            " · " +
            money(d.price),
          d.id,
        ),
      );
    select.onchange = () => {
      preview = Number(select.value) || null;
      compare();
    };
    panel.append(status, tools, table, delta, select);
    if (data.version && !find(data.version))
      panel.prepend(
        node("p", "Saved version unavailable. Showing the reference."),
      );
    if (!d.classList.contains("design"))
      $("#toggle").textContent =
        (pending ? "Preview" : "Design") +
        " V" +
        shown.id +
        " · Compare & brief";
  }
  function show() {
    compare();
    $("#car").textContent = data.e90 ? vehicle : "Your vehicle";
    $("#pick").hidden = data.e90;
    $("#spec").hidden = !data.e90;
    $("#briefbox").hidden = !data.turns.length;
    $("#brief").value = data.brief;
    history.replaceChildren();
    history.append(
      node(
        "div",
        data.e90
          ? "I’m Kit, North Coast Soundworks’ AI advisor. Let’s talk about your E90. What would you change about the way music sounds on your usual drive?"
          : "I’m Kit, North Coast Soundworks’ AI advisor. What do you drive, and what’s one thing you wish your stereo did better?",
        "kit",
      ),
    );
    for (const t of data.turns)
      history.append(
        node("div", t.question, "owner"),
        node("div", t.answer, "kit"),
      );
    const prompts = $("#prompts");
    prompts.replaceChildren();
    const picks = data.turns.length
      ? data.e90
        ? ["Try two PRV front subs", "Preview Morel", "What changed?"]
        : []
      : data.e90
        ? [
            "Harsh on the highway",
            "Keep my trunk usable",
            "Show me Wideband IB",
          ]
        : ["I drive a BMW E90", "I want a factory look"];
    for (const q of picks) {
      const b = node("button", q);
      b.onclick = () => {
        ask.value = q;
        ask.focus();
      };
      prompts.append(b);
    }
    history.scrollTop = history.scrollHeight;
  }
  function state(value) {
    loading = value;
    for (const el of shadow.querySelectorAll(
      "select,button:not(#close):not(#toggle),textarea",
    ))
      el.disabled = value;
  }
  function action(label, fn) {
    const b = node("button", label);
    b.onclick = async () => {
      if (loading) return;
      state(true);
      say("");
      try {
        await fn(b);
      } catch (e) {
        say(e.message || "Try again.");
      } finally {
        state(false);
      }
    };
    $("#actions").append(b);
    return b;
  }
  $("#pick").onclick = () => {
    data.e90 = true;
    persist();
    show();
    mobile(false);
    ask.focus();
  };
  $("#brief").oninput = () => {
    data.brief = $("#brief").value;
    persist();
  };
  for (const el of shadow.querySelectorAll("[data-q]"))
    el.onclick = () => {
      ask.value = el.dataset.q;
      mobile(false);
      ask.focus();
    };
  $("#reset").onclick = () => {
    if (
      data.turns.length &&
      !confirm(
        "Start a new chat on this device? Saved Garage conversations are unchanged.",
      )
    )
      return;
    preview = previous = null;
    data = blank();
    data.e90 = !!access;
    ask.value = "";
    say("");
    persist();
    show();
    mobile(false);
    if (!access)
      try {
        localStorage.removeItem(transferKey);
      } catch {}
  };
  $("#review").onclick = () => {
    try {
      sessionStorage.setItem(
        "kit-review",
        JSON.stringify({
          at: Date.now(),
          vehicle: data.e90 ? vehicle : "",
          message:
            (data.e90 && map
              ? "Wideband IB study V" +
                (find(data.version)?.id || map.id) +
                " · fit review needed.\n"
              : "") + (data.brief || data.turns.at(-1)?.question || ""),
        }),
      );
      location.assign("/enquire#kit");
    } catch {
      say("Open the enquiry page and copy your brief there.");
    }
  };
  ask.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      $("#send").click();
    }
  };
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const question = ask.value.trim();
    if (!question || loading) return;
    if (/\bE90\b/i.test(question) || /2010.*328i/i.test(question))
      data.e90 = true;
    if (
      data.e90 &&
      !access &&
      /\b(different car|another vehicle|not an? (BMW )?E90)\b/i.test(question)
    )
      data.e90 = false;
    if (!data.e90) {
      delete data.version;
      preview = previous = null;
    }
    state(true);
    say("Kit is thinking…");
    try {
      const res = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        referrerPolicy: "no-referrer",
        cache: "no-store",
        body: JSON.stringify({
          question,
          version: data.e90 ? preview || data.version : undefined,
          e90: data.e90,
          turns: data.turns.slice(-6),
          brief: data.brief,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.answer)
        throw Error(result.error || "Try again later.");
      if (!host.isConnected) return;
      if (data.e90) {
        if (result.preview) preview = result.preview;
        if (!data.version && map) data.version = map.id;
        if (result.preview || preview) $("aside").scrollTop = 0;
      }
      data.turns = [
        ...data.turns.slice(-23),
        { question, answer: result.answer },
      ];
      const full =
        result.brief === data.brief && !data.brief.includes(question);
      data.brief = result.brief;
      ask.value = "";
      persist();
      show();
      say(
        full
          ? "Brief is full. Edit the brief to add new details."
          : access
            ? "Save to Garage to keep these changes."
            : "Brief updated · saved in this tab",
      );
    } catch (e) {
      say(e.message || "Please try again.");
    } finally {
      state(false);
      ask.focus();
    }
  };
  show();
  d.showModal();
  if (!access) {
    action("Continue in Garage", () => {
      if (!data.e90 || !data.turns.length) {
        say("Start an E90 conversation first.");
        return;
      }
      localStorage.setItem(
        transferKey,
        JSON.stringify({ ...data, expires: Date.now() + 15 * 60000 }),
      );
      say(
        "Open your private Garage link in this browser within 15 minutes. Choose Kit on the E90, then Import. No link yet? Request review for access.",
      );
    });
    return;
  }
  let transfer;
  try {
    transfer = read(localStorage, transferKey);
  } catch {}
  state(true);
  say("Opening your Garage conversation…");
  try {
    const saved = await access.call({ task: "load" });
    if (!host.isConnected) return;
    revision = saved.revision;
    if (saved.conversation && stash?.car !== access.car)
      data = { ...saved.conversation, e90: true };
    show();
    say(
      saved.conversation
        ? "Saved Garage thread available."
        : "Start a chat or bring one over from the site.",
    );
    if (transfer?.turns.length)
      action("Import website chat", (b) => {
        if (
          data.turns.length &&
          !confirm("Replace this open draft with your website conversation?")
        )
          return;
        preview = previous = null;
        data = { ...transfer, e90: true };
        persist();
        show();
        b.remove();
        localStorage.removeItem(transferKey);
        say("Imported. Choose Save to Garage to keep it.");
        mobile(false);
      });
    action("Save to Garage", async () => {
      if (!data.turns.length) throw Error("Ask a question first.");
      if (
        revision &&
        !confirm(
          "Replace this E90’s saved conversation with the current brief and last 24 exchanges?",
        )
      )
        return;
      const result = await access.call({
        task: "save",
        revision,
        conversation: data,
      });
      revision = result.revision;
      persist();
      say("Saved privately to this E90.");
    });
    action("Delete saved chat", async () => {
      if (
        !revision ||
        !confirm(
          "Delete this E90’s saved advisor conversation and clear the open draft?",
        )
      )
        return;
      await access.call({ task: "clear", revision });
      revision = null;
      preview = previous = null;
      data = { ...blank(), e90: true };
      persist();
      show();
      say("Conversation cleared.");
    });
    action("Explore vehicle catalog", () => {
      close();
      access.explore();
    });
  } catch {
    say("Could not load the saved chat. Reopen your Garage.");
  } finally {
    state(false);
  }
}
if (inGarage)
  window.addEventListener("kit:lock", () => {
    stash = null;
    document.querySelector("ncsw-kit")?.remove();
  });
else if (!document.querySelector("nav #kit")) {
  const host = node("div"),
    root = host.attachShadow({ mode: "open" });
  root.innerHTML =
    '<link rel="stylesheet" href="/kit.css"><button class="launch">' +
    icon +
    " Ask Kit</button>";
  document.body.append(host);
  const start = () => openKit();
  root.querySelector("button").onclick = start;
  window.addEventListener("ncsw:kit", start);
  window.addEventListener("hashchange", () => {
    if (location.hash === "#kit-e90") {
      guest.e90 = true;
      start();
    }
  });
  if (location.hash === "#kit-e90") {
    guest.e90 = true;
    start();
  }
}
