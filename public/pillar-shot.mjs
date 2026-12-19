export const names = {
  context: "Dash corner",
  scale: "Trim & ruler",
  profile: "Side profile",
  sight: "Driver’s view",
};
export const audio = [
  "e7c5e6c4-36c7-4d18-a62e-76343b91ff94",
  "8429e359-a707-44ed-8327-447b1690009e",
];
export const src = (photo) => "data:image/jpeg;base64," + photo;
export function el(parent, tag, text) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  parent.append(n);
  return n;
}
export async function image(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
// The saved foot point is relative to the upright, uncropped context frame.
export async function portrait(root, photo, initial, side, editable = false) {
  const [scene, pod] = await Promise.all([
    image(src(photo)),
    image(new URL("./images/installs/a03-concept.webp", import.meta.url)),
  ]);
  const pose = { ...initial };
  const canvas = el(root, "canvas");
  canvas.setAttribute(
    "aria-label",
    "Concept rendering of a wideband post mount in your car",
  );
  canvas.style.cssText =
    "display:block;width:100%;border-radius:16px;max-width:680px;margin:auto";
  const c = canvas.getContext("2d"),
    w = scene.width,
    h = scene.height;
  let original = false;
  function render() {
    const x = pose.x * w,
      y = pose.y * h,
      H = Math.min(w, h) * pose.size;
    const extent = editable ? Math.max(w, h) : Math.min(w, h, H * 2.35);
    const ox = editable
      ? 0
      : Math.max(0, Math.min(w - extent, x - extent * 0.5));
    const oy = editable
      ? 0
      : Math.max(0, Math.min(h - extent, y - extent * 0.68));
    canvas.width = editable ? w : extent;
    canvas.height = editable ? h : extent;
    c.translate(-ox, -oy);
    c.drawImage(scene, 0, 0);
    if (original) return;
    c.save();
    c.translate(x, y);
    c.scale(side === "right" ? -1 : 1, 1);
    c.rotate((pose.angle * Math.PI) / 180);
    const shadow = c.createRadialGradient(0, 0, 0, 0, 0, H * 0.33);
    shadow.addColorStop(0, "#000c");
    shadow.addColorStop(1, "#0000");
    c.save();
    c.scale(1, 0.23);
    c.fillStyle = shadow;
    c.fillRect(-H, -H, H * 2, H * 2);
    c.restore();
    c.shadowColor = "#0007";
    c.shadowOffsetX = -H * 0.035;
    c.shadowOffsetY = H * 0.025;
    c.shadowBlur = H * 0.045;
    c.drawImage(pod, -H / 3, -H, (H * 2) / 3, H);
    c.restore();
    if (!editable) {
      const fade = c.createLinearGradient(0, oy + extent * 0.8, 0, oy + extent);
      fade.addColorStop(0, "#0000");
      fade.addColorStop(1, "#000a");
      c.fillStyle = fade;
      c.fillRect(ox, oy, extent, extent);
      c.fillStyle = "white";
      c.font = "600 " + extent * 0.027 + "px system-ui";
      c.fillText(
        "NCSW     /     STACK FAB     •     CONCEPT",
        ox + extent * 0.05,
        oy + extent * 0.94,
      );
    }
  }
  render();
  if (editable) {
    el(
      root,
      "p",
      "Tap where the post meets the dash. Adjust the concept to match the camera angle.",
    );
    canvas.style.cursor = "crosshair";
    canvas.onclick = (e) => {
      const b = canvas.getBoundingClientRect();
      pose.x = (e.clientX - b.left) / b.width;
      pose.y = (e.clientY - b.top) / b.height;
      render();
    };
    for (const [key, title, min, max, step] of [
      ["size", "Size", 0.08, 0.75, 0.01],
      ["angle", "Tilt", -45, 45, 1],
    ]) {
      const label = el(root, "label", title);
      const s = el(label, "input");
      Object.assign(s, { type: "range", min, max, step, value: pose[key] });
      s.style.cssText = "width:100%;display:block;min-height:38px";
      s.oninput = () => {
        pose[key] = +s.value;
        render();
      };
    }
  } else {
    const toggle = el(root, "button", "See original photo");
    toggle.onclick = () => {
      original = !original;
      toggle.textContent = original ? "See concept" : "See original photo";
      render();
    };
  }
  return pose;
}
