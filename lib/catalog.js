// Only explicitly listed customer-facing identifiers and specifications cross the public boundary.
const families = require("../src/lib/system-copy.json");
const groups = {
  systems: ["System families", "id"],
  system_versions: [
    "Package versions",
    "id,system,front_stage,sub_stage,front_sub_stage",
  ],
  front_stages: [
    "Front speakers",
    "id,name,kind,front_set,midbass,midrange,tweeter,wideband",
  ],
  sub_stages: [
    "Bass stages",
    "id,name,subwoofer,subwoofer_quantity,bass_installation,materials",
  ],
  front_sub_stages: ["Front bass", "id,name,front_sub,front_sub_quantity"],
  install_types: ["Installation options", "slug,title,price,status"],
  enclosures: [
    "Enclosures",
    "slug,name,alignment,driver_size,driver_count,volume_ft3",
  ],
  box_options: [
    "Box materials and finishes",
    "id,kind,label,add_price,add_price_large",
  ],
  component_sets: [
    "Component sets",
    "slug,brand,model,midbass_slug,tweeter_slug",
  ],
  midbass_drivers: [
    "Midbass and midrange",
    "slug,brand,model,rms_watts,nominal_impedance_ohm,fs_hz",
  ],
  tweeters: [
    "Tweeters",
    "slug,brand,model,driver_size,impedance,rms_watts,fs_hz",
  ],
  wideband_drivers: [
    "Wideband speakers",
    "slug,brand,model,driver_size,impedance,rms_watts,fs_hz",
  ],
  subwoofers: ["Subwoofers", "slug,brand,model,driver_size,rms_watts,fs_hz"],
  multichannel_amps: [
    "Multichannel amplifiers",
    "slug,brand,model,channels,rms_power,amp_class",
  ],
  mono_amps: [
    "Mono amplifiers",
    "slug,brand,model,channels,rms_power,amp_class",
  ],
  dsp_processors: ["Signal processors", "slug,brand,model,inputs,outputs"],
  batteries: ["Batteries", "slug,brand,model,chemistry,capacity_ah,voltage_v"],
  accessories: ["Accessories", "slug,name,category"],
  materials: ["Installation materials", "slug,name,category"],
  head_units: ["Head units", "slug,name,kind,radio_opening"],
  dash_kits: ["Dash kits", "slug,name"],
  installation: ["Installation process", "slug,name,description"],
};
const mounts = ["factory-location", "post-mount", "custom-a-pillars"];
const activeServices = [
  ...mounts,
  "budget-base-install",
  "budget-trunk-baffle",
  "truck-seat-lift",
];
function visible(c, r) {
  return (
    c !== "install_types" ||
    r.status === "published" ||
    (r.status === "draft" && activeServices.includes(r.slug))
  );
}
const valid = (id) => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(String(id));
function label(c, r) {
  if (c === "systems") return families[r.id]?.name || "System " + r.id;
  if (c === "system_versions")
    return label("systems", { id: r.system }) + " · Version " + r.id;
  if (c === "sub_stages") return r.name.split(" (")[0];
  return (
    r.title ||
    r.name ||
    r.label ||
    [r.brand, r.model].filter(Boolean).join(" ") ||
    r.slug ||
    String(r.id)
  );
}
function path(key) {
  const [c, id, extra] = key.split("/");
  if (!Object.hasOwn(groups, c) || !id || extra !== undefined || !valid(id))
    return null;
  if (c === "install_types" && mounts.includes(id))
    return "/installations/" + id;
  return "/catalog/" + c.replaceAll("_", "-") + "/" + id;
}
function links(c, r) {
  const out = [];
  const add = (g, id) => {
    if (id) out.push(g + "/" + id);
  };
  if (c === "system_versions") {
    add("systems", r.system);
    add("front_stages", r.front_stage);
    add("sub_stages", r.sub_stage);
    add("front_sub_stages", r.front_sub_stage);
  }
  if (c === "front_stages") {
    add("component_sets", r.front_set);
    add("midbass_drivers", r.midbass);
    add("midbass_drivers", r.midrange);
    add("tweeters", r.tweeter);
    add("wideband_drivers", r.wideband);
  }
  if (c === "sub_stages" || c === "front_sub_stages") {
    add("subwoofers", r.subwoofer || r.front_sub);
    for (const slug of r.materials || []) add("materials", slug);
  }
  if (c === "component_sets") {
    add("midbass_drivers", r.midbass_slug);
    add("tweeters", r.tweeter_slug);
  }
  return [...new Set(out)].filter(path);
}
module.exports = { groups, families, visible, label, path, links, valid };
