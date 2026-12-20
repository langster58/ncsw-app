(function () {
  function describe(map, sys, selection) {
    if (
      !sys?.group ||
      !selection ||
      selection.id !== sys.id ||
      selection.sku !== sys.sku
    )
      return null;
    const b = sys.choices.find((x) => x[0] === selection.box),
      box = map.options.find((x) => x.slug === selection.box);
    const mount = sys.frontOptions.find((x) => x[0] === selection.mount);
    if (
      !b ||
      !box ||
      (sys.frontOptions.length ? !mount : selection.mount != null)
    )
      return null;
    let total = sys.price + b[1] - sys.choices[0][1] + (mount?.[1] || 0);
    const labels = [];
    for (const k of ["material", "finish"]) {
      if (!box.custom) {
        if (selection[k] != null) return null;
        continue;
      }
      const x = map.extras.find(
        (o) => o.kind === k && o.label === selection[k],
      );
      if (!x) return null;
      total += b[2] ? x.large : x.price;
      labels.push(x.label);
    }
    if (!Number.isFinite(total)) return null;
    const parts = sys.parts.map((p) => ({
      role: p[4],
      name: p[2],
      quantity: p[3],
      slug: p[1],
    }));
    return {
      id: sys.id,
      sku: sys.sku,
      group: sys.group,
      price: Math.round(total * 100),
      parts,
      box: box.title,
      mount: mount?.[2] || sys.kind.replaceAll("-", " "),
      finish: labels.join(" · "),
      services: b[3].map(
        (k) => map.options.find((o) => o.slug === k)?.title || k,
      ),
    };
  }
  function choose(map, s, state = {}) {
    const box = state.box || s.choices[0][0],
      custom = map.options.find((o) => o.slug === box)?.custom;
    const addon = (k) =>
      custom
        ? map.extras.filter((o) => o.kind === k)[state.add?.[k] || 0]?.label
        : null;
    return {
      id: s.id,
      sku: s.sku,
      box,
      mount: state.mount || s.frontOptions[0]?.[0] || null,
      material: addon("material"),
      finish: addon("finish"),
    };
  }
  function referenceId(group) {
    const temporary =
      !group.base &&
      group.key === "topologies/wideband-ib-front/infinite-baffle";
    return { id: group.base || (temporary ? 109 : null), temporary };
  }
  function reference(map, group) {
    const { id, temporary } = referenceId(group),
      s = map.systems.find((x) => x.id === id && x.group === group.key);
    return {
      id,
      temporary,
      snapshot: s ? describe(map, s, choose(map, s)) : null,
    };
  }
  const spec = { describe, choose, reference, referenceId };
  if (typeof module !== "undefined") module.exports = spec;
  else window.NCSWDesign = spec;
})();
