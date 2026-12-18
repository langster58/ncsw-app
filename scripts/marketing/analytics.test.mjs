import test from "node:test";
import assert from "node:assert/strict";
import { mediaId, readVideo, begin } from "./platforms.mjs";
import { snapshot } from "./import.mjs";
test("Google and TikTok desktop authorization use different PKCE encodings", () => {
  for (const name of ["youtube", "tiktok"]) {
    const u = new URL(
      begin(
        name,
        "example",
        "hidden-value",
        "http://127.0.0.1:4189/studio/oauth",
      ),
    );
    assert.equal(
      u.searchParams.get("code_challenge").length,
      name === "youtube" ? 43 : 64,
    );
    assert(!u.href.includes("hidden-value"));
  }
});
test("YouTube Shorts and watch URLs identify the same video and convert minutes to seconds", async () => {
  const id = mediaId("youtube", "https://youtu.be/123456789_-?ref=x");
  for (const url of [
    "https://youtube.com/shorts/123456789_-",
    "https://www.youtube.com/watch?v=123456789_-",
  ])
    assert.equal(mediaId("youtube", url), id);
  const r = await readVideo("youtube", id, "dummy", async (u) => {
    assert.equal(new URL(u).searchParams.get("filters"), "video==" + id);
    return {
      columnHeaders: [
        "estimatedMinutesWatched",
        "likes",
        "comments",
        "shares",
        "views",
      ].map((name) => ({ name })),
      rows: [[87, 0, 4, 1, 800]],
    };
  });
  assert.equal(r.watch_seconds, 5220);
  assert.equal(r.views, 800);
  assert.equal(r.likes, 0);
});
test("TikTok preserves large IDs and does not infer watch time", async () => {
  const id = mediaId(
    "tiktok",
    "https://www.tiktok.com/@test/video/1234567890123456789",
  );
  const r = await readVideo("tiktok", id, "dummy", async (u, { body }) => {
    assert.equal(JSON.parse(body).filters.video_ids[0], "1234567890123456789");
    return {
      data: {
        videos: [
          {
            id,
            view_count: 77,
            comment_count: 5,
            like_count: 12,
            share_count: 1,
          },
        ],
      },
    };
  });
  const saved = snapshot("post", r, { watch_seconds: 500, spend: "99.00" });
  assert.equal(saved.views, 77);
  assert(!("watch_seconds" in saved));
  assert(!("spend" in saved));
});
test("Instagram pagination, native media ID, milliseconds and views", async () => {
  const id = mediaId("instagram", "https://www.instagram.com/reel/XX33/");
  const r = await readVideo("instagram", id, "dummy", async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith("me/media"))
      return u.searchParams.has("after")
        ? {
            data: [{ id: "45", permalink: "https://instagram.com/reel/XX33/" }],
          }
        : { data: [], paging: { next: "next", cursors: { after: "abc" } } };
    assert.equal(u.pathname, "/v27.0/45/insights");
    const name = u.searchParams.get("metric");
    return {
      data: [
        {
          name,
          values: [
            { value: name === "ig_reels_video_view_total_time" ? 222000 : 9 },
          ],
        },
      ],
    };
  });
  assert.equal(r.views, 9);
  assert.equal(r.watch_seconds, 222);
  assert.equal(r.saves, 9);
});
test("Facebook Reel plays retain their own definition", async () => {
  const id = mediaId("facebook", "https://facebook.com/reel/454545/");
  const r = await readVideo("facebook", id, "dummy", async (url) => {
    const name = new URL(url).searchParams.get("metric");
    return {
      data: [
        {
          name,
          values: [{ value: name === "fb_reels_total_plays" ? 45 : 92000 }],
        },
      ],
    };
  });
  assert.equal(r.views, 45);
  assert.equal(r.watch_seconds, 92);
  assert.equal(
    snapshot("p", r, {
      ...r,
      publication: "p",
      date_created: new Date().toISOString(),
    }),
    null,
  );
  assert.throws(() => snapshot("p", r, { media_key: "facebook:other" }));
});
test("No data, invalid links and unavailable views cannot produce a snapshot", async () => {
  assert.throws(() =>
    mediaId("youtube", "https://notyoutube.com/shorts/123456789_-"),
  );
  await assert.rejects(
    readVideo("tiktok", "124", "dummy", async () => ({ data: { videos: [] } })),
  );
  await assert.rejects(
    readVideo("youtube", "12345678901", "dummy", async () => ({ rows: [] })),
  );
  await assert.rejects(
    readVideo("facebook", "123", "dummy", async () => {
      throw Error("offline");
    }),
  );
});
