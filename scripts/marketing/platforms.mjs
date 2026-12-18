import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { randomBytes, createHash } from "node:crypto";
const run = promisify(execFile);
export const root = homedir() + "/Library/Application Support/NCSW Analytics";
export const channels = ["instagram", "facebook", "youtube", "tiktok"];
export class ImportError extends Error {}
const fail = (message) => {
  throw new ImportError(message);
};
export async function vault(action, channel, record) {
  if (!channels.includes(channel)) fail("Unknown channel");
  try {
    const job = run(root + "/vault", [action, channel], { timeout: 15000 });
    if (record) job.child.stdin.end(JSON.stringify(record));
    const { stdout } = await job;
    return stdout ? JSON.parse(stdout) : null;
  } catch (e) {
    if (e.code === 3) return null;
    fail("Unlock the Mac login keychain or reinstall the vault helper.");
  }
}
export async function http(url, options = {}) {
  let r, j;
  try {
    r = await fetch(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    j = await r.json();
  } catch {
    fail("Platform unavailable. Retry later.");
  }
  if (r.status === 429) fail("Platform rate limit. Retry later.");
  if ([401, 403].includes(r.status) || j.error?.code === 190)
    fail("Check account authorization and read permissions.");
  if (!r.ok || (j.error && j.error.code !== "ok"))
    fail(
      "Platform rejected the request. Check the account, URL and permissions.",
    );
  return j;
}
const oauth = {
  youtube: [
    "https://accounts.google.com/o/oauth2/v2/auth",
    "https://oauth2.googleapis.com/token",
    "client_id",
    "https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly",
  ],
  tiktok: [
    "https://www.tiktok.com/v2/auth/authorize/",
    "https://open.tiktokapis.com/v2/oauth/token/",
    "client_key",
    "video.list",
  ],
};
const pending = new Map();
export function begin(channel, client, secret, callback) {
  if (!["youtube", "tiktok"].includes(channel) || !client || !secret)
    fail("Client ID and secret required.");
  const [base, , key, scope] = oauth[channel];
  const state = randomBytes(32).toString("hex"),
    verifier = randomBytes(48).toString("base64url");
  const code_challenge = createHash("sha256")
    .update(verifier)
    .digest(channel === "tiktok" ? "hex" : "base64url");
  const q = new URLSearchParams({
    [key]: client,
    redirect_uri: callback,
    response_type: "code",
    scope,
    state,
    code_challenge,
    code_challenge_method: "S256",
  });
  if (channel === "youtube") {
    q.set("access_type", "offline");
    q.set("prompt", "consent");
  }
  pending.set(state, {
    channel,
    client,
    secret,
    callback,
    verifier,
    expires: Date.now() + 600000,
  });
  setTimeout(() => pending.delete(state), 600000).unref();
  return base + "?" + q;
}
async function exchange(a, grant) {
  const [, url, key] = oauth[a.channel];
  const j = await http(url, {
    method: "POST",
    body: new URLSearchParams({
      [key]: a.client,
      client_secret: a.secret,
      ...grant,
    }),
  });
  if (!j.access_token || !(j.refresh_token || a.refresh))
    fail("Authorize offline read access.");
  const next = {
    channel: a.channel,
    client: a.client,
    secret: a.secret,
    token: j.access_token,
    refresh: j.refresh_token || a.refresh,
    expires: Date.now() + Number(j.expires_in || 3600) * 1000,
  };
  await vault("put", a.channel, next);
  return next;
}
export async function finish(state, code) {
  const a = pending.get(state);
  pending.delete(state);
  if (!a || !code || a.expires < Date.now())
    fail("Authorization cancelled or expired.");
  await exchange(a, {
    grant_type: "authorization_code",
    redirect_uri: a.callback,
    code_verifier: a.verifier,
    code,
  });
}
const graph = {
  instagram: "https://graph.instagram.com/v27.0/",
  facebook: "https://graph.facebook.com/v27.0/",
};
const auth = (token) => ({ headers: { Authorization: "Bearer " + token } });
export async function connectMeta(channel, token) {
  if (!["instagram", "facebook"].includes(channel) || !token)
    fail("A platform token is required.");
  const j = await http(
    graph[channel] +
      "me?fields=" +
      (channel === "instagram" ? "user_id,username" : "id,category"),
    auth(token),
  );
  if (
    (channel === "facebook" && !j.category) ||
    (channel === "instagram" && !j.user_id)
  )
    fail("Use a Page or Instagram Professional account.");
  await vault("put", channel, { channel, token, issued: Date.now() });
}
export async function access(channel) {
  const a = await vault("get", channel);
  if (!a) fail("Connect this channel in Studio.");
  if (a.refresh && a.expires < Date.now() + 600000)
    return (
      await exchange(a, {
        grant_type: "refresh_token",
        refresh_token: a.refresh,
      })
    ).token;
  if (channel === "instagram" && Date.now() - a.issued > 30 * 86400000) {
    const j = await http(
      "https://graph.instagram.com/refresh_access_token?" +
        new URLSearchParams({
          grant_type: "ig_refresh_token",
          access_token: a.token,
        }),
    );
    if (!j.access_token) fail("Renew Instagram access.");
    await vault("put", channel, {
      channel,
      token: j.access_token,
      issued: Date.now(),
    });
    return j.access_token;
  }
  return a.token;
}
export function mediaId(channel, url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    fail("Supply the full video URL.");
  }
  const is = (d) => u.hostname === d || u.hostname.endsWith("." + d);
  const parts = u.pathname.split("/").filter(Boolean);
  let id;
  if (u.protocol === "https:" && !u.username && !u.password) {
    if (channel === "youtube") {
      if (is("youtu.be")) id = parts[0];
      else if (is("youtube.com"))
        id =
          parts[0] === "watch"
            ? u.searchParams.get("v")
            : ["shorts", "live", "embed"].includes(parts[0])
              ? parts[1]
              : null;
      if (/^[\w-]{11}$/.test(id || "")) return id;
    }
    if (channel === "instagram" && is("instagram.com")) {
      id = u.pathname.match(/\/(?:p|reels?)\/([\w-]+)(?:\/|$)/)?.[1];
      if (id) return id;
    }
    if (channel === "facebook" && is("facebook.com"))
      id =
        u.pathname.match(/\/(?:reels?|videos)\/(\d+)/)?.[1] ||
        u.searchParams.get("v");
    if (channel === "tiktok" && is("tiktok.com"))
      id = u.pathname.match(/\/video\/(\d+)/)?.[1];
    if (/^\d+$/.test(id || "")) return id;
  }
  fail("Use the full public video URL, not a shortened share link.");
}
function count(v) {
  if (v == null || v === "" || typeof v === "boolean") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n))
    ? Math.round(n)
    : null;
}
function metric(data, key) {
  const m = data?.find((v) => v.name === key);
  return count(m?.values?.[0]?.value ?? m?.total_value?.value);
}
export async function readVideo(channel, id, token, request = http) {
  const get = (base, params) =>
    request(base + "?" + new URLSearchParams(params), auth(token));
  let r = {};
  if (channel === "youtube") {
    const report = await get(
      "https://youtubeanalytics.googleapis.com/v2/reports",
      {
        ids: "channel==MINE",
        startDate: "2005-01-01",
        endDate: new Date().toISOString().slice(0, 10),
        filters: "video==" + id,
        metrics: "views,estimatedMinutesWatched,likes,comments,shares",
      },
    );
    const values = report.rows?.[0];
    if (!values)
      fail(
        "No channel data yet. Check ownership or retry after reporting catches up.",
      );
    const obj = Object.fromEntries(
      report.columnHeaders.map((c, i) => [c.name, count(values[i])]),
    );
    r = {
      views: obj.views,
      view_metric: "views",
      watch_seconds:
        obj.estimatedMinutesWatched == null
          ? null
          : obj.estimatedMinutesWatched * 60,
      likes: obj.likes,
      comments: obj.comments,
      shares: obj.shares,
    };
  } else if (channel === "tiktok") {
    const j = await request(
      "https://open.tiktokapis.com/v2/video/query/?fields=id,view_count,like_count,comment_count,share_count",
      {
        method: "POST",
        headers: { ...auth(token).headers, "Content-Type": "application/json" },
        body: JSON.stringify({ filters: { video_ids: [id] } }),
      },
    );
    const v = j.data?.videos?.find((v) => v.id === id);
    r = {
      views: count(v?.view_count),
      view_metric: "view_count",
      likes: count(v?.like_count),
      comments: count(v?.comment_count),
      shares: count(v?.share_count),
    };
  } else if (channel === "instagram" || channel === "facebook") {
    const ig = channel === "instagram";
    if (ig) {
      let match, after;
      for (let page = 0; page < 30; page++) {
        const j = await get(graph.instagram + "me/media", {
          fields: "id,permalink",
          limit: "100",
          ...(after ? { after } : {}),
        });
        match = j.data?.find((m) => {
          try {
            return mediaId("instagram", m.permalink) === id;
          } catch {
            return false;
          }
        });
        if (match || !j.paging?.next || !j.paging?.cursors?.after) break;
        after = j.paging.cursors.after;
      }
      if (!/^\d+$/.test(match?.id || ""))
        fail("Video not found in the connected Instagram account.");
      id = match.id;
    }
    const url = graph[channel] + id + (ig ? "/insights" : "/video_insights");
    const key = ig ? "views" : "fb_reels_total_plays";
    const watched = ig
      ? "ig_reels_video_view_total_time"
      : "total_video_view_total_time";
    const data = (await get(url, { metric: key })).data;
    r = { views: metric(data, key), view_metric: key };
    for (const [name, field] of [
      [watched, "watch_seconds"],
      ...(ig
        ? [
            ["likes", "likes"],
            ["comments", "comments"],
            ["shares", "shares"],
            ["saved", "saves"],
          ]
        : []),
    ]) {
      try {
        const v = metric((await get(url, { metric: name })).data, name);
        if (v != null)
          r[field] = field === "watch_seconds" ? Math.round(v / 1000) : v;
      } catch (e) {
        if (!e.message.startsWith("Platform rejected")) throw e;
      }
    }
  }
  if (r.views == null)
    fail("No view count returned. Check media ownership and permissions.");
  return { ...r, media_key: channel + ":" + id, source: channel };
}
