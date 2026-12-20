const check = (ok) => {
  if (!ok) throw Error("Invalid vehicle selection");
};
const allowed = [
  "noib",
  "sealed",
  "ported",
  "clear",
  "shared",
  "integrated",
  "show",
  "standard",
  "nocut",
  "original",
  "seats",
  "factory-location",
  "post-mount",
  "custom-a-pillars",
];
async function fit(q, e, api) {
  const vid = q.get("vehicle"),
    filters = q.getAll("filter");
  check(/^\d{1,8}$/.test(vid) && filters.every((k) => allowed.includes(k)));

  const car = await e.fetchVehicleById(vid);
  if (!car) return { error: "Vehicle ID was not found." };
  const [settings, options, dsp] = await Promise.all([
    api(
      "GET",
      "items/builder_settings?limit=-1&fields=target,traits,reference_version",
    ),
    e.fetchAudioOptions(vid),
    e.fetchDspRows(),
  ]);
  const profiles = Object.fromEntries(
    settings.map((x) => [x.target, x.traits]),
  );
  const sys = q.get("audio");
  const audio = options
    .map((x) => ({ id: x.fit?.id, label: x.label || x.system_name }))
    .filter((x) => x.id);
  const name = [car.year, car.make, car.model, car.trim]
    .filter(Boolean)
    .join(" ");
  if (options.length > 1 && !sys) return { name, audio, choose: true };
  let fit = options.length
    ? options.find((x) => String(x.fit?.id) === sys)?.fit ||
      (!sys && options.length === 1 ? options[0].fit : null)
    : null;

  if (
    !options.length &&
    car.factory_audio_system &&
    !car.branded_system_name?.includes("|")
  )
    fit = await e.fetchSystemFit(car.factory_audio_system);
  if (sys && String(fit?.id) !== sys)
    return { error: "Check the factory audio selection." };
  const full = e.factoryFullRange(car, fit);
  const rows = await e.fetchPackagesForVehicle({
    ...car,
    installation: { filters, profiles },
  });
  const versions = {};
  for (const r of rows) {
    if (
      r.price_installed == null ||
      !e.dspWorksWith(
        dsp.find((x) => x.slug === r.dsp_id),
        "factory",
        full,
        fit?.has_sub ?? null,
        e.needsHelix(fit),
      )
    )
      continue;
    const id = Math.floor((Number(r.sku) - 100000) / 100);
    if (!versions[id])
      versions[id] = { price: r.price_installed, sku: r.sku, dsp: r.dsp_id };
  }
  const mapData = q.has("map")
    ? await vehicleMap(
        e,
        { ...car, installation: { filters, profiles } },
        rows,
        versions,
        api,
        settings,
      )
    : undefined;
  if (q.get("map") === "1") return mapData;
  return {
    mapData,
    lead:
      settings.find((x) => x.target === "vehicles/" + vid)?.traits?.topology ||
      null,
    vid,
    name,
    versions,
    filters,
    audio,
    system: fit?.id,
    full,
    uncertain:
      full == null ||
      car.factory_tweeter === "varies" ||
      car.rear_seat_fold === "varies" ||
      (!fit && !!car.factory_audio_system),
  };
}
async function vehicleMap(e, vehicle, rows, versions, api, settings) {
  const read = (table, fields, sort = "id") =>
    api(
      "GET",
      "items/" + table + "?" + new URLSearchParams({ fields, sort, limit: -1 }),
    );
  const groups = settings
    .filter((x) => x.target.startsWith("topologies/"))
    .map((x) => ({
      key: x.target,
      label: x.traits.label,
      systems: x.traits.systems,
      bass: x.traits.alignment,
      base: x.reference_version || null,
    }));
  const [
    places,
    jobs,
    links,
    services,
    boxes,
    extras,
    materials,
    mounts,
    factory,
  ] = await Promise.all([
    read("car_places", "slug,name,sort,description,codes", "sort"),
    read("jobs", "slug,name,description", "sort"),
    read("part_jobs", "job,place,part_collection,part_slug,category"),
    read("install_types", "slug,title,price,parent_category", "sort"),
    read("enclosures", "slug,name,place,alignment,takes_box_options", "name"),
    e.fetchBoxOptions(),
    read("materials", "slug,name,category", "slug"),
    e.fetchTweeterOptions(vehicle),
    e.fetchTweeterOptions(vehicle, "factory"),
  ]);
  const codes = new Map(places.flatMap((p) => p.codes.map((c) => [c, p.slug])));
  const area = (slug) =>
    links.find(
      (l) => l.part_collection === "install_types" && l.part_slug === slug,
    )?.place || codes.get(slug);
  const options = [
    ...services.map((s) => ({
      slug: s.slug,
      title: s.title,
      area: area(s.slug) || "system",
      kind: s.parent_category === "tweeters" ? "Mount" : "Service",
    })),
    ...boxes.map((b) => ({
      slug: b.slug,
      title: b.name,
      area:
        b.place === "vehicle-specific"
          ? "rear-cabin"
          : codes.get(b.place) || "system",
      kind: "Enclosure",
      alignment: b.alignment,
      custom: b.takes_box_options,
    })),
  ];
  const systems = [];
  for (const r of rows) {
    const id = Math.floor((Number(r.sku) - 100000) / 100);
    if (versions[id]?.sku !== r.sku) continue;
    const d = await e.fetchPackageBySku(r.sku);
    const choices = await e.fetchInstallOptions(r.sku, vehicle);
    const front = r.topology?.startsWith("wideband")
      ? []
      : d.tweeter_mount === "factory"
        ? factory
        : mounts;
    const parts = d.parts.map((p) => [
      p.part_collection,
      p.part_slug,
      d.price_breakdown.components.find(
        (c) => c.collection === p.part_collection && c.slug === p.part_slug,
      )?.name || p.part_slug,
      p.quantity || 1,
      p.role,
    ]);
    const keys = [
      d.base_service,
      r.topology === "wideband-post" ? "post-mount" : null,
      ...front.map((x) => x.slug),
      ...choices.flatMap((x) => [x.slug, ...(x.services || [])]),
    ].filter(Boolean);
    const matches = groups.filter(
      (g) =>
        g.systems.includes(r.system) &&
        g.bass ===
          (r.bass_alignment === "true_ib"
            ? "infinite-baffle"
            : r.bass_alignment),
    );
    systems.push({
      group: matches.length === 1 ? matches[0].key : null,
      sku: r.sku,
      id,
      name: r.display_name,
      kind: r.topology,
      bass: r.bass_alignment,
      front: r.front_sub_name,
      parts,
      keys: [...new Set(keys)],
      choices: choices.map((x) => [
        x.slug,
        x.price,
        x.largeBox || false,
        x.services || [],
      ]),
      frontOptions: front.map((x) => [x.slug, x.price, x.title]),
      price: r.price_installed,
    });
  }
  return {
    places,
    jobs,
    links,
    options,
    materials,
    systems,
    extras: extras.map((x) => ({
      kind: x.kind,
      label: x.label,
      price: e.boxOptionPrice(x, false),
      large: e.boxOptionPrice(x, true),
    })),
    groups,
    factorySpot: vehicle.factory_tweeter,
  };
}

module.exports = { fit, vehicleMap };
