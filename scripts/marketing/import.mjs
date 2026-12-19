import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, stat, rm, rename, writeFile, readFile } from "node:fs/promises";
import {
  channels,
  access,
  root,
  vault,
  readVideo,
  instagramSummary,
  mediaId,
  ImportError,
} from "./platforms.mjs";
const run = promisify(execFile);
const cli = fileURLToPath(new URL("../directus-api.sh", import.meta.url));
async function api(method, path, data) {
  const p = run(
    cli,
    [
      method,
      path,
      "--max-time",
      "25",
      ...(data ? ["--data-binary", "@-"] : []),
    ],
    { maxBuffer: 8e6 },
  );
  if (data) p.child.stdin.end(JSON.stringify(data));
  return JSON.parse((await p).stdout).data;
}
const get = (path) => api("GET", path);
const issue = (e) =>
  e instanceof ImportError
    ? e.message
    : "Unable to save or read Directus. Retry later.";
const latest = (id) =>
  get(
    "/items/publication_metrics?filter[publication][_eq]=" +
      id +
      "&sort=-date_created,-id&limit=1",
  );
const update = (id, fields) =>
  api("PATCH", "/items/social_publications/" + id, fields);
export function snapshot(publication, video, old) {
  if (old?.media_key && old.media_key !== video.media_key)
    throw new ImportError(
      "Post changed. Create a separate publication for this video.",
    );
  const row = { publication, ...video };
  // A missing API value is unknown. Manual spend and any previous observations
  // remain separate records and are resolved independently by Studio.
  for (const k of Object.keys(row)) if (row[k] == null) delete row[k];
  if (
    old?.source === row.source &&
    old?.date_created?.slice(0, 10) === new Date().toISOString().slice(0, 10) &&
    Object.entries(row).every(([k, v]) => String(old[k]) === String(v))
  )
    return null;
  return row;
}
export async function status() {
  const connected = {};
  for (const ch of channels) connected[ch] = Boolean(await vault("get", ch));
  let last = null;
  try {
    last = JSON.parse(await readFile(root + "/last.json", "utf8"));
  } catch {}
  let instagram = null;
  if (connected.instagram) {
    try {
      [instagram] = await get(
        "/items/social_account_metrics?filter[channel][_eq]=instagram&filter[username][_eq]=northcoastsoundworks&sort=-window_end&limit=1&fields=username,window_end,media_count,followers,reach,views,profile_views,accounts_engaged,total_interactions",
      );
    } catch {
      return {
        connected,
        last,
        accountError:
          "Could not load the latest Instagram reading from Directus.",
      };
    }
  }
  return { connected, last, instagram };
}
export async function sync() {
  const lock = root + "/running";
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (
    await stat(lock).then(
      (s) => Date.now() - s.mtimeMs > 3600000,
      () => false,
    )
  )
    await rm(lock, { recursive: true, force: true });
  try {
    await mkdir(lock);
  } catch {
    throw new ImportError("Another import is running.");
  }
  const report = {
    time: new Date().toISOString(),
    published: 0,
    saved: 0,
    unchanged: 0,
    issues: [],
  };
  try {
    if ((await get("/users/me")).status !== "active") throw Error();
    try {
      const account = await vault("get", "instagram");
      if (account?.mode === "unified") {
        const row = await instagramSummary(account);
        const path = "/items/social_account_metrics";
        const [existing] = await get(
          path +
            "?fields=id&filter[snapshot_key][_eq]=" +
            encodeURIComponent(row.snapshot_key) +
            "&limit=1",
        );
        if (existing) await api("PATCH", path + "/" + existing.id, row);
        else await api("POST", path, row);
        report.instagramSaved = true;
      }
    } catch (e) {
      report.issues.push({ channel: "instagram", message: issue(e) });
    }
    const posts = [];
    for (let page = 1; ; page++) {
      const batch = await get(
        "/items/social_publications?filter[status][_eq]=published&fields=id,channel,post_url&sort=id&limit=100&page=" +
          page,
      );
      posts.push(...batch);
      if (batch.length < 100) break;
    }
    report.published = posts.length;
    const seen = new Set();
    for (const p of posts) {
      const analytics_checked = new Date().toISOString();
      try {
        const key = mediaId(p.channel, p.post_url);
        const identity = p.channel + ":" + key;
        if (seen.has(identity))
          throw new ImportError("Duplicate video URL. Resolve in Directus.");
        seen.add(identity);
        const reading = await readVideo(
          p.channel,
          key,
          await access(p.channel),
        );
        const current = await get(
          "/items/social_publications/" + p.id + "?fields=status,post_url",
        );
        if (current.status !== "published" || current.post_url !== p.post_url)
          continue;
        const row = snapshot(p.id, reading, (await latest(p.id))[0]);
        if (row) {
          await api("POST", "/items/publication_metrics", row);
          report.saved++;
        } else report.unchanged++;
        await update(p.id, {
          analytics_checked,
          analytics_synced: analytics_checked,
          analytics_result:
            reading.watch_seconds == null
              ? "Views imported. Watch time unavailable."
              : "Synced",
        });
      } catch (e) {
        const message = issue(e);
        report.issues.push({ id: p.id, channel: p.channel, message });
        await update(p.id, {
          analytics_checked,
          analytics_result: message,
        }).catch(() => {});
      }
    }
  } catch (e) {
    report.issues.push({ message: issue(e) });
  } finally {
    try {
      await writeFile(root + "/pending.json", JSON.stringify(report), {
        mode: 0o600,
      });
      await rename(root + "/pending.json", root + "/last.json");
    } finally {
      await rm(lock, { recursive: true, force: true });
    }
  }
  return report;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const r = await sync();
    console.log(JSON.stringify(r));
    if (r.issues.length) process.exitCode = 1;
  } catch (e) {
    console.error(issue(e));
    process.exitCode = 1;
  }
}
