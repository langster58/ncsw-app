import test from "node:test";
import assert from "node:assert/strict";
import {
  mediaId,
  readVideo,
  begin,
  instagramAccount,
  instagramSummary,
} from "./platforms.mjs";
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

test("Unified Login selects the workshop account, not the system user or another asset", async () => {
  const request = async (url, options) => {
    assert.equal(
      new URL(url).pathname,
      "/v27.0/me/assigned_instagram_accounts",
    );
    assert.equal(options.headers.Authorization, "Bearer demo");
    return {
      data: [
        { username: "other", id: "78" },
        { username: "northcoastsoundworks", id: "12" },
      ],
    };
  };
  assert.equal(await instagramAccount("demo", request), "12");
  await assert.rejects(
    instagramAccount("demo", async () => ({
      data: [{ username: "other", id: "12" }],
    })),
  );
});
test("Unified Login uses Instagram asset IDs for media and native IDs for insights", async () => {
  const result = await readVideo(
    "instagram",
    "XX33",
    { accountId: "12", token: "demo" },
    async (url, options) => {
      const u = new URL(url);
      assert.equal(u.hostname, "graph.facebook.com");
      assert.equal(options.headers.Authorization, "Bearer demo");
      if (u.pathname === "/v27.0/12/media")
        return {
          data: [
            { id: "456", permalink: "https://www.instagram.com/reel/XX33/" },
          ],
        };
      assert.equal(u.pathname, "/v27.0/456/insights");
      return {
        data: [
          { name: u.searchParams.get("metric"), values: [{ value: 1000 }] },
        ],
      };
    },
  );
  assert.equal(result.media_key, "instagram:456");
  assert.equal(result.watch_seconds, 1);
  assert.equal(result.views, 1000);
});
test("Account summary distinguishes missing signals and zeros and keeps secrets out of Directus", async () => {
  const request = async (url) => {
    const u = new URL(url);
    assert(!u.searchParams.has("access_token"));
    if (u.pathname.endsWith("/insights")) {
      assert.equal(
        u.searchParams.get("until") - u.searchParams.get("since"),
        86400,
      );
      return {
        data: [
          { name: "reach", total_value: { value: 0 } },
          { name: "views", total_value: { value: 123 } },
        ],
      };
    }
    return { username: "northcoastsoundworks", id: "12", media_count: 0 };
  };
  const account = { accountId: "12", token: "private-demo" };
  const result = await instagramSummary(
    account,
    Date.parse("2026-12-19T01:00:00Z"),
    request,
  );
  assert.equal(result.snapshot_key, "instagram:12:2026-12-18");
  assert.equal(result.reach, 0);
  assert.equal(result.followers, null);
  assert.equal(result.profile_views, null);
  assert.equal(result.views, 123);
  assert(!JSON.stringify(result).includes(account.token));
  await assert.rejects(
    instagramSummary({ ...account, accountId: "99" }, Date.now(), request),
  );
});
