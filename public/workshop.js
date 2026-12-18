const $ = (s) => document.querySelector(s);
const post = new URLSearchParams(location.search).get("post");
const key = "workshop:" + post;
const uuid = /^[0-9a-f-]{36}$/;
const flow = {
  visit: "2fd466a1-92c7-5959-9c40-9b7618159d90",
  enquiry: "553ac7fc-6f6e-54ce-854d-6d9d604e5492",
};
let visit;
async function capture(action, fields = {}) {
  const r = await fetch("/directus/flows/trigger/" + flow[action], {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, post, visit }),
  });
  if (!r.ok || r.status === 204) throw Error("Unavailable");
  const json = await r.json();
  if (json.ok !== true || !uuid.test(json.example)) throw Error("Unavailable");
  return json.example;
}
function sent() {
  $("form").hidden = true;
  $("#result").textContent =
    "Thank you. North Coast Soundworks has received your enquiry.";
}
async function load() {
  if (!uuid.test(post)) throw Error();
  visit = sessionStorage.getItem(key) || crypto.randomUUID();
  sessionStorage.setItem(key, visit);
  const id = await capture("visit");
  const res = await fetch(
    "/directus/items/installation_examples/" +
      id +
      "?fields=title,summary,hero_image,enhanced,video,install_type.title",
  );
  const { data } = await res.json();
  $("h1").textContent = data.title;
  document.title = data.title + " · North Coast Soundworks";
  $("#service").textContent = data.install_type?.title || "Inside the workshop";
  $("#description").textContent = data.summary;
  if (data.hero_image) {
    $("#photo").src = "/directus/assets/" + data.hero_image;
    $("#photo").alt = data.title;
  } else $("#photo").hidden = true;
  $("figcaption").textContent = data.enhanced ? "Enhanced photograph" : "";
  if (data.video) $("video").src = "/directus/assets/" + data.video;
  else $("details").hidden = true;
  if (sessionStorage.getItem(key + ":sent")) sent();
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.target));
    if (
      !/^[^ @]+@[^ @]+\.[^ @]+$/.test(fields.contact.trim()) &&
      !/^\+?[\d .()-]{7,24}$/.test(fields.contact.trim())
    ) {
      $("#result").textContent =
        "Please enter an email address or phone number.";
      return;
    }
    $("button").disabled = true;
    try {
      await capture("enquiry", fields);
      sessionStorage.setItem(key + ":sent", "1");
      sent();
    } catch {
      $("#result").textContent =
        "We could not confirm your enquiry. Check your details and try again.";
    } finally {
      $("button").disabled = false;
    }
  };
  $("#loading").hidden = true;
  $("article").hidden = false;
}
load().catch(() => {
  $("#loading").textContent =
    "This workshop link is unavailable. Visit North Coast Soundworks to explore our systems.";
});
