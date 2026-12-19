const test = require("node:test"),
  assert = require("node:assert/strict");
const { publicReel, reference } = require("../../lib/reel-catalog");
const id = "6c923961-fc20-5cc6-b346-cc6c27f4efb7",
  example = "157c31d9-88d4-46b6-b611-cf7f6a34a739";
function post(key) {
  return {
    id: key,
    channel: "instagram",
    instagram_code: "Reel_123",
    published_at: "2026-12-18T23:00:00Z",
    status: "published",
    content: {
      status: "approved",
      example: {
        id: example,
        status: "published",
        title: "Test",
        private_notes: "NEVER",
      },
    },
    tracking_url:
      "https://northcoastsoundworks.com/workshop?post=" +
      key +
      "&utm_source=instagram&utm_medium=organic_social&utm_campaign=" +
      example,
    first_cut_key: "first",
    workshop_edit: { id, example, status: "approved" },
    reel_delivery: { caption: "NEVER" },
  };
}
test("Same build, different publications keep distinct attribution", () => {
  const a = publicReel(post(id)),
    b = publicReel(post(example));
  assert.equal(a.ref, reference(id));
  assert.notEqual(a.href, b.href);
  assert.equal(
    new URL(a.href, "https://northcoastsoundworks.com").searchParams.get(
      "post",
    ),
    id,
  );
  assert(!JSON.stringify(a).includes("NEVER"));
});
test("Suppress paused, private, mismatched or unsafe cards", () => {
  for (const patch of [
    { channel: "youtube" },
    { status: "ready" },
    { status: "paused" },
    { content: { status: "draft" } },
    { workshop_edit: { status: "draft", example } },
    { instagram_code: "../" },
    { tracking_url: post(example).tracking_url },
    { tracking_url: "https://example.invalid" },
  ])
    assert.equal(publicReel({ ...post(id), ...patch }), null);
  const draft = post(id);
  draft.content.example.status = "draft";
  assert.equal(publicReel(draft), null);
});
