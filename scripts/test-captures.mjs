import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import lib from "../lib/garage-captures.js";
import { api } from "../../ncsw-studio/marketing.mjs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../../ncsw-studio/", import.meta.url)));
const { capture, studio, options, views } = lib;
let car, id, customer;
const db = api;
try {
  customer = (
    await db("POST", "items/customers?fields=id", {
      first_name: "DisposableCapture",
      last_name: "Test",
      email: randomUUID() + "@example.invalid",
    })
  ).id;
  car = (
    await db("POST", "items/garage_cars?fields=id", { customer, vehicle: 3482 })
  ).id;
  const params = { side: "left", audio: options[0], car };
  let row = await capture(db, customer, { ...params, task: "start" });
  id = row.id;
  assert.ok(id);
  const act = (task, p = {}) =>
    capture(db, customer, {
      ...params,
      task,
      id,
      revision: row.revision,
      ...p,
    });
  assert.ok(
    (await capture(db, customer + 1, { ...params, task: "read" })).error,
  );
  assert.ok((await act("submit", { reuse: true })).error);
  const photo = (
    await sharp({
      create: { width: 720, height: 800, channels: 3, background: "#526679" },
    })
      .withExif({ IFD0: { Artist: "Test" } })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  const pose = { x: 0.4, y: 0.75, size: 0.32, angle: 0 };
  for (const view of views) {
    row = await act("upload", { view, photo, pose });
    assert.ok(row.views?.[view], row.error);
  }
  const read = await act("photo", { view: "context" });
  assert.equal(
    (await sharp(Buffer.from(read.photo, "base64")).metadata()).exif,
    undefined,
  );
  row = await act("submit", { reuse: false });
  assert.equal(row.status, "submitted");
  const shop = async (task, p = {}) => {
    const payload = { task, id, revision: row.revision, ...p };
    if (!process.env.CAPTURE_HOST) return studio(db, payload);
    const origin = process.env.CAPTURE_HOST;
    const r = await fetch(origin + "/studio/capture-review", {
      method: "POST",
      headers: {
        origin,
        "Content-Type": "application/json",
        "sec-fetch-site": "same-origin",
      },
      body: JSON.stringify(payload),
    });
    return r.json();
  };
  assert.ok((await shop("queue")).rows.some((r) => r.id === id));
  assert.equal((await shop("photo", { view: "context" })).photo, read.photo);
  row = await shop("retake", { view: "scale", note: "Check ruler" });
  assert.equal(row.status, "retake");
  assert.ok((await act("submit", { reuse: true })).error);
  row = await act("upload", { view: "scale", photo });
  row = await act("submit", { reuse: true });
  row = await shop("review", {
    identity: true,
    scale: true,
    quality: true,
    mm: 100,
    px: 200,
    span: 150,
    pose,
  });
  assert.equal(row.review.observation.visible_trim_width_mm, 75);
  row = await act("revoke");
  assert.equal(row.reuse, false);
  assert.ok((await act("withdraw")).removed);
  id = null;
  assert.equal((await act("read")).row, null);
  console.log(
    "Live private capture, metadata stripping, ownership, retake, review and withdrawal passed",
  );
} finally {
  if (id) await db("DELETE", "items/garage_captures/" + id);
  if (car) await db("DELETE", "items/garage_cars/" + car);
  if (customer) await db("DELETE", "items/customers/" + customer);
}
