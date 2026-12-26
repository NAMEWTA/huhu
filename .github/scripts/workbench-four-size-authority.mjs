import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createReadStream, readFileSync } from "node:fs";
import { lstat, realpath } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

// A11: accepted, 120-column reformat, before owner decomposition. This baseline
// is an immutable Git object, never generated from whichever candidate is being checked.
export const a11Baseline = "66549c7b007c241462b3145a461a84605f4911d0";
const roots = ["apps", "packages", "plugins"];
const hex = /^[a-f0-9]{40}$/;
function git(root, args) {
  return execFileSync("git", ["-C", root, ...args], { maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
}
function verified(root, ref) {
  return git(root, ["rev-parse", "--verify", ref + "^{commit}"])
    .toString()
    .trim();
}
export function fileLimit(file) {
  const p = file.split("/");
  if (
    p.length < 4 ||
    !roots.includes(p[0]) ||
    !p[1] ||
    p[2] !== "src" ||
    p.includes("vendor") ||
    ["ok-globals.css", "themes.generated.css"].includes(p.at(-1))
  )
    return null;
  return file.endsWith(".tsx") ? 450 : file.endsWith(".ts") ? 500 : file.endsWith(".css") ? 400 : null;
}
function inventory(root, revision) {
  const raw = revision
    ? git(root, ["ls-tree", "-rz", revision, "--", ...roots])
    : git(root, ["ls-files", "--stage", "-z", "--", ...roots]);
  const text = raw.toString("utf8");
  if (!Buffer.from(text).equals(raw)) throw new Error("Source-size inventory contains a non-UTF-8 path");
  const out = new Map();
  for (const line of text.split("\0")) {
    if (!line) continue;
    const i = line.indexOf("\t");
    if (i < 0) throw new Error("Malformed Git inventory");
    const file = line.slice(i + 1);
    if (fileLimit(file) === null) continue;
    const parts = line.slice(0, i).split(" ");
    const [mode, oid] = revision ? [parts[0], parts[2]] : parts;
    if (
      !["100644", "100755"].includes(mode) ||
      !hex.test(oid) ||
      (revision ? parts[1] !== "blob" : parts[2] !== "0") ||
      out.has(file)
    )
      throw new Error("Not a single ordinary tracked source: " + file);
    out.set(file, oid);
  }
  return out;
}
function lf(buf, from = 0, to = buf.length) {
  let n = 0;
  for (let i = from; i < to; i++) if (buf[i] === 10) n++;
  return n;
}
// --batch uses one process per revision. Parse by declared byte length (not
// newline splitting); a giant source blob is streamed, never allocated in full.
async function blobSizes(root, oids, cache) {
  const todo = [...new Set(oids)].filter((x) => !cache.has(x));
  if (!todo.length) return;
  const child = spawn("git", ["-C", root, "cat-file", "--batch"], { stdio: ["pipe", "pipe", "pipe"] });
  const end = once(child, "close");
  end.catch(() => {});
  child.stderr.resume();
  child.stdin.on("error", () => {});
  child.stdin.end(todo.join("\n") + "\n");
  let header = "",
    at = 0,
    state = "header",
    left = 0,
    lines = 0;
  try {
    for await (const b of child.stdout) {
      let i = 0;
      while (i < b.length) {
        if (state === "header") {
          const n = b.indexOf(10, i),
            stop = n < 0 ? b.length : n;
          header += b.toString("ascii", i, stop);
          if (header.length > 90) throw new Error("Invalid Git blob header");
          if (n < 0) break;
          const m = /^([0-9a-f]{40}) blob (0|[1-9][0-9]*)$/.exec(header);
          if (!m || m[1] !== todo[at] || !Number.isSafeInteger(Number(m[2])))
            throw new Error("Missing or mismatched Git blob " + todo[at]);
          left = Number(m[2]);
          lines = 0;
          header = "";
          state = left ? "data" : "trailer";
          i = n + 1;
        } else if (state === "data") {
          const stop = Math.min(b.length, i + left);
          lines += lf(b, i, stop);
          left -= stop - i;
          i = stop;
          if (!left) state = "trailer";
        } else {
          if (b[i++] !== 10) throw new Error("Invalid Git blob trailer");
          cache.set(todo[at++], lines);
          state = "header";
        }
      }
    }
    const [code] = await end;
    if (code !== 0 || at !== todo.length || state !== "header" || header)
      throw new Error("Incomplete Git source inventory");
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await end.catch(() => {});
  }
}
export async function snapshot(root, revision, cache = new Map()) {
  const files = inventory(root, revision),
    out = new Map();
  if (revision) {
    await blobSizes(root, files.values(), cache);
    for (const [file, oid] of files) out.set(file, cache.get(oid));
    return out;
  }
  const absolute = await realpath(root);
  for (const file of files.keys()) {
    const full = path.resolve(absolute, file);
    if (!full.startsWith(absolute + path.sep) || !(await lstat(full)).isFile() || (await realpath(full)) !== full)
      throw new Error("Not an ordinary tracked working source: " + file);
    let lines = 0;
    for await (const chunk of createReadStream(full)) lines += lf(chunk);
    out.set(file, lines);
  }
  return out;
}
export function compareSizes(now, initial, prior) {
  if (!prior.length) throw new Error("At least one previous source inventory is required");
  const failures = [];
  for (const [file, lines] of now) {
    const limit = fileLimit(file);
    if (limit === null) continue;
    const max = Math.min(950, ...[initial, ...prior].map((m) => Math.max(limit, m.get(file) ?? 0)));
    if (lines > max) failures.push({ path: file, lines, max, kind: lines > 950 ? "hard-cap" : "ratchet" });
  }
  return failures.sort((a, b) => (a.path > b.path) - (a.path < b.path));
}
function exactBase(root, oid, head) {
  if (!hex.test(oid ?? "") || /^0+$/.test(oid) || verified(root, oid) !== oid)
    throw new Error("A complete, exact prior Git commit is required");
  git(root, ["merge-base", "--is-ancestor", oid, head]);
  return oid;
}
export function selectBase(root, event, payload, head) {
  if (event === "pull_request") return [exactBase(root, payload?.pull_request?.base?.sha, head)];
  if (event === "push") {
    const before = payload?.before;
    if (before === "0".repeat(40)) {
      const mb = git(root, ["merge-base", head, "refs/remotes/origin/main"]).toString().trim();
      if (mb === head) return [exactBase(root, verified(root, head + "^1"), head)];
      return [exactBase(root, mb, head)];
    }
    return [exactBase(root, before, head)];
  }
  if (event !== null && event !== "workflow_dispatch") throw new Error("Unsupported source-size event: " + event);
  return [exactBase(root, verified(root, head + "^1"), head), head];
}
export async function audit(root, { baseline = a11Baseline, prior, tree = null }) {
  const cache = new Map(),
    init = await snapshot(root, baseline, cache),
    previous = [];
  for (const id of new Set(prior)) previous.push(await snapshot(root, id, cache));
  const now = await snapshot(root, tree, cache);
  return {
    files: now.size,
    lf: [...now.values()].reduce((a, b) => a + b, 0),
    failures: compareSizes(now, init, previous),
  };
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const root = process.cwd(),
      head = verified(root, "HEAD"),
      ci = process.env.GITHUB_ACTIONS === "true";
    const event = ci ? process.env.GITHUB_EVENT_NAME : null;
    if (ci && !process.env.GITHUB_EVENT_PATH) throw new Error("Missing source-size event payload");
    git(root, ["merge-base", "--is-ancestor", a11Baseline, head]);
    const prior = selectBase(
      root,
      event,
      ci ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")) : {},
      head,
    );
    const r = await audit(root, { prior, tree: ci ? head : null });
    console.log(
      "Source-size S: " +
        r.files +
        " files, " +
        r.lf +
        " LF; baseline " +
        a11Baseline +
        ", previous " +
        prior.join(","),
    );
    for (const x of r.failures)
      console.error(x.kind + ": " + JSON.stringify(x.path) + " " + x.lines + " > " + x.max + " LF");
    if (r.failures.length) process.exitCode = 1;
  } catch (e) {
    console.error("Source-size check cannot verify its Git/source inputs:", e.message);
    process.exitCode = 1;
  }
}
