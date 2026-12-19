"use strict";
const $ = (s) => document.querySelector(s);
const invite = location.hash.slice(1);
const endpoint = (action) =>
  "/api/portal?invite=" + invite + "&action=" + action;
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
