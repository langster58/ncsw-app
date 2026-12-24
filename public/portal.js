"use strict";
const $ = (s) => document.querySelector(s);
const isQuote = location.hash.startsWith("#q");
const isGarage = location.hash.startsWith("#g");
const invite = location.hash.slice(isQuote || isGarage ? 2 : 1);
if (isGarage) {
  $("#login h1").textContent = "Your Garage";
  $("#intro").textContent =
    "Use the password shared by your installer to design systems, compare your saved choices and see service history.";
  $("#enter").textContent = "Open my Garage →";
  $("article small").textContent = "Customer Garage";
  document.title = "My Garage · North Coast Soundworks";
}
if (isQuote) {
  $("#login h1").textContent = "Your quote";
  $("#intro").textContent =
    "Enter the password shared separately by your installer to review your quote.";
  $("label[for=password]").textContent = "Quote password";
  $("#enter").textContent = "Review quote →";
  $("article small").textContent = "Private quote";
  document.title = "My quote · North Coast Soundworks";
}
const endpoint = (action) =>
  "/api/portal?invite=" +
  invite +
  (isGarage ? "&garage=1" : isQuote ? "&quote=1" : "") +
  "&action=" +
  action;
let timer,
  generation = 0;
const message = (s) => ($("#message").textContent = s);
function lock(s = "") {
  window.dispatchEvent(new Event("kit:lock"));
  document.querySelector("ncsw-kit")?.remove();
  generation++;
  clearTimeout(timer);
  $("#content").replaceChildren();
  $("#title").textContent = "";
  $("article").hidden = $("#exit").hidden = true;
  $("#gate").hidden = false;
  $("#password").value = "";
  $("#password").type = "password";
  $("#show").textContent = "Show";
  message(s);
}
function renderShipping(container, q, add) {
  const s = q.booking.shipping;
  if (!s) return;
  if (s.tracking) {
    const t = s.tracking;
    add("h2", t.carrier + " tracking");
    add("p", t.number);
    const link = add("a", "Track package ↗");
    link.href = t.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "nickelPay";
    add(
      "p",
      "Label created. The carrier may show no movement until the first scan.",
    );
    return;
  }
  if (s.addressSaved) {
    add("p", "Shipping address received. Contact the workshop for changes.");
    return;
  }
  add("h2", "Where should we send your order?");
  add("p", "Enter a US delivery address. Check it carefully before saving.");
  const form = document.createElement("form");
  form.className = "delivery";
  container.append(form);
  for (const [name, title, auto] of [
    ["name", "Recipient", "name"],
    ["street1", "Street address", "address-line1"],
    ["street2", "Apartment or suite (optional)", "address-line2"],
    ["city", "City", "address-level2"],
    ["state", "State (two letters)", "address-level1"],
    ["zip", "ZIP code", "postal-code"],
  ]) {
    const label = document.createElement("label");
    label.textContent = title;
    const input = document.createElement("input");
    input.name = name;
    input.required = name !== "street2";
    input.autocomplete = "shipping " + auto;
    input.maxLength = name === "state" ? 2 : 80;
    if (name === "name") input.value = s.recipient || "";
    if (name === "zip") input.pattern = "[0-9]{5}(-[0-9]{4})?";
    label.append(input);
    form.append(label);
  }
  const btn = document.createElement("button"),
    feedback = document.createElement("p");
  btn.textContent = "Confirm shipping address";
  feedback.setAttribute("role", "status");
  form.append(btn, feedback);
  form.onsubmit = async (e) => {
    e.preventDefault();
    btn.disabled = true;
    try {
      const r = await request("destination", {
        version: q.version,
        address: Object.fromEntries(new FormData(form)),
      });
      if (r.ok || r.status === 401 || r.status === 409) return refresh();
      feedback.textContent =
        "Check your address, state abbreviation and ZIP code. Contact the workshop if you need help.";
    } catch {
      feedback.textContent = "Unable to confirm. Refresh before retrying.";
    } finally {
      btn.disabled = false;
    }
  };
}

