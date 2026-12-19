import { names, audio, portrait, image, src, el } from "./pillar-shot.mjs";
const tips = {
  context:
    "In daylight, frame the lower A-pillar and dash seam with space above for the mount. Keep the corner near the center.",
  scale:
    "Include a metric ruler across the trim 50 mm up from the dash seam. Hold it flush and face the camera straight toward it. Skip if unsafe.",
  profile:
    "From the center console, include the glass, pillar edge and dash seam.",
  sight:
    "From your seated eye level, include the windshield, mirror and full pillar.",
};
async function prepare(file) {
  if (!file || file.size > 30000000)
    throw Error("Choose an image under 30 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await image(url);
    const c = document.createElement("canvas"),
      ratio = Math.min(1, 1800 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * ratio);
    c.height = Math.round(img.height * ratio);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.9, 0.78, 0.62]) {
      const photo = c.toDataURL("image/jpeg", q).split(",")[1];
      if (photo && photo.length <= 2100000) return photo;
    }
    throw Error("Try a smaller photo.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function openCapture(root, car, request) {
  let side = "left",
    row,
    busy = false,
    active = "context",
    choice = "";
  const status = el(root, "p");
  status.setAttribute("role", "status");
  const content = el(root, "div");
  async function run(job) {
    if (busy) return;
    busy = true;
    content.inert = true;
    status.textContent = "Working…";
    try {
      await job();
      status.textContent = "";
    } catch (e) {
      status.textContent = e.message || "Try again.";
      if (!content.children.length) button(content, "Retry", load);
    } finally {
      busy = false;
      content.inert = false;
    }
  }
  async function call(task, p = {}) {
    const r = await request("capture", {
      car,
      side,
      id: row?.id,
      revision: row?.revision,
      task,
      ...p,
    });
    if (r.status === 401) throw Error("Sign in again to continue.");
    const j = await r.json();
    if (!r.ok)
      throw Error(j.error || "Capture unavailable. Reload and try again.");
    return j;
  }
  function button(parent, text, fn) {
    const b = el(parent, "button", text);
    b.type = "button";
    b.onclick = () => run(fn);
    return b;
  }
  async function load() {
    row = (await call("read")).row;
    choice = row?.audio || "";
    active =
      row?.status === "retake"
        ? row.review.view
        : Object.keys(names).find((k) => !row?.views[k]) || "context";
    await draw();
  }
  function choose() {
    const label = el(content, "label", "Factory audio ");
    const select = el(label, "select");
    select.style.cssText = "font:inherit;min-height:44px;max-width:100%";
    select.append(
      new Option("Unsure", ""),
      new Option("Base · 6 speakers", audio[0]),
      new Option("Premium", audio[1]),
    );
    select.value = choice;
    select.onchange = () => (choice = select.value);
  }
  async function draw() {
    content.replaceChildren();
    el(content, "h3", "E90 · A-pillar post mount");
    for (const s of ["left", "right"])
      button(content, (s === side ? "✓ " : "") + s + " side", async () => {
        side = s;
        row = null;
        await load();
      });
    button(content, "Refresh", load);
    if (!row) {
      choose();
      el(
        content,
        "p",
        "Take four photos while parked. Leave trim and airbags untouched. Keep faces, plates and VINs out of frame. Uploads are saved privately for your Garage and workshop review. No public use.",
      );
      button(content, "Start private set", async () => {
        row = await call("start", { audio: choice || null });
        active = "context";
        await draw();
      });
      return;
    }
    const edit = ["draft", "retake"].includes(row.status);
    el(
      content,
      "p",
      Object.keys(row.views).length +
        " / 4 saved · " +
        {
          draft: "Private draft",
          retake: "Retake requested",
          submitted: "Awaiting Studio review",
          reviewed: "Studio reviewed",
        }[row.status],
    );
    if (row.review?.note) el(content, "p", row.review.note);
    if (row.review?.observation)
      el(
        content,
        "p",
        "Visible trim width ≈ " +
          row.review.observation.visible_trim_width_mm +
          " mm · photo estimate only.",
      );
    if (row.views.context) {
      const div = el(content, "div");
      el(div, "strong", "Your BMW · Stack Fab · PRV + Eminence");
      try {
        await portrait(
          div,
          (await call("photo", { view: "context" })).photo,
          row.review?.pose || row.views.context.pose,
          side,
        );
      } catch {
        el(div, "p", "Preview unavailable. Refresh to retry.");
      }
      el(
        div,
        "p",
        "Simulated installation. Scale, clearance and fit remain unverified.",
      );
    }
    const actions = el(content, "div");
    const pane = el(content, "div");
    async function show(k) {
      active = k;
      pane.replaceChildren();
      el(pane, "h3", names[k]);
      el(pane, "p", tips[k]);
      if (row.views[k]) {
        const img = el(pane, "img");
        img.alt = names[k];
        img.src = src((await call("photo", { view: k })).photo);
      }
      if (!edit) return;
      for (const camera of [true, false]) {
        const label = el(
          pane,
          "label",
          camera ? "Take photo" : "Choose existing photo",
        );
        label.style.cssText =
          "display:block;padding:14px;background:#ecf3f7;margin:8px 0;border-radius:12px;cursor:pointer;position:relative";
        const input = el(label, "input");
        input.type = "file";
        input.accept = "image/*";
        if (camera) input.setAttribute("capture", "environment");
        input.style.cssText =
          "position:absolute;inset:0;width:100%;opacity:0;cursor:pointer";
        input.onchange = () => {
          if (input.files[0])
            run(async () => {
              const photo = await prepare(input.files[0]);
              pane.replaceChildren();
              let pose;
              if (k === "context")
                pose = await portrait(
                  pane,
                  photo,
                  {
                    x: side === "left" ? 0.35 : 0.65,
                    y: 0.72,
                    size: 0.34,
                    angle: 0,
                  },
                  side,
                  true,
                );
              else {
                const img = el(pane, "img");
                img.alt = names[k];
                img.src = src(photo);
              }
              button(pane, "Upload " + names[k], async () => {
                row = await call("upload", { view: k, photo, pose });
                active = Object.keys(names).find((v) => !row.views[v]) || k;
                await draw();
              });
              button(pane, "Discard", () => show(k));
            });
        };
      }
    }
    for (const k of Object.keys(names))
      button(actions, (row.views[k] ? "✓ " : "") + names[k], () => show(k));
    if (edit) {
      await show(active);
      if (Object.keys(row.views).length === 4) {
        choose();
        const label = el(content, "label"),
          reuse = el(label, "input");
        reuse.type = "checkbox";
        reuse.checked = row.reuse;
        label.append(
          " Allow de-identified measurements to help other owners. Photos and concept images stay private.",
        );
        button(content, "Send set for review", async () => {
          row = await call("submit", { audio: choice, reuse: reuse.checked });
          await draw();
        });
      }
    }
    if (row.reuse)
      button(content, "Stop measurement reuse", async () => {
        row = await call("revoke");
        await draw();
      });
    button(content, "Delete private set", async () => {
      if (confirm("Delete this side’s photos, concept and review?")) {
        await call("withdraw");
        await load();
      }
    });
  }
  await run(async () => {
    row = (await call("read")).row;
    if (!row) {
      side = "right";
      row = (await call("read")).row;
      if (!row) side = "left";
    }
    choice = row?.audio || "";
    active =
      row?.status === "retake"
        ? row.review.view
        : Object.keys(names).find((k) => !row?.views[k]) || "context";
    await draw();
  });
}
