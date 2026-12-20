const { test } = require("node:test");
const assert = require("node:assert/strict");
const { garageThread, clean } = require("../lib/kit");
const handler = require("../api/advisor");
test("E90 thread ownership, stale saves, restore and deletion", async () => {
  let row;
  const db = async (method, path, body) => {
    if (path.startsWith("items/garage_cars?"))
      return [{ id: 2, customer: 3, vehicle: 3482 }];
    if (method === "GET") return row ? [row] : [];
    if (method === "DELETE") row = null;
    else row = { ...body, id: "private" };
  };
  const request = (task, opts = {}) =>
    garageThread(db, 3, { car: 2, task, ...opts });
  const conversation = {
    turns: [{ question: "My trunk?", answer: "Check fitment." }],
    brief: "Keep luggage room.",
    version: 286,
  };
  assert((await garageThread(db, 4, { task: "load", car: 2 })).error);
  assert((await request("load", { car: 5 })).error);
  const { revision } = await request("save", { revision: null, conversation });
  assert(revision);
  assert((await request("save", { revision: null, conversation })).error);
  assert.deepEqual((await request("load")).conversation, conversation);
  assert((await request("clear", { revision: "stale" })).error);
  await request("clear", { revision });
  assert.equal((await request("load")).conversation, null);
  assert.equal(
    clean({ turns: Array(25).fill(conversation.turns[0]), brief: "" }),
    null,
  );
});
test("rejects invalid origins, transcripts and requests before inference", async () => {
  const res = {
    setHeader() {},
    status(n) {
      this.n = n;
      return this;
    },
    json() {},
  };
  const headers = {
    origin: "https://elsewhere",
    host: "site",
    "content-type": "application/json",
  };
  await handler({ headers, method: "POST" }, res);
  assert.equal(res.n, 403);
  headers.origin = "https://site";
  await handler(
    {
      headers,
      method: "POST",
      body: {
        question: "hi",
        turns: [{ role: "system" }],
        brief: "",
        e90: true,
      },
    },
    res,
  );
  assert.equal(res.n, 400);
});
test("brief preserves owner wording and never cuts a preference in half", () => {
  const { ownerBrief } = require("../lib/kit");
  assert.equal(
    ownerBrief("Two suitcases", "No cutting."),
    "Two suitcases\nNo cutting.",
  );
  assert.equal(
    ownerBrief("a".repeat(590), "Do not cut the car."),
    "a".repeat(590),
  );
});
test("Explorer keeps the Studio reference separate and selects complete alternatives", () => {
  const { menu } = require("../lib/kit-explorer");
  const { referenceId } = require("../public/design-spec");
  const key = "topologies/wideband-ib-front/infinite-baffle";
  assert.deepEqual(referenceId({ key }), { id: 109, temporary: true });
  assert.deepEqual(referenceId({ key, base: 286 }), {
    id: 286,
    temporary: false,
  });
  const map = {
    id: 109,
    temporary: true,
    designs: [
      { id: 109, parts: { front_sub: "1", tweeter: "A" }, price: 100 },
      { id: 287, parts: { front_sub: "2" }, price: 101 },
      { id: 286, parts: { front_sub: "2", tweeter: "A" }, price: 200 },
    ],
  };
  const m = menu(map, 999, "Try V287");
  assert.equal(m.current.id, 109);
  assert.deepEqual(m.options.find((o) => o.id === 287).changes, {
    front_sub: "2",
    tweeter: null,
  });
  assert.deepEqual(m.options.find((o) => o.id === 286).changes, {
    front_sub: "2",
  });
  assert.equal(menu(map, 286, "").reference, 109);
  assert.deepEqual(clean({ version: 286, price: 0, turns: [], brief: "" }), {
    version: 286,
    turns: [],
    brief: "",
  });
});
test("Explicit previews report the catalog delta without model fit claims", () => {
  const { command, respond } = require("../lib/kit-explorer");
  const facts = {
    current: { id: 109, parts: { front_sub: "1 × PRV Audio" } },
    options: [
      { id: 109, changes: {} },
      { id: 286, changes: { front_sub: "2 × PRV Audio" } },
    ],
  };
  const result = command(facts, "Show me two PRV front subs instead of one.");
  assert.equal(result.preview, 286);
  assert.match(result.answer, /amps and DSP stay the same/);
  assert.equal(command(facts, "Don't switch to two front subs"), undefined);
  assert.equal(command(facts, "Try V777").preview, null);
  assert.equal(
    respond(facts, { preview: 286, answer: "shop-verified" }).answer,
    result.answer,
  );
  assert.doesNotMatch(
    respond(facts, { preview: 888, answer: "shop-verified" }).answer,
    /shop-verified/,
  );
});
