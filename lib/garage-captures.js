const views = ["context", "scale", "profile", "sight"];
const table = "items/garage_captures";
const fields =
  "id,garage_car,vehicle,audio,side,protocol,status,revision,views,reuse,submitted,review,updated";
const options = [
  "e7c5e6c4-36c7-4d18-a62e-76343b91ff94",
  "8429e359-a707-44ed-8327-447b1690009e",
];
const eq = (_eq) => ({ _eq });
const fail = (error = "Open the latest capture and try again.") => ({ error });
const now = () => new Date().toISOString();
const pose = (p) =>
  p &&
  [p.x, p.y, p.size, p.angle].every(Number.isFinite) &&
  p.x >= 0 &&
  p.x <= 1 &&
  p.y >= 0 &&
  p.y <= 1 &&
  p.size >= 0.08 &&
  p.size <= 0.75 &&
  Math.abs(p.angle) <= 45
    ? { x: p.x, y: p.y, size: p.size, angle: p.angle }
    : null;
const query = (fields, filter) =>
  table +
  "?" +
  new URLSearchParams({
    fields,
    filter: JSON.stringify(filter),
    sort: "-updated",
    limit: 100,
  });
async function jpeg(raw) {
  if (
    typeof raw !== "string" ||
    raw.length > 2100000 ||
    !raw.startsWith("/9j/")
  )
    return null;
  const sharp = require("sharp");
  try {
    const input = sharp(Buffer.from(raw, "base64"), {
      limitInputPixels: 5000000,
      failOn: "warning",
    });
    const meta = await input.metadata();
    if (meta.format !== "jpeg" || Math.min(meta.width, meta.height) < 320)
      return null;
    for (const width of [1800, 1350, 1000]) {
      const { data, info } = await input
        .clone()
        .rotate()
        .resize(width, width, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 84 })
        .toBuffer({ resolveWithObject: true });
      if (data.length < 620000)
        return {
          photo: data.toString("base64"),
          width: info.width,
          height: info.height,
        };
    }
  } catch {}
  return null;
}
async function change(db, row, patch) {
  const result = await db("PATCH", table + "?fields=" + fields, {
    query: { filter: { id: eq(row.id), revision: eq(row.revision) } },
    data: { ...patch, updated: now(), revision: row.revision + 1 },
  });
  return result?.[0] || fail();
}
async function capture(db, customer, a) {
  if (
    !Number.isSafeInteger(customer) ||
    customer <= 0 ||
    !Number.isSafeInteger(a?.car) ||
    a.car <= 0 ||
    !["left", "right"].includes(a.side)
  )
    return fail();
  const filter = { customer: eq(customer), vehicle: eq(3482) };
  const cars = await db(
    "GET",
    "items/garage_cars?fields=id&filter=" +
      encodeURIComponent(JSON.stringify({ ...filter, id: eq(a.car) })),
  );
  if (cars[0]?.id !== a.car) return fail();
  const scope = { ...filter, garage_car: eq(a.car), side: eq(a.side) };
  const [row] = await db("GET", query(fields, scope));
  if (a.task === "read") return { row: row || null };
  if (
    a.task === "start" &&
    !row &&
    (options.includes(a.audio) || a.audio === null)
  ) {
    return db("POST", table + "?fields=" + fields, {
      customer,
      garage_car: a.car,
      vehicle: 3482,
      audio: a.audio,
      protocol: "E90-A01",
      side: a.side,
      status: "draft",
      views: {},
      reuse: false,
      revision: 1,
      updated: now(),
      slot: [customer, a.car, a.side].join(":"),
    });
  }
  if (!row || row.id !== a.id || row.revision !== a.revision) return fail();
  if (a.task === "withdraw") {
    await db("DELETE", table + "/" + row.id);
    return { removed: true };
  }
  if (a.task === "revoke") return change(db, row, { reuse: false });
  if (a.task === "photo" && views.includes(a.view) && row.views[a.view]) {
    const k = a.view + "_photo";
    const [item] = await db(
      "GET",
      query(k, { ...scope, id: eq(row.id), revision: eq(row.revision) }),
    );
    return item ? { photo: item[k] } : fail();
  }
  if (!["draft", "retake"].includes(row.status)) return fail();
  if (a.task === "upload" && views.includes(a.view)) {
    const image = await jpeg(a.photo);
    if (!image)
      return fail(
        "Use a clear JPEG photo with at least 320 pixels on each side.",
      );
    const { photo, width, height } = image;
    const item = { width, height, at: now(), revision: row.revision + 1 };
    if (a.view === "context") {
      item.pose = pose(a.pose);
      if (!item.pose) return fail("Mark the foot of the mount first.");
    }
    return change(db, row, {
      [a.view + "_photo"]: photo,
      views: { ...row.views, [a.view]: item },
    });
  }
  if (
    a.task === "submit" &&
    views.every((k) => row.views[k]) &&
    typeof a.reuse === "boolean" &&
    options.includes(a.audio)
  ) {
    if (
      row.status === "retake" &&
      row.views[row.review.view].revision <= row.review.revision
    )
      return fail("Replace the requested view before resubmitting.");
    return change(db, row, {
      status: "submitted",
      audio: a.audio,
      reuse: a.reuse,
      submitted: now(),
      review: null,
    });
  }
  return fail("Confirm your audio option and upload all four views.");
}
async function studio(db, a) {
  if (a.task === "queue")
    return {
      rows: await db(
        "GET",
        query(fields, { status: { _in: ["submitted", "retake", "reviewed"] } }),
      ),
    };
  if (!/^[a-f0-9-]{36}$/.test(a.id)) return fail();
  const k = views.includes(a.view) ? a.view + "_photo" : null;
  const [r] = await db(
    "GET",
    query(fields + ",customer" + (a.task === "photo" && k ? "," + k : ""), {
      id: eq(a.id),
      revision: eq(a.revision),
      status: { _in: ["submitted", "reviewed"] },
    }),
  );
  if (!r) return fail();
  const [car] = await db(
    "GET",
    "items/garage_cars?fields=id&filter=" +
      encodeURIComponent(
        JSON.stringify({
          customer: eq(r.customer),
          vehicle: eq(3482),
          id: eq(r.garage_car),
        }),
      ),
  );
  if (!car) return fail();
  if (a.task === "photo" && k) return { photo: r[k] };
  const note = typeof a.note === "string" ? a.note.trim().slice(0, 500) : "";
  const review = { at: now(), revision: r.revision, note };
  if (a.task === "retake" && k && note)
    return change(db, r, {
      status: "retake",
      review: { ...review, view: a.view },
    });
  if (
    a.task === "review" &&
    a.identity === true &&
    a.scale === true &&
    a.quality === true &&
    pose(a.pose)
  ) {
    const { mm, px, span } = a,
      limit = Math.hypot(r.views.scale.width, r.views.scale.height);
    if (
      ![mm, px, span].every((n) => Number.isFinite(n) && n > 0) ||
      mm > 1000 ||
      Math.max(px, span) > limit ||
      px < 10 ||
      span < 10 ||
      (mm * span) / px > 500
    )
      return fail("Check scale readings.");
    return change(db, r, {
      status: "reviewed",
      review: {
        ...review,
        pose: pose(a.pose),
        checks: ["identity", "scale", "quality"],
        observation: {
          method: "planar ratio",
          landmark: "50 mm above dash seam",
          mm,
          px,
          span,
          visible_trim_width_mm: Math.round(((mm * span) / px) * 10) / 10,
          verified: false,
        },
      },
    });
  }
  return fail(
    "Complete review checks or specify a view and retake instructions.",
  );
}
module.exports = { capture, studio, views, options, pose };
