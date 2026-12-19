const pins = {
  "engine-bay": [13, 49],
  dash: [29, 51],
  "dash-top": [25, 24],
  "front-doors": [41, 14],
  "front-seats": [44, 65],
  "rear-cabin": [62, 38],
  trunk: [80, 48],
  "truck-bed": [93, 21],
  "amp-rack": [74, 73],
  "wiring-runs": [55, 87],
};
const drawing = `<svg viewBox="0 0 760 315" aria-label="Vehicle plan, front at left. Dashed extension indicates a truck bed." role="img">
<defs><pattern id="vmgrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#254055" fill="none"/></pattern>
<linearGradient id="shell" x2="0" y2="1"><stop stop-color="#587186"/><stop offset=".45" stop-color="#2d455a"/><stop offset="1" stop-color="#496275"/></linearGradient>
<g id="seat" fill="#49647b" stroke="#8aa7ba"><rect width="79" height="73" rx="16"/><rect x="13" y="9" width="41" height="55" rx="10" fill="#30495d"/><rect x="59" y="-2" width="25" height="77" rx="10"/><rect x="70" y="17" width="17" height="37" rx="7"/></g></defs>
<rect width="760" height="315" fill="url(#vmgrid)"/>
<g stroke="#a6bfcd" stroke-width="2" fill="url(#shell)"><path d="M34 99Q37 57 115 45L245 34H586Q677 40 680 78V237Q677 275 586 281H245L115 270Q37 258 34 216Z"/>
<path fill="#142e43" d="M166 155Q166 84 205 59H565Q647 64 651 92V222Q647 250 565 255H205Q166 228 166 155Z"/>
<path d="M214 60Q152 155 214 254L266 234Q224 155 266 80Z" fill="#527b91"/>
<path d="M512 66V249M543 65V250M272 155H510M391 58V35M391 258V280M103 75H145V240H103Z" fill="none"/>
<path d="M648 57H743V257H648" stroke-dasharray="5 7" fill="none"/></g>
<use href="#seat" x="288" y="70"/><use href="#seat" x="288" y="172"/><use href="#seat" x="417" y="70"/><use href="#seat" x="417" y="172"/>
<g stroke="#96acbc" fill="none"><circle cx="250" cy="109" r="20"/><path d="M232 101H268L250 128Z"/><rect x="551" y="82" width="83" height="149" rx="8"/><circle cx="594" cy="118" r="29"/><circle cx="594" cy="193" r="29"/></g>
<path d="M99 155H142L186 272H540L564 230" fill="none" stroke="#57d7c4" stroke-width="3" stroke-dasharray="7 5"/><text x="18" y="23" fill="#c6e6ee" font-size="14">← FRONT</text></svg>`;
const words = (x) => String(x || "").replaceAll(/[-_]/g, " ");
class VehicleMap extends HTMLElement {
  async start({
    car,
    v,
    list,
    get,
    h,
    cash,
    sidebar,
    focus,
    locationKit,
    onPreview,
  }) {
    try {
      const { urlOf, newest, positions, sides } = locationKit || {};
      const q = new URLSearchParams({
        vehicle: car.vid,
        audio: car.system || "",
        map: "1",
      });
      car.filters.forEach((k) => q.append("filter", k));
      const [m, sites] = await Promise.all([
        car.mapData || get(q),
        locationKit &&
          fetch(urlOf(car), { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
      ]);
      if (!this.isConnected) return;
      car.mapData = m;
      const active = sites?.rows
        ? newest(sites.rows).filter((x) => x.status !== "retired")
        : null;
      const state = (car.mapSelection ??= { area: "dash-top", id: v?.id });
      let region = m.places.find((x) => x.slug === state.area) || m.places[0],
        sys = m.systems.find((x) => x.id === state.id) || m.systems[0],
        filter = null,
        search = "",
        page = 0;
      const option = (k) => m.options.find((x) => x.slug === k),
        optTitle = (k) => option(k)?.title || words(k);
      const pick = (s, key) => {
        sys = s;
        state.id = s?.id;
        state.box =
          s?.choices.find((c) => c[0] === key || c[3].includes(key))?.[0] ||
          s?.choices[0]?.[0];
        state.mount =
          s?.frontOptions.find((c) => c[0] === key)?.[0] ||
          s?.frontOptions[0]?.[0];
        state.add = {};
      };
      if (!state.box) pick(sys);
      const num = (i) => String(i + 1).padStart(2, "0");
      const here = (k) => m.places.find((p) => p.slug === k)?.name || "System";
      const byArea = (k) => active?.filter((x) => x.place === k) || [];
      const routes = new Map(
        m.links
          .filter((l) => l.place && !l.category && !l.part_slug)
          .map((l) => [l.part_collection, l.place]),
      );
      function where(p, s) {
        if (
          p[4] === "front_sub" ||
          (s.kind === "under-seat" && p[4] === "midbass")
        )
          return "front-seats";
        if (p[4] === "subwoofer")
          return option(s === sys ? state.box : s.choices[0]?.[0])?.area;
        if (p[4] === "material")
          return m.links.find((l) => l.part_slug === p[1])?.place || "system";
        return routes.get(p[0]) || "system";
      }
      function atArea(p, s, k) {
        return p[4] === "subwoofer"
          ? s.choices.some((c) => option(c[0])?.area === k)
          : where(p, s) === k;
      }
      const index = new Map(
        m.options.map((o) => [
          o.slug,
          m.systems.filter((s) => s.keys.includes(o.slug)),
        ]),
      );
      const el = (k) => this.querySelector(k);
      this.innerHTML = `<small>Installation explorer · ${m.places.length} areas</small><h2>${h(car.name)}</h2>
<div class="vmPlan">${drawing}${m.places.map((p, i) => (pins[p.slug] ? `<button data-zone="${h(p.slug)}" title="${h(p.name)}" aria-label="Explore ${h(p.name)}" >${num(i)}</button>` : "")).join("")}</div>
<div class="vmLegend">${m.places.map((p, i) => `<button data-zone="${h(p.slug)}"><b>${num(i)}</b> ${h(p.name)}${byArea(p.slug).length ? " •" : ""}</button>`).join("")}</div>
<p>Illustrative positions across body styles. Select an area to check catalog matches.${locationKit ? " • Saved location" : ""}</p>
<div class="vmArea"></div><div class="vmResults"><h3></h3><input type="search" aria-label="Search system versions" placeholder="Version, driver, amplifier or processor"><button data-clear>All designs</button><div class="vmRows"></div></div>`;
      function area() {
        const k = region.slug,
          links = m.links.filter((l) => l.place === k),
          records = byArea(k);
        const jobs = m.jobs.filter(
          (j) =>
            links.some((l) => l.job === j.slug) ||
            (["trunk", "rear-cabin", "truck-bed"].includes(k) &&
              ["sub", "enclosure"].includes(j.slug)),
        );
        const materials = m.materials.filter((x) =>
          links.some(
            (l) =>
              l.part_collection === "materials" &&
              (l.part_slug === x.slug ||
                (l.category && l.category === x.category)),
          ),
        );
        const opts = m.options
          .filter((o) => o.area === k)
          .sort((a, b) => index.get(b.slug).length - index.get(a.slug).length);
        const services = m.options.filter((o) => o.area === "system");
        const existing = sys?.parts.filter((p) => where(p, sys) === k) || [];
        const candidates = new Map();
        for (const s of m.systems)
          for (const p of s.parts)
            if (atArea(p, s, k)) candidates.set(p[4] + "/" + p[1], p[2]);
        const row = (o) => {
          const n = index.get(o.slug).length;
          return `<button class="vmOption" data-opt="${h(o.slug)}" aria-pressed="${filter?.slug === o.slug}"><span>${h(o.title)}<small>${h(o.alignment || o.kind)}${o.custom ? " · Material & finish" : ""}</small></span><b>${sys?.keys.includes(o.slug) ? "V" + sys.id + " · " : ""}${n ? n + " versions" : "No match"}</b></button>`;
        };
        el(".vmPlan")
          .parentElement.querySelectorAll("[data-zone]")
          .forEach((b) => b.setAttribute("aria-pressed", b.dataset.zone === k));
        el(".vmArea").innerHTML =
          `<small>${active ? (records.length ? records.length + " saved sites" : "Unmeasured") : locationKit ? "Measurements unavailable" : "Vehicle fit pending"}</small><h2>${h(region.name)}</h2><p>${h(region.description)}</p>
${records.map((r, i) => `<button data-site="${i}" data-tab="8">${h(positions[r.position])} · ${h(sides[r.side])} · ${h(r.status)} r${r.revision}</button>`).join("")}
${locationKit ? '<button data-newsite data-tab="8">Measure location →</button>' : ""} ${locationKit && k === "dash-top" ? '<button data-tab="10">Explore A-pillars →</button>' : ""}
${existing.length ? `<h3>In V${sys.id}</h3>${existing.map((p) => `<div>${h(p[2])} · ${h(words(p[4]))}</div>`).join("")}` : ""}
${candidates.size ? `<p><select aria-label="Choose component" class="vmParts"><option value="">Browse ${candidates.size} component choices</option>${[...candidates].map(([key, title]) => `<option value="${h(key)}" ${filter?.part === key ? "selected" : ""}>${h(title)}</option>`).join("")}</select></p>` : ""}
${opts.length ? `<h3>Installation options</h3><p>Counts reflect this car and its filters. No match means no priced version passed the current checks.</p>${opts.map(row).join("")}` : ""}
${["rear-cabin", "trunk", "truck-bed"].includes(k) ? `<details><summary>Box materials and finishes</summary>${m.extras.map((x) => `<p>${h(x.label)} · ${cash(x.price)}${x.kind === "large-box-base" ? " included in large box pricing" : " / " + cash(x.large) + " large"}</p>`).join("")}</details>` : ""}
<details ${!opts.length ? "open" : ""}><summary>Work and materials</summary>${jobs.map((j) => `<h3>${h(j.name)}</h3><p>${h(j.description)}</p>`).join("")}
${[...new Set(links.filter((l) => l.category).map((l) => words(l.category)))].map(h).join(" · ")}
${materials.map((x) => `<div>${h(x.name)}</div>`).join("")}<p>Workshop references. Inclusion depends on the installation.</p></details>
<details><summary>Whole-system services</summary>${services.map(row).join("")}</details>`;
        el(".vmArea")
          .querySelectorAll("[data-site]")
          .forEach((b) => (b.onclick = () => focus(records[b.dataset.site])));
        if (locationKit)
          el("[data-newsite]").onclick = () =>
            focus({
              place: k,
              position:
                { "dash-top": "a-pillar", dash: "dash", "front-doors": "door" }[
                  k
                ] || "other",
              side: ["front-doors", "front-seats", "dash-top"].includes(k)
                ? "left"
                : "center",
            });
        if (el(".vmParts"))
          el(".vmParts").onchange = (e) => {
            const part = e.target.value;
            setFilter(part ? { part, title: candidates.get(part) } : null);
          };
      }
      function results() {
        const source = filter?.slug ? index.get(filter.slug) : m.systems;
        const found = source.filter(
          (s) =>
            (!filter?.part ||
              s.parts.some(
                (p) =>
                  p[4] + "/" + p[1] === filter.part &&
                  atArea(p, s, region.slug),
              )) &&
            (!search ||
              (
                "V" +
                s.id +
                " " +
                s.name +
                " " +
                words(s.kind) +
                " " +
                words(s.bass) +
                " " +
                s.parts.map((p) => p[2]).join(" ")
              )
                .toLowerCase()
                .includes(search)),
        );
        el(".vmResults h3").textContent =
          (filter?.title || "Complete systems") + " · " + found.length;
        el(".vmRows").innerHTML =
          found
            .slice(page, page + 8)
            .map(
              (s) =>
                `<button data-preview="${s.id}" aria-pressed="${sys === s}"><b>V${s.id} · ${h(words(s.kind))} · ${h(words(s.bass))}</b><strong>From ${cash(s.price)}</strong><span>${h(s.name)}</span></button>`,
            )
            .join("") +
          (found.length
            ? `<button data-page="-8" ${page === 0 ? "disabled" : ""}>Previous</button> ${page + 1}–${Math.min(page + 8, found.length)} of ${found.length} <button data-page="8" ${page + 8 >= found.length ? "disabled" : ""}>Next</button>`
            : "<p>No matching version. Try another option or vehicle.</p>");
      }
      function setFilter(f) {
        filter = f;
        page = 0;
        search = "";
        el("input").value = "";
        area();
        results();
        if (f) el(".vmResults").scrollIntoView({ block: "start" });
      }
      function show() {
        if (!sys) {
          sidebar.innerHTML =
            "<h3>No eligible systems</h3><p>Change vehicle or filters. You can still explore the installation catalog.</p>";
          return;
        }
        const choice = sys.choices.find((x) => x[0] === state.box),
          custom = option(state.box)?.custom;
        const select = (label, key, items, value) =>
          `<label>${h(label)}<select data-choice="${key}">${items.map(([id, title]) => `<option value="${h(id)}" ${String(id) === String(value) ? "selected" : ""}>${h(title)}</option>`).join("")}</select></label>`;
        let extra = 0;
        const additions = custom
          ? ["material", "finish"]
              .map((k) => {
                const a = m.extras.filter((x) => x.kind === k),
                  rate = (x) => (choice[2] ? x.large : x.price);
                extra += rate(a[state.add[k] || 0]);
                return select(
                  k,
                  k,
                  a.map((x, i) => [i, x.label + " +" + cash(rate(x))]),
                  state.add[k] || 0,
                );
              })
              .join("")
          : "";
        const mount = sys.frontOptions.find((x) => x[0] === state.mount);
        const amount =
          sys.price + choice[1] - sys.choices[0][1] + (mount?.[1] || 0) + extra;
        sidebar.innerHTML = `<small>Vehicle preview · V${sys.id}</small><h2>${h(words(sys.kind))} · ${h(words(sys.bass))}</h2><h2>${cash(amount)}</h2><p>Installed estimate · Fit review pending. ${onPreview ? "Save a copy to keep these choices." : "Preview changes stay here."}</p>
${
  sys.frontOptions.length
    ? select(
        "Tweeter mounting",
        "mount",
        sys.frontOptions.map((x) => [x[0], x[2] + " +" + cash(x[1])]),
        state.mount,
      )
    : ""
}
${select(
  "Bass installation",
  "box",
  sys.choices.map((x) => [
    x[0],
    optTitle(x[0]) + " +" + cash(x[1] - sys.choices[0][1]),
  ]),
  state.box,
)}
${choice[3].map((x) => `<p>${h(optTitle(x))} included</p>`).join("")}${additions}
${list.some((x) => x.id === sys.id) ? `<button class="primary" data-adopt="${sys.id}">Compare V${sys.id} in Wideband IB →</button><p>Compares the base version before installation extras.</p>` : ""}
<h3>System by area</h3>${[...new Set(sys.parts.map((p) => where(p, sys)))]
          .map(
            (k) =>
              `<button class="vmJump" data-jump="${h(k)}" ${k === "system" ? "disabled" : ""}><b>${h(here(k))}</b>${sys.parts
                .filter((p) => where(p, sys) === k)
                .map(
                  (p) =>
                    `<span>${p[3] > 1 ? p[3] + " × " : ""}${h(p[2])}</span>`,
                )
                .join("")}</button>`,
          )
          .join("")}`;
        sidebar.querySelectorAll("[data-choice]").forEach(
          (b) =>
            (b.onchange = () => {
              const key = b.dataset.choice;
              if (["mount", "box"].includes(key)) {
                state[key] = b.value;
                if (key === "box") state.add = {};
              } else state.add[key] = Number(b.value);
              area();
              show();
            }),
        );
        onPreview?.(sys, state);
        sidebar
          .querySelectorAll("[data-jump]")
          .forEach((b) => (b.onclick = () => zone(b.dataset.jump)));
      }
      function zone(k) {
        const target = m.places.find((x) => x.slug === k);
        if (!target) return;
        region = target;
        state.area = k;
        setFilter(null);
        el(".vmArea").scrollIntoView({ block: "start" });
      }
      this.onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        const x = b.dataset;
        if (x.zone) zone(x.zone);
        if (x.opt) setFilter(option(x.opt));
        if (x.clear !== undefined) setFilter(null);
        if (x.page) {
          page += Number(x.page);
          results();
        }
        if (x.preview) {
          pick(
            m.systems.find((s) => s.id === +x.preview),
            filter?.part?.startsWith("subwoofer/")
              ? m.systems
                  .find((s) => s.id === +x.preview)
                  ?.choices.find((c) => option(c[0])?.area === region.slug)?.[0]
              : filter?.slug,
          );
          area();
          results();
          show();
          sidebar.scrollTop = 0;
          if (matchMedia("(max-width:790px)").matches) sidebar.scrollIntoView();
        }
      };
      el("input").oninput = (e) => {
        search = e.target.value.toLowerCase().trim();
        page = 0;
        results();
      };
      area();
      results();
      show();
    } catch (err) {
      this.textContent =
        "Unable to load the vehicle map. Reopen Vehicle map to retry. " +
        err.message;
    }
  }
}
customElements.define("vehicle-map", VehicleMap);
