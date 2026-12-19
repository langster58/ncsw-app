"use strict";
const $ = (s) => document.querySelector(s);
const isQuote = location.hash.startsWith("#q");
const invite = location.hash.slice(isQuote ? 2 : 1);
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
  (isQuote ? "&quote=1" : "") +
  "&action=" +
  action;
let timer,
  generation = 0;
const message = (s) => ($("#message").textContent = s);
function lock(s = "") {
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
  add("p", "Parts   " + usd(q.parts) + "\nInstallation   " + usd(q.install));
  add("h2", "Total   " + total);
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
    "Approving confirms this work at the total shown. No payment is taken. Reply to your quote email to request changes.",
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
