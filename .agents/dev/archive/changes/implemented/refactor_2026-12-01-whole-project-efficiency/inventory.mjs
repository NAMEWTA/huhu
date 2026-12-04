import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../../..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const revision = git("rev-parse", "--verify", (process.argv[2] ?? "1646a500") + "^{commit}").trim();
const groups = {};
const plugins = {};
for (const row of git("ls-tree", "-lr", "-z", revision).split("\0").filter(Boolean)) {
  const [header, file] = row.split("\t");
  const [top, child] = file.split("/");
  const area = ["apps", "packages", "plugins", "native", "vendor", "examples"].includes(top) ? `${top}/${child}` : top;
  const group = groups[area] ??= { files: 0, bytes: 0 };
  group.files++;
  group.bytes += Number(header.trim().split(/\s+/).at(-1)) || 0;
  if (/^plugins\/[^/]+\/huhu-plugin\.json$/.test(file)) {
    const m = JSON.parse(git("show", `${revision}:${file}`));
    plugins[m.id] = { activation: m.activation, dependsOn: m.dependsOn ?? [], optionalDeps: m.optionalDeps ?? [], permissions: m.permissions ?? [], capabilities: m.contributes.capabilities };
  }
}
// These are audit leads. An AST alias, a native timeout, or an event-derived deadline needs a caller trace.
const runtime = [":(glob)apps/*/src/**", ":(glob)packages/*/src/**", ":(glob)plugins/*/src/**", "native", ":(exclude,glob)**/vendor/**", ":(exclude,glob)**/*.test.*"];
function matches(pattern) {
  try {
    return git("grep", "-n", "-I", "-E", pattern, revision, "--", ...runtime).trimEnd().split("\n").map((row) => row.slice(revision.length + 1));
  } catch (error) {
    if (error.status === 1) return [];
    throw error;
  }
}
const timers = matches("\\b(setInterval|setTimeout|new Cron|AfterFunc|NewTicker|WithTimeout)\\b");
const relatedTiming = {
  abortDeadline: matches("AbortSignal\\.timeout\\("),
  queryRefreshAndRetention: matches("\\b(refetchInterval|staleTime|gcTime|retryDelay)\\b"),
  animationAndIdle: matches("\\b(requestAnimationFrame|requestIdleCallback)\\("),
  queuedCallbacks: matches("\\b(setImmediate|queueMicrotask)\\("),
};
const planSources = matches("provide\\(periodicPlanSourceService");
const notesCalls = matches("(notes|archives|knowledge|wiki)\\.(read|create|save|attach|search|recall)");

function buildFiles(dir) {
  const entries = new Map();
  function walk(relative) {
    for (const item of readdirSync(path.join(dir, relative), { withFileTypes: true })) {
      const key = path.posix.join(relative, item.name);
      if (item.isDirectory()) walk(key);
      else if (item.isFile()) {
        const data = readFileSync(path.join(dir, key));
        entries.set(key, { bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") });
      }
    }
  }
  walk("");
  return entries;
}
const out = path.join(root, "apps/desktop/out");
let build;
if (["build-info.json", "renderer", "web"].every((key) => existsSync(path.join(out, key)))) {
  const desktop = buildFiles(path.join(out, "renderer"));
  const web = buildFiles(path.join(out, "web"));
  const same = [...web].filter(([key, data]) => desktop.get(key)?.sha256 === data.sha256);
  const sum = (files) => [...files].reduce((n, [, item]) => n + item.bytes, 0);
  build = { identity: JSON.parse(readFileSync(path.join(out, "build-info.json"), "utf8")), rendererBytes: sum(desktop), webBytes: sum(web), samePathFiles: same.length, samePathBytes: sum(same), samePaths: same.map(([key]) => key) };
}
console.log(JSON.stringify({ revision, groups, plugins, timers, relatedTiming, planSources, notesCalls, build }, null, 2));