function renderQuote(container, q) {
  const usd = (c) =>
    (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const total = usd(q.parts + q.install);
  function add(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    container.append(node);
    return node;
  }
  add("h2", q.vehicle + " · Revision " + q.revision);
  add("p", q.scope);
  const f = q.accepted && q.booking?.completed && q.booking.final;
  if (f) {
    add("h2", "Work completed");
    if (f.review) {
      add(
        "p",
        "Please contact the workshop before making a payment. We’re checking your balance.",
      );
      return;
    }
    const ship = f.method === "ship";
    add(
      "p",
      "Parts   " +
        usd(f.parts) +
        "\nInstallation   " +
        usd(f.install) +
        (ship ? "\nShipping   " + usd(f.shipping) : ""),
    );
    add(
      "p",
      "Final total   " +
        usd(f.parts + f.install + f.shipping) +
        "\nParts deposit received   −" +
        usd(f.credit) +
        (f.received ? "\nFinal payment received   −" + usd(f.received) : ""),
    );
    add(
      "h2",
      f.balance
        ? "Balance due   " + usd(f.balance)
        : "Paid in full · " + usd(0) + " due",
    );
    if (ship) renderShipping(container, q, add);
    if (!ship)
      add(
        "p",
        (f.balance
          ? "Please pay at the shop when you pick up your order. "
          : "") + "We’ll message you to arrange pickup.",
      );
    else if (!f.balance) {
      if (!q.booking.shipping?.tracking)
        add(
          "p",
          "Payment confirmed. Your tracking number will appear here when the label is ready.",
        );
    } else {
      add("p", "We’ll ship after payment clears.");
      if (f.url) {
        const link = add("a", "Pay " + usd(f.balance) + " ↗");
        link.href = f.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.className = "nickelPay";
        add(
          "p",
          "Already paid? Please don’t pay again. We’ll update your balance after settlement is verified.",
        );
      } else add("p", "Your invoice link will appear here once it’s ready.");
    }
    return;
  }
  add("p", "Parts   " + usd(q.parts) + "\nInstallation   " + usd(q.install));
  add("h2", "Total   " + total);
  if (q.deposit != null) {
    add(
      "p",
      q.deposit
        ? "Parts deposit " +
            usd(q.deposit) +
            " · Remaining installation balance " +
            usd(q.install)
        : "No parts deposit required.",
    );
  }
  if (q.accepted && q.booking) {
    const b = q.booking;
    add("p", "Approved " + new Date(q.accepted).toLocaleString());
    if (b.completed) {
      add("h2", "Work completed");
      add("p", "The workshop will message you about pickup.");
      return;
    }
    if (!b.paid) {
      add(
        "h2",
        b.review
          ? "Payment under review"
          : b.pending
            ? "Payment processing"
            : "Parts deposit",
      );
      if (b.url) {
        const link = add("a", "Pay " + usd(q.deposit) + " with Nickel ↗");
        link.href = b.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.className = "nickelPay";
        add(
          "p",
          "Review any processing fees on Nickel before paying. Return here for confirmation. Bank transfers may take several days.",
        );
      } else
        add(
          "p",
          b.review
            ? "Contact the workshop before making another payment."
            : b.pending
              ? "We’ll update this page when Nickel confirms payment. Please don’t pay again."
              : "Your payment link will appear here when the workshop prepares it. Refresh to check.",
        );
    } else if (q.deposit)
      add("p", "Parts deposit received · " + usd(q.deposit));
    add("h2", "Installation drop-off");
    if (!b.day || !b.arrival)
      add(
        "p",
        "The workshop will set your drop-off appointment" +
          (b.paid ? "." : " after payment is confirmed."),
      );
    else {
      add(
        "p",
        new Date(b.day + "T12:00:00Z").toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        }) +
          " · " +
          b.arrival +
          " Cleveland time",
      );
      const feedback = add(
        "p",
        b.reply === "confirm"
          ? "Drop-off confirmed."
          : b.reply === "change"
            ? "Change requested. The workshop will follow up."
            : "",
      );
      feedback.setAttribute("role", "status");
      const actions = [];
      if (
        b.paid &&
        b.day >
          new Intl.DateTimeFormat("sv-SE", {
            timeZone: "America/New_York",
          }).format(new Date())
      ) {
        for (const [answer, label] of [
          ["confirm", "Confirm drop-off"],
          ["change", "Request a change"],
        ]) {
          if (answer === b.reply) continue;
          const btn = add("button", label);
          actions.push(btn);
          btn.onclick = async () => {
            actions.forEach((x) => (x.disabled = true));
            try {
              const r = await request("appointment", {
                version: q.version,
                day: b.day,
                arrival: b.arrival,
                answer,
              });
              if (r.ok || r.status === 401) return refresh();
              feedback.textContent =
                "Appointment unavailable. Refresh to check the latest time.";
            } catch {
              feedback.textContent =
                "Unable to confirm. Refresh to check your appointment.";
            }
          };
        }
      }
    }
    add(
      "p",
      "Pickup is arranged separately. We’ll message you when your vehicle is ready.",
    );
    return;
  }
  if (q.accepted) {
    add(
      "p",
      "Approved " +
        new Date(q.accepted).toLocaleString() +
        ". Your order has been recorded. Contact the workshop about scheduling.",
    );
    return;
  }
  add(
    "p",
    "Approving confirms this work at the total shown. Approval does not charge you. Reply to your quote email to request changes.",
  );
  const button = add("button", "Approve " + total + " & place order");
  const feedback = add("p", "");
  feedback.setAttribute("role", "status");
  button.onclick = async () => {
    if (
      !confirm(
        "Approve quote #" +
          q.order +
          ", revision " +
          q.revision +
          ", for " +
          total +
          " and place your order?",
      )
    )
      return;
    const current = ++generation;
    clearTimeout(timer);
    button.disabled = true;
    feedback.textContent = "Recording approval…";
    try {
      const response = await request("approve", { version: q.version });
      if (current !== generation) return;
      if (response.status === 401)
        return lock("Sign in again to check the order.");
      if (response.status === 403 || response.status === 409)
        return lock(
          "This quote changed or was withdrawn. Ask for the latest link.",
        );
      if (!response.ok) throw Error();
      await refresh();
    } catch {
      if (current === generation) {
        feedback.textContent =
          "Approval unconfirmed. Refresh to check your order before trying again.";
        timer = setTimeout(() => refresh(), 30000);
      }
    }
  };
}
function render(doc) {
  const text = document.createElement("div"),
    media = document.createElement("div");
  for (const item of doc.sections) {
    const section = document.createElement("section"),
      label = document.createElement("h2");
    label.textContent = item.label;
    section.append(label);
    if (["photo", "video"].includes(item.key)) {
      const el = document.createElement(item.key === "photo" ? "img" : "video");
      el.src = endpoint(item.key);
      if (item.key === "video") {
        el.controls = true;
        el.preload = "metadata";
        el.playsInline = true;
      } else el.alt = item.label;
      el.onerror = () =>
        el.replaceWith("Media unavailable. Refresh to check access.");
      section.append(el);
      media.append(section);
    } else {
      const el = document.createElement("p");
      el.textContent = item.value;
      section.append(el);
      text.append(section);
    }
  }
  if (doc.vehicles) renderGarage(text, doc.vehicles);
  if (doc.quote) renderQuote(text, doc.quote);
  $("#content").replaceChildren(
    ...[text, media].filter((el) => el.children.length),
  );
  $("#title").textContent = doc.title;
  $("#gate").hidden = true;
  $("article").hidden = $("#exit").hidden = false;
}
async function request(action, body) {
  return fetch(endpoint(action), {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
}
let last = "";
async function refresh(auto = false) {
  const current = ++generation;
  clearTimeout(timer);
  try {
    const response = await request("record");
    if (current !== generation) return;
    if (!response.ok)
      return lock(
        response.status === 401
          ? auto
            ? ""
            : "Sign in again to open your record."
          : response.status === 403
            ? "This installation is unavailable. Contact your installer."
            : "Could not load your record. Please try again.",
      );
    const doc = await response.json();
    if (current !== generation) return;
    const signature = JSON.stringify(doc);
    if (!auto || $("article").hidden || last !== signature) render(doc);
    last = signature;
    timer = setTimeout(() => refresh(true), 60000);
  } catch {
    if (current === generation)
      lock("Connection interrupted. Please sign in again.");
  }
}
$("#login").onsubmit = async (e) => {
  e.preventDefault();
  $("#enter").disabled = true;
  message("Checking access…");
  generation++;
  try {
    const response = await request("login", {
      password: $("#password").value.trim(),
    });
    $("#password").value = "";
    if (response.ok) await refresh();
    else
      message(
        response.status === 429
          ? "Too many attempts. Wait a minute and retry."
          : response.status === 401
            ? "Check your link and password, or ask your installer for new access."
            : "Unable to sign in right now. Try again shortly.",
      );
  } catch {
    message("Check your connection and try again.");
  } finally {
    $("#enter").disabled = false;
  }
};
$("#show").onclick = () => {
  const hide = $("#password").type === "text";
  $("#password").type = hide ? "password" : "text";
  $("#show").textContent = hide ? "Show" : "Hide";
};
$("#exit").onclick = async () => {
  lock();
  try {
    const r = await request("logout", {});
    message(
      r.ok || r.status === 401
        ? "Signed out."
        : "Unable to confirm sign-out. Clear site data on shared devices.",
    );
  } catch {
    message("Unable to confirm sign-out. Clear site data on shared devices.");
  }
};
$("#print").onclick = () => window.print();
$("#refresh").onclick = () => refresh();
addEventListener("hashchange", () => location.reload());
addEventListener("pagehide", () => lock());
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
if (/^[0-9a-f]{32}$/.test(invite)) {
  $("#credentials").hidden = false;
  refresh(true);
} else
  $("#intro").textContent =
    "Open the private installation link provided by North Coast Soundworks. Contact your installer if you need a replacement.";

function renderGarage(root, cars) {
  root.className = "garage";
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }
  function tuning(parent, car, order) {
    const button=add(parent,"button",order ? "Tune this installation →" : "Remote tuning →");
    button.onclick=async()=>{
      button.disabled=true;
      try {
        const r=await request("tuning",{car,order});
        if (r.status===401) return lock("Sign in again to start tuning.");
        if(!r.ok)throw Error();
        const handoff=await r.json();
        if(!parent.isConnected)return;
        sessionStorage.setItem("ncsw-tuning-handoff",JSON.stringify(handoff));
        location.assign("/tuning#garage");
      } catch {
        button.textContent="Could not open tuning. Retry";
        button.disabled=false;
      }
    };
  }
  const designRequest = async (payload) => {
    const response = await request("design", payload);
    if (response.status === 401) {
      lock("Sign in again to open your Garage.");
      throw Error("Session expired.");
    }
    const result = await response.json();
    if (!response.ok && !result.error)
      throw Error("Garage unavailable. Reopen your designs to retry.");
    return result;
  };
  add(root, "button", "+ Add a vehicle").onclick = async () => {
    const { addVehicle } = await import("/garage-explorer.mjs");
    if (root.isConnected) addVehicle(root, designRequest, refresh);
  };
  if (!cars.length)
    add(root, "p", "Add a vehicle to design your first system.");
  for (const car of cars) {
    const panel = add(root, "section");
    add(panel, "h2", car.nickname || car.name);
    if (car.nickname) add(panel, "p", car.name);
    const facts = [
      car.vin && "VIN ending " + car.vin,
      car.mileage != null
        ? Number(car.mileage).toLocaleString("en-US") + " mi"
        : "",
      car.audio,
    ].filter(Boolean);
    if (facts.length) add(panel, "p", facts.join(" · "));
    tuning(panel,car.id);
    const systems=add(panel, "button", "Design & compare systems →");
    systems.onclick = async () => {
      const { openExplorer } = await import("/garage-explorer.mjs");
      if (panel.isConnected) openExplorer(panel, car.id, designRequest);
    };
    if (car.pillarCapture) {
      add(panel,"button","Talk to Kit · E90 system advisor").onclick=async()=>{
        const {openKit}=await import("/kit.mjs")
        if(panel.isConnected)openKit({car:car.id,call:async payload=>{
          const result=await request("advisor",{...payload,car:car.id})
          if(result.status===401)lock("Sign in to reopen your conversation.")
          if(!result.ok)throw Error((await result.json()).error||"Reopen your Garage to try again.")
          return result.json()
        },explore:()=>systems.click()})
      }
      const area=add(panel,"div","Opening your BMW…");
      const box = add(panel, "details");
      panel.append(systems);
      import("/garage-commissions.mjs").then(({openCommission})=>{
        if(area.isConnected)return openCommission(area,car.id,request,{
          photos:()=>{box.open=true;box.scrollIntoView({block:"start"})},
          systems:()=>systems.click()
        })
      }).catch(()=>{area.textContent="Refresh to reload your BMW."});
      add(box, "summary", "A-pillar photos & your installation preview");
      const mount = add(box, "div");
      let opened = false;
      box.ontoggle = async () => {
        if (box.open && !opened) {
          opened = true;
          try {
            const { openCapture } = await import("/garage-capture.mjs");
            if (mount.isConnected) await openCapture(mount, car.id, request);
          } catch {
            opened = false;
            mount.textContent = "Reopen to retry.";
          }
        }
      };
    }
    if (!car.history.length) add(panel, "p", "No orders yet.");
    for (const o of car.history) {
      const line = add(panel, "details");
      line.open = car.history.length === 1;
      add(
        line,
        "summary",
        [
          "Order #" + o.id,
          (o.status || "").replaceAll("_", " "),
          o.completed?.slice(0, 10) || o.install?.slice(0, 10),
        ]
          .filter(Boolean)
          .join(" · "),
      );
      tuning(line,car.id,o.id);
      if (o.scope) add(line, "p", o.scope);
      else if (o.service || o.system || o.set)
        add(line, "p", o.service || o.set || "System version " + o.system);
      if (o.warranty)
        add(line, "p", "Warranty start · " + o.warranty.slice(0, 10));
      if (o.assessment?.length) {
        const assessment = add(line, "details");
        add(assessment, "summary", "Vehicle assessment · Intake & delivery");
        add(assessment, "p", "Your workshop checks and diagnostic findings. A coverage gap means a module could not be compared.");
        for (const item of o.assessment) {
          add(assessment, "strong", item.label);
          add(assessment, "p", item.value);
        }
      }
      for (const doc of o.installations) {
        add(line, "h3", doc.title);
        for (const s of doc.sections) {
          add(line, "strong", s.label);
          if (s.key !== "photo" && s.key !== "video") {
            add(line, "p", s.value);
            continue;
          }
          const el = add(line, s.key === "photo" ? "img" : "video");
          if (s.key === "photo") {
            el.alt = s.label;
            el.loading = "lazy";
          } else {
            el.controls = true;
            el.preload = "none";
          }
          el.src = endpoint(s.key) + "&build=" + encodeURIComponent(doc.id);
        }
      }
    }
  }
}
