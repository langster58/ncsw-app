import "./design-spec.js";
import "./vehicle-map.mjs";
const { describe, choose, reference } = window.NCSWDesign;
const cash = (n) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const h = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const opt = (v, t, sel) =>
  `<option value="${h(v)}" ${sel ? "selected" : ""}>${h(t)}</option>`;
function modal(parent, title) {
  const host = document.createElement("div");
  parent.append(host);
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<link rel="stylesheet" href="${new URL("./garage-explorer.css", import.meta.url)}"><dialog aria-label="${h(title)}"><header><strong>${h(title)}</strong><button id="close">Close ×</button></header><main></main></dialog>`;
  const d = root.querySelector("dialog");
  root.querySelector("#close").onclick = () => d.close();
  d.onclose = () => host.remove();
  d.showModal();
  return root.querySelector("main");
}
async function run(call, payload) {
  const data = await call(payload);
  if (data.error) throw Error(data.error);
  return data;
}
export async function addVehicle(parent, call, refresh) {
  const root = modal(parent, "Add a vehicle");
  const fields = ["year", "make", "model", "vehicle"],
    values = {};
  root.innerHTML =
    '<p>Choose your vehicle once to use it across all your designs.</p><div></div><p role="status"></p>';
  const group = root.querySelector("div"),
    msg = root.querySelector("[role=status]");
  async function step(i) {
    group.inert = true;
    while (group.children.length > i) group.lastChild.remove();
    for (const k of fields.slice(i)) delete values[k];
    msg.textContent = "Loading…";
    try {
      if (i === 4) {
        const b = document.createElement("button");
        b.textContent = "Add to my Garage";
        b.className = "primary";
        group.append(b);
        b.onclick = async () => {
          b.disabled = true;
          try {
            await run(call, { task: "add", vehicle: +values.vehicle });
            await refresh();
          } catch (e) {
            msg.textContent = e.message;
            b.disabled = false;
          }
        };
      } else {
        const { rows } = await run(call, { task: "picker", ...values });
        const label = document.createElement("label");
        label.textContent = ["Year", "Make", "Model", "Trim and body"][i];
        const select = document.createElement("select");
        label.append(select);
        group.append(label);
        select.add(new Option("Choose…", ""));
        for (const r of rows) select.add(new Option(r.label || r, r.id || r));
        select.onchange = () => {
          if (!select.value) {
            while (label.nextSibling) label.nextSibling.remove();
            return;
          }
          values[fields[i]] = select.value;
          step(i + 1);
        };
      }
      msg.textContent = "";
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      group.inert = false;
    }
  }
  await step(0);
}
export async function openExplorer(parent, car, call) {
  const root = modal(parent, "Garage / System designs"),
    el = (q) => root.querySelector(q);
  async function load(audio) {
    root.innerHTML =
      "<p>Matching complete systems to your vehicle and factory audio…</p>";
    try {
      const data = await run(call, { task: "open", car, audio });
      if (!root.isConnected) return;
      if (data.choose) {
        root.innerHTML =
          '<label>Which factory audio system do you have?<select><option value="">Choose…</option>' +
          data.audio.map((a) => opt(a.id, a.label)).join("") +
          "</select></label>";
        el("select").onchange = (e) => {
          if (e.target.value) load(e.target.value);
        };
        return;
      }
      const { map, saved, system } = data;
      const groups = map.groups
        .filter((g) => map.systems.some((s) => s.group === g.key))
        .sort((a, b) => a.label.localeCompare(b.label));
      const groupFor = (key) => map.groups.find((g) => g.key === key);
      const designs = saved.filter((d) => d.audio === system),
        selected = new Set(designs.slice(0, 2).map((d) => d.id));
      let key =
          groups.find((g) => g.key === designs[0]?.topology)?.key ||
          groups.find(
            (g) => g.key === "topologies/wideband-ib-front/infinite-baffle",
          )?.key ||
          groups[0]?.key,
        preview,
        selection,
        requestID,
        revision = 0;
      root.innerHTML = `<h1>${h(data.name)}</h1>
 ${data.audio.length > 1 ? `<label>Factory audio<select id="audio">${data.audio.map((a) => opt(a.id, a.label, a.id === system)).join("")}</select></label>` : h(data.audio[0]?.label)}
 <p>Private estimates · Confirm vehicle fit with NCSW before ordering. ${saved.length > designs.length ? "Switch factory audio to see designs for a different system." : ""}</p>
 <div class="controls"><label>Acoustic topology<select id="group">${groups.map((g) => opt(g.key, g.label, key === g.key)).join("")}</select></label><button id="show">Compare saved designs</button></div>
 <div id="library"></div>
 <div class="layout"><div id="plan"></div><aside><div id="save"><label>Name this design<input maxlength="64" placeholder="Daily driver"></label><button class="primary">Save as new design</button><p role="status"></p></div><div id="base"></div><div id="compare"></div></aside></div>`;
      if (el("#audio")) el("#audio").onchange = (e) => load(e.target.value);
      el("#group").onchange = (e) => {
        key = e.target.value;
        draw();
      };
      el("#show").onclick = () => {
        el("#table").hidden = !el("#table").hidden;
        compare();
        if (!el("#table").hidden) el("#table").scrollIntoView();
      };
      const current = (d) => {
        const s = map.systems.find(
          (s) => s.id === d.selection.id && s.group === d.topology,
        );
        return describe(map, s, d.selection);
      };
      function library(open = false) {
        el("#library").innerHTML =
          `<h3>Saved designs · ${designs.length}</h3>${designs.length ? "<p>Select designs to compare across topologies. Open a copy to make changes.</p>" : "<p>Try a complete system below. Save a copy for each alternative you want to keep.</p>"}
 <div class="saved">${designs.map((d, i) => `<div><label><input type="checkbox" data-include="${i}" ${selected.has(d.id) ? "checked" : ""}>${h(d.name)}</label><small>V${d.snapshot.id} · ${h(groupFor(d.topology)?.label || d.topology)}</small><b>${cash(d.snapshot.price / 100)}</b> ${current(d) ? `<button data-copy="${i}">Open copy</button>` : "Needs review"}</div>`).join("")}</div><div id="table" ${open ? "" : "hidden"}></div>`;
        el("#library")
          .querySelectorAll("[data-include]")
          .forEach(
            (b) =>
              (b.onchange = () => {
                const id = designs[b.dataset.include].id;
                selected[b.checked ? "add" : "delete"](id);
                el("#table").hidden = false;
                compare();
              }),
          );
        el("#library")
          .querySelectorAll("[data-copy]")
          .forEach(
            (b) =>
              (b.onclick = () => {
                const d = designs[b.dataset.copy];
                key = d.topology;
                el("#group").value = key;
                draw(d.selection);
                el("#save input").value = (d.name + " copy").slice(0, 64);
                el("#plan").scrollIntoView();
              }),
          );
        compare();
      }
      function compare() {
        el("#show").textContent = el("#table").hidden
          ? "Compare systems"
          : "Hide comparison";
        const columns = [];
        for (const k of new Set([
          key,
          ...designs.filter((d) => selected.has(d.id)).map((d) => d.topology),
        ])) {
          const g = groupFor(k);
          if (!g) continue;
          const r = reference(map, g);
          columns.push({
            title: r.temporary ? "Temporary reference" : "NCSW base",
            g,
            s: r.snapshot,
            detail: r.snapshot
              ? "Current estimate"
              : r.id
                ? "V" + r.id + " outside vehicle selection"
                : "Awaiting Studio selection",
          });
          if (k === key && preview)
            columns.push({
              title: "Current design",
              g,
              s: preview,
              detail: "Live estimate",
            });
          for (const d of designs.filter(
            (d) => selected.has(d.id) && d.topology === k,
          )) {
            const now = current(d);
            columns.push({
              title: d.name,
              g,
              s: d.snapshot,
              detail: !now
                ? "Needs review"
                : now.price !== d.snapshot.price
                  ? "Now " + cash(now.price / 100)
                  : "Saved estimate",
            });
          }
        }
        const rows = [
          ["Topology", (x) => x.g.label],
          ["Version", (x) => (x.s ? "V" + x.s.id : "—")],
          ["Installed", (x) => (x.s ? cash(x.s.price / 100) : "—")],
          ["Price status", (x) => x.detail],
          [
            "From base",
            (x) => {
              const ref = reference(map, x.g);
              if (!x.s || !ref.snapshot) return "—";
              const n = x.s.price - ref.snapshot.price;
              return (n > 0 ? "+" : "") + cash(n / 100);
            },
          ],
          ["Front mount", (x) => x.s?.mount],
          ["Bass installation", (x) => x.s?.box],
          ["Material / finish", (x) => x.s?.finish],
          ["Services", (x) => x.s?.services?.join(", ")],
        ];
        for (const role of new Set(
          columns.flatMap((x) => x.s?.parts.map((p) => p.role) || []),
        ))
          rows.push([
            role.replaceAll("_", " "),
            (x) =>
              x.s?.parts
                .filter((p) => p.role === role)
                .map((p) => (p.quantity > 1 ? p.quantity + " × " : "") + p.name)
                .join(" · "),
          ]);
        el("#table").innerHTML =
          `<p>Each difference uses that topology’s current reference. Saved columns retain their original prices.</p><table><thead><tr><th>Compare</th>${columns.map((x) => "<th>" + h(x.title) + "</th>").join("")}</tr></thead><tbody>${rows.map(([title, value]) => "<tr><th>" + h(title) + "</th>" + columns.map((x) => "<td>" + h(value(x) || "—") + "</td>").join("") + "</tr>").join("")}</tbody></table>`;
      }
      function draw(sel) {
        const group = groupFor(key);
        preview = null;
        selection = null;
        el("#save input").value = "";
        el("#save p").textContent = "";
        if (!group) {
          el("#plan").textContent =
            "No matching systems. Ask Studio to review vehicle fit.";
          el("#save").hidden = true;
          return;
        }
        const ref = reference(map, group),
          systems = map.systems.filter((s) => s.group === key);
        const start =
          systems.find((s) => s.id === (sel?.id || ref.id)) || systems[0];
        const state = { area: "dash-top", id: start.id };
        if (sel) {
          Object.assign(state, sel, { add: {} });
          for (const k of ["material", "finish"])
            state.add[k] = Math.max(
              0,
              map.extras
                .filter((x) => x.kind === k)
                .findIndex((x) => x.label === sel[k]),
            );
        }
        el("#plan").innerHTML = "<vehicle-map></vehicle-map>";
        el("vehicle-map").start({
          car: {
            name: group.label,
            filters: [],
            mapData: { ...map, systems },
            mapSelection: state,
          },
          h,
          cash,
          list: [],
          sidebar: el("#compare"),
          onPreview: (s, config) => {
            selection = choose(map, s, config);
            preview = describe(map, s, selection);
            revision++;
            requestID = null;
            el("#save p").textContent = "";
            const r = ref.snapshot;
            el("#base").innerHTML = r
              ? `<b>${ref.temporary ? "Temporary reference" : "NCSW base"} · V${r.id}</b><p>${cash(r.price / 100)} · ${preview ? cash((preview.price - r.price) / 100) + " difference" : ""}</p><button>Start from V${r.id}</button>`
              : ref.id
                ? "NCSW base V" + ref.id + " is outside this vehicle selection."
                : "NCSW has not selected a base for this topology yet.";
            if (r) el("#base button").onclick = () => draw();
            compare();
          },
        });
      }
      el("#save button").onclick = async (e) => {
        const name = el("#save input").value.trim(),
          msg = el("#save p"),
          btn = e.currentTarget;
        if (!name || !preview) {
          msg.textContent = "Enter a name for this design.";
          return;
        }
        const seq = revision;
        btn.disabled = true;
        msg.textContent = "Checking current parts and pricing…";
        requestID ??= crypto.randomUUID();
        try {
          const { design } = await run(call, {
            task: "save",
            car,
            audio: system,
            id: requestID,
            name,
            selection,
            price: preview.price,
            group: key,
          });
          if (!root.isConnected) return;
          if (!designs.some((x) => x.id === design.id)) designs.unshift(design);
          selected.add(design.id);
          library(true);
          if (seq === revision) {
            requestID = null;
            el("#save input").value = "";
          }
          msg.textContent = "Saved " + design.name + " in your Garage.";
        } catch (err) {
          msg.textContent = err.message;
        } finally {
          btn.disabled = false;
        }
      };
      library(designs.length > 0);
      draw();
    } catch (e) {
      root.textContent = e.message;
    }
  }
  await load();
}
