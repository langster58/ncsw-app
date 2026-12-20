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
