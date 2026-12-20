import { picker } from "./car-picker.mjs";
const $ = (s) => document.querySelector(s);
const page = $("#page");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const read = async (a) => {
  const res = await fetch(
    "/api/builder?" + new URLSearchParams({ view: "showroom", ...a }),
  );
  if (!res.ok) throw Error();
  return res.json();
};
const link = (url, label, cls = "line") =>
  '<a class="' +
  cls +
  '" href="' +
  esc(url) +
  '">' +
  esc(label) +
  " <b>→</b></a>";
let active = "";
try {
  active = sessionStorage.getItem("showroom-car") || "";
} catch {}
if (!/^#vehicle=\d+(&audio=[a-z0-9-]+)?$/i.test(active)) active = "";
$("#kit").onclick = async () => {
  const { openKit } = await import("/kit.mjs");
  openKit();
};
let seq = 0;
function entry(g, x) {
  const d = g.base;
  const href = d
    ? "/packages/detail?" +
      new URLSearchParams({
        sku: d.sku,
        vid: x.vid,
        ...(x.system ? { sys: x.system } : {}),
      })
    : x.more;
  return (
    '<article class="' +
    (g.lead ? "lead" : "") +
    '"><small>' +
    (g.lead
      ? "NCSW recommendation"
      : d
        ? "NCSW base system"
        : "System design") +
    "</small><h3>" +
    esc(g.label) +
    "</h3>" +
    (d
      ? "<p>" +
        esc(
          d.parts
            .filter((p) =>
              [
                "wideband",
                "front_set",
                "tweeter",
                "front_sub",
                "subwoofer",
                "midbass",
              ].includes(p.role),
            )
            .map((p) => (p.quantity > 1 ? p.quantity + " × " : "") + p.name)
            .join(" · "),
        ) +
        "</p><strong>" +
        esc(
          (d.price / 100).toLocaleString("en-US", {
            style: "currency",
            currency: "USD",
          }),
        ) +
        "</strong> · estimated installed price<p>" +
        esc(d.mount) +
        " · " +
        esc(d.box) +
        "</p>" +
        link(href, "Explore this system", "cta")
      : "<p>Ask the workshop to select equipment for your vehicle.</p>" +
        link("/enquire", "Ask about installation")) +
    "</article>"
  );
}
async function route() {
  const id = ++seq,
    hash = location.hash;
  const q = new URLSearchParams(hash.slice(1));
  const home = !hash || hash === "#work";
  page.hidden = home;
  $("#home").hidden = !home;
  for (const el of document.querySelectorAll("nav a")) {
    el.removeAttribute("aria-current");
    if (el.hash === (q.has("vehicle") ? "#system" : hash))
      el.setAttribute("aria-current", "page");
  }
  if (hash === "#work") {
    $("#work").scrollIntoView();
    return;
  }
  window.scrollTo(0, 0);
  if (home) return;
  if (hash === "#demo") {
    page.innerHTML =
      '<small>Demo vehicle · Cleveland</small><h1>2015 Honda CR-V</h1><img src="/images/build-honda-crv-1000.jpg" alt="White workshop CR-V"><h2>Bass under the floor.</h2><p>Two Adire Audio Kali 15s work in an infinite-baffle installation with a fiberglass tub. The rear bass stage uses a Taramps 8K. A Limitless Cyber 12K battery sits in the cargo area.</p><h2>Up front</h2><p>A Stevens SA two-way component set plays alongside two 8-inch Dayton Ultimax front subs. A HELIX M SIX DSP handles processing, and a four-channel Taramps drives the front subs.</p><p>Your own system starts with our selection for your trim. The demo shows one way to build it.</p>' +
      link("#crv", "Explore systems for my CR-V", "cta") +
      link("#choose", "Choose another vehicle") +
      link("/enquire", "Ask to hear the demo");
    return;
  }
  if (hash === "#garage") {
    page.innerHTML =
      "<small>Customer Garage</small><h1>Your installation</h1><p>Use the private Garage link from your installer to open saved designs and follow your project.</p>" +
      link("/portal", "Open Garage", "cta") +
      link("/enquire", "Request Garage access");
    return;
  }
  if (hash === "#system") {
    location.replace(active || "#choose");
    return;
  }
  if (!q.has("vehicle")) {
    const crv = hash === "#crv";
    page.innerHTML =
      "<small>Vehicle selection</small><h1>" +
      (crv ? "2015 Honda CR-V" : "What do you drive?") +
      '</h1><p>See what we can install. No account needed.</p><div id="picker"></div><div id="next"></div>' +
      link(
        crv ? "#choose" : "#crv",
        crv ? "Choose another vehicle" : "2015 Honda CR-V",
      ) +
      link("/enquire", "Unsure about your trim? Ask the shop");
    const next = $("#next");
    await picker(
      $("#picker"),
      read,
      (v) =>
        (next.innerHTML = v
          ? link("#vehicle=" + v, "Explore my vehicle", "cta")
          : ""),
      crv,
    );
    return;
  }
  page.innerHTML =
    '<p role="status">Checking your vehicle and factory audio…</p>';
  try {
    const args = { vehicle: q.get("vehicle") };
    if (q.has("audio")) args.audio = q.get("audio");
    const x = await read(args);
    if (id !== seq) return;
    const title =
      "<small>Professional installation · Cleveland</small><h1>" +
      esc(x.name) +
      "</h1>";
    if (x.choose) {
      page.innerHTML =
        title +
        "<h2>Which factory audio system?</h2>" +
        x.audio
          .map((a) =>
            link("#vehicle=" + args.vehicle + "&audio=" + a.id, a.label),
          )
          .join("") +
        link("/enquire", "Help me identify it");
      return;
    }
    active = hash;
    try {
      sessionStorage.setItem("showroom-car", active);
    } catch {}
    $("#car").textContent = x.name + " ⌄";
    const lead = x.groups.find((g) => g.lead);
    const other = x.groups.filter((g) => g.base && !g.lead);
    const demo = x.groups.find((g) => g.examples);
    const audio = x.audio.find((a) => a.id === x.system);
    page.innerHTML =
      title +
      (audio ? "<p>Factory audio · " + esc(audio.label) + "</p>" : "") +
      (lead
        ? entry(lead, x)
        : "<p>" +
          (x.uncertain
            ? "We need a few details before recommending equipment."
            : "Explore complete systems for your vehicle, including equipment, installation and calibration.") +
          "</p>" +
          link(x.more, "See systems and installed prices", "cta")) +
      (x.crv
        ? '<article><small>Our demonstration vehicle</small><h2>Inside our CR-V</h2><img src="/images/build-honda-crv-1000.jpg" alt="NCSW demonstration Honda CR-V"><p>See how we fitted two 15-inch subwoofers beneath the cargo floor.</p>' +
          link("#demo", "Explore the demo installation") +
          (demo
            ? '<details><summary>Explore this design for my CR-V</summary><p>Two-way speakers with infinite-baffle front and rear bass. These are catalog variations for your vehicle. The demo uses its own equipment.</p><label for="versions">Browse ' +
              demo.examples.length +
              ' versions</label><select id="versions"><option value="">Select a version</option>' +
              demo.examples
                .map(
                  (d) =>
                    '<option value="' +
                    esc(d.sku) +
                    '">V' +
                    d.id +
                    " · " +
                    esc(d.front) +
                    " · " +
                    esc(d.name) +
                    "</option>",
                )
                .join("") +
              '</select><div id="variant"></div></details>'
            : "") +
          "</article>"
        : "") +
      (!x.uncertain && other.length
        ? "<h2>Compare base systems</h2>" +
          other.map((g) => entry(g, x)).join("")
        : "") +
      "<h2>Explore installation options</h2>" +
      link(x.more, "All systems for this vehicle") +
      link("/installations", "Browse workshop examples") +
      link("/enquire", "Discuss my installation", "cta") +
      link("#choose", "Change vehicle");
    if ($("#versions"))
      $("#versions").onchange = (e) => {
        const d = demo.examples.find((v) => v.sku === e.target.value);
        $("#variant").innerHTML = d
          ? "<p>" +
            esc(d.front) +
            " · " +
            esc(d.name) +
            "</p>" +
            link(
              "/packages/detail?" +
                new URLSearchParams({
                  sku: d.sku,
                  vid: x.vid,
                  sys: x.system || "",
                }),
              "View V" + d.id + " and pricing",
              "cta",
            )
          : "";
      };
    for (const a of page.querySelectorAll('a[href="/enquire"]'))
      a.href = "/enquire?vehicle=" + encodeURIComponent(x.name);
  } catch {
    page.innerHTML =
      "<h2>We couldn’t load this vehicle.</h2>" +
      link("#choose", "Choose a vehicle") +
      link("/enquire", "Ask the shop");
  }
}
window.addEventListener("hashchange", route);
route();
