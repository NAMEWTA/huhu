// Admission-only: standard hosted runner, no setup/install/build/verification.
// A pass is an observed resource floor, not approval for a future heavy job.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const GiB = 1024n ** 3n;
const gib = (bytes) => Number(bytes) / Number(GiB);
const read = (file) => fs.readFileSync(file, "utf8").trim();
const admissionError = (reason) => Object.assign(new Error(reason), { admissionReason: reason });
const reason = (error) =>
  error?.admissionReason ??
  (typeof error?.code === "string" && /^[A-Z_0-9]+$/.test(error.code)
    ? error.code
    : Number.isInteger(error?.status)
      ? "native-command-exit-" + error.status
      : "unverified-probe");
const uint = (value) => {
  const text = String(value ?? "");
  if (!/^\d+$/.test(text)) throw admissionError("unverified numeric resource field");
  return BigInt(text);
};
const smaller = (a, b) => (a < b ? a : b);
const nonnegative = (n) => (n < 0n ? 0n : n);
const missing = (error) => error?.code === "ENOENT";
const exists = (file) => {
  try {
    fs.lstatSync(file);
    return true;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
};
const command = (binary, args, env = process.env) =>
  execFileSync(binary, args, { encoding: "utf8", timeout: 45_000, windowsHide: true, env }).trim();

function windows(script, extra = {}) {
  return JSON.parse(
    command(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; " + script],
      {
        ...process.env,
        ...extra,
      },
    ),
  );
}

function procMounts() {
  const decode = (text) => text.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
  return read("/proc/self/mountinfo")
    .split("\n")
    .map((line) => {
      const [before, after] = line.split(" - ");
      const fields = before.split(" ");
      const [type, , options] = after.split(" ");
      return { root: decode(fields[3]), mount: decode(fields[4]), type, options: options.split(",") };
    });
}

function cgroupHierarchy(membership, mounts, type) {
  // A mount exposing only a subtree cannot establish available quota in its
  // hidden parents. Check actual process membership, not a guessed root path.
  if (!membership.startsWith("/") || membership.split("/").includes(".."))
    throw admissionError("invalid cgroup membership path");
  for (const entry of mounts) {
    if (entry.type !== type || entry.root !== "/" || (type === "cgroup" && !entry.options.includes("memory"))) continue;
    const base = fs.realpathSync.native(entry.mount);
    const group = path.resolve(base, "." + membership);
    const relative = path.relative(base, group);
    if (relative === ".." || relative.startsWith("../") || path.isAbsolute(relative)) continue;
    if (!exists(path.join(group, "cgroup.procs"))) continue;
    if (!read(path.join(group, "cgroup.procs")).split(/\s+/u).includes(String(process.pid))) continue;
    const groups = [];
    for (let current = group; ; current = path.dirname(current)) {
      groups.push(current);
      if (current === base) return groups;
      if (path.dirname(current) === current) break;
    }
  }
  throw admissionError("cgroup root or actual membership not fully visible");
}

function linuxMemory() {
  const meminfo = read("/proc/meminfo");
  const field = (key) => uint(new RegExp("^" + key + ":\\s+(\\d+) kB$", "m").exec(meminfo)?.[1]) * 1024n;
  const total = field("MemTotal");
  const host = field("MemAvailable");
  let available = host;
  const samples = [];
  let namespace = { verified: false, status: "unverified" };
  try {
    // Never infer namespace ancestry from a readable mount or host MemAvailable.
    // An inability to compare PID 1 is not a reason to seek elevated access.
    if (exists("/.dockerenv") || exists("/run/.containerenv")) {
      namespace = { verified: false, status: "container marker observed" };
    } else if (fs.readlinkSync("/proc/self/ns/cgroup") !== fs.readlinkSync("/proc/1/ns/cgroup")) {
      namespace = { verified: false, status: "different cgroup namespaces" };
    } else {
      namespace = { verified: true, status: "matching PID 1 cgroup namespace" };
    }
  } catch (error) {
    namespace = { verified: false, status: "namespace comparison unavailable", reason: reason(error) };
  }
  try {
    // Even without a namespace proof, collect independently readable current
    // membership and visible quotas strictly as diagnostic upper bounds.
    const memberships = read("/proc/self/cgroup")
      .split("\n")
      .map((line) => {
        const match = /^(\d+):([^:]*):(.*)$/.exec(line);
        if (!match) throw admissionError("unverified cgroup membership");
        return { id: match[1], controllers: match[2].split(","), group: match[3] };
      });
    const mounts = procMounts();
    const limit = (version, depth, name, raw, usage) => {
      const remaining = raw === "max" ? null : nonnegative(uint(raw) - usage);
      if (remaining !== null) available = smaller(available, remaining);
      samples.push({
        version,
        depth,
        name,
        limitGiB: raw === "max" ? null : gib(uint(raw)),
        usedGiB: gib(usage),
        remainingGiB: remaining === null ? null : gib(remaining),
      });
    };
    for (const membership of memberships) {
      if (membership.id === "0" && membership.controllers[0] === "") {
        const groups = cgroupHierarchy(membership.group, mounts, "cgroup2");
        for (const [depth, group] of groups.entries()) {
          const currentFile = path.join(group, "memory.current");
          const names = ["memory.high", "memory.max"];
          const present = names.map((name) => exists(path.join(group, name)));
          if (!present.some(Boolean)) {
            if (depth === groups.length - 1) {
              // Root cgroup has no memory.high/max; descendants can still have limits.
              samples.push({ version: 2, depth, status: "visible-root-no-limit-files" });
              continue;
            }
            const parentControl = read(path.join(groups[depth + 1], "cgroup.subtree_control")).split(/\s+/u);
            if (parentControl.includes("memory"))
              throw admissionError("enabled cgroup memory controller files missing");
            samples.push({ version: 2, depth, status: "memory-controller-not-enabled-by-visible-parent" });
            continue;
          }
          if (!present.every(Boolean) || !exists(currentFile)) throw admissionError("incomplete cgroup memory limits");
          const usage = uint(read(currentFile));
          for (const name of names) limit(2, depth, name, read(path.join(group, name)), usage);
        }
      } else if (membership.controllers.includes("memory")) {
        const groups = cgroupHierarchy(membership.group, mounts, "cgroup");
        for (const [depth, group] of groups.entries())
          limit(
            1,
            depth,
            "memory.limit_in_bytes",
            read(path.join(group, "memory.limit_in_bytes")),
            uint(read(path.join(group, "memory.usage_in_bytes"))),
          );
      }
    }
    if (!namespace.verified)
      return {
        total,
        available: null,
        detail: {
          source: "Linux MemAvailable; complete cgroup ancestry unverified",
          hostAvailableGiB: gib(host),
          visibleAvailableUpperBoundGiB: gib(available),
          namespace,
          cgroupScope: "unverified beyond visible hierarchy",
          cgroupReason: namespace.reason ?? namespace.status,
          cgroups: samples,
        },
      };
    return {
      total,
      available,
      detail: {
        source: "Linux MemAvailable, finite visible cgroup ancestors",
        hostAvailableGiB: gib(host),
        namespace,
        cgroupScope: samples.length
          ? "verified process membership through mounted hierarchy root"
          : "no memory-controller membership reported",
        cgroups: samples,
      },
    };
  } catch (error) {
    return {
      total,
      available: null,
      detail: {
        source: "Linux MemAvailable; effective cgroup quota unverified",
        hostAvailableGiB: gib(host),
        visibleAvailableUpperBoundGiB: gib(available),
        namespace,
        cgroupScope: "unverified",
        cgroupReason: reason(error),
        cgroups: samples,
      },
    };
  }
}

function memory() {
  if (process.platform === "linux") return linuxMemory();
  if (process.platform === "darwin") {
    const text = command("/usr/bin/vm_stat", []);
    const size = uint(/page size of (\d+) bytes/.exec(text)?.[1]);
    const pages = (name) => uint(new RegExp("^Pages " + name + ":\\s+(\\d+)\\.$", "m").exec(text)?.[1]);
    return {
      total: BigInt(os.totalmem()),
      available: (pages("free") + pages("speculative")) * size,
      detail: {
        source: "macOS vm_stat free + speculative pages (conservative; not Linux MemAvailable)",
        pageSize: Number(size),
      },
    };
  }
  if (process.platform === "win32") {
    const info = windows(
      "$o=Get-CimInstance Win32_OperatingSystem; " +
        "[pscustomobject]@{total=[string]$o.TotalVisibleMemorySize;free=[string]$o.FreePhysicalMemory}|ConvertTo-Json -Compress",
    );
    return {
      total: uint(info.total) * 1024n,
      available: uint(info.free) * 1024n,
      detail: { source: "Windows CIM FreePhysicalMemory / TotalVisibleMemorySize (KiB)" },
    };
  }
  throw admissionError("unsupported host");
}

function nearestDirectory(input) {
  if (!path.isAbsolute(input)) throw admissionError("resource path is not absolute");
  let current = path.normalize(input);
  for (;;) {
    try {
      const real = fs.realpathSync.native(current);
      if (!fs.statSync(real).isDirectory()) throw admissionError("resource path is not a directory");
      return { real, existingAncestor: current !== path.normalize(input) };
    } catch (error) {
      if (!missing(error)) throw error;
      // A broken existing link is not proof of the volume where writes will land.
      if (exists(current)) throw admissionError("unresolved existing resource path");
      const parent = path.dirname(current);
      if (parent === current) throw error;
      current = parent;
    }
  }
}

function resourcePaths() {
  const e = process.env;
  const home = os.homedir();
  const workspace = e.GITHUB_WORKSPACE;
  const actual = [
    ["workspace", workspace],
    ["home", home],
    ["os-temp", os.tmpdir()],
    ["runner-temp", e.RUNNER_TEMP],
    ["runner-tools", e.RUNNER_TOOL_CACHE],
  ];
  if (actual.some(([, value]) => !value)) throw admissionError("required hosted runner path missing");
  for (const name of [
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "TMPDIR",
    "TMP",
    "TEMP",
    "AGENT_TOOLSDIRECTORY",
    "XDG_CACHE_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
    "PNPM_HOME",
    "PNPM_STORE_DIR",
    "PNPM_CACHE_DIR",
    "COREPACK_HOME",
    "npm_config_cache",
    "NPM_CONFIG_CACHE",
    "npm_config_store_dir",
    "NPM_CONFIG_STORE_DIR",
    "ELECTRON_CACHE",
    "ELECTRON_BUILDER_CACHE",
    "PLAYWRIGHT_BROWSERS_PATH",
  ])
    if (e[name])
      actual.push([
        name,
        name === "PLAYWRIGHT_BROWSERS_PATH" && e[name] === "0" ? path.join(workspace, "node_modules") : e[name],
      ]);
  const add = (role, ...parts) => actual.push([role, path.join(...parts)]);
  for (const directory of [
    "node_modules",
    "apps/desktop/out",
    "apps/desktop/release",
    "apps/web/dist",
    "apps/server/out",
    "test-results",
  ])
    add("workspace:" + directory, workspace, directory);
  add("pnpm-volume-local-store", workspace, ".pnpm-store");
  add("pnpm-volume-root-store", path.parse(workspace).root, ".pnpm-store");
  add("npm-default", home, ".npm");
  add("corepack-default", e.XDG_CACHE_HOME || path.join(home, ".cache"), "node", "corepack");
  if (process.platform === "win32") {
    if (!e.LOCALAPPDATA || !e.APPDATA) throw admissionError("Windows application data paths missing");
    for (const name of [
      "pnpm/store",
      "pnpm-cache",
      "npm-cache",
      "ms-playwright",
      "electron/Cache",
      "electron-builder/Cache",
    ])
      add("local-appdata:" + name, e.LOCALAPPDATA, name);
    add("npm-global-default", e.APPDATA, "npm");
  } else {
    const cache = process.platform === "darwin" ? path.join(home, "Library", "Caches") : path.join(home, ".cache");
    for (const name of ["electron", "electron-builder", "ms-playwright", "pnpm"])
      add("cache-default:" + name, cache, name);
    add(
      "pnpm-default-store",
      process.platform === "darwin" ? path.join(home, "Library", "pnpm") : path.join(home, ".local", "share", "pnpm"),
      "store",
    );
    if (e.XDG_CACHE_HOME)
      for (const name of ["electron", "electron-builder", "ms-playwright", "pnpm"])
        add("xdg-cache:" + name, e.XDG_CACHE_HOME, name);
    if (e.XDG_DATA_HOME) add("xdg-pnpm-store", e.XDG_DATA_HOME, "pnpm", "store");
    if (process.platform === "darwin") actual.push(["ci-physical-temp", "/private/tmp"]);
    else
      actual.push(
        ["system-install", "/usr"],
        ["apt-cache", "/var/cache/apt"],
        ["apt-state", "/var/lib/apt"],
        ["system-temp", "/var/tmp"],
      );
  }
  if (e.PNPM_HOME) add("pnpm-home-store", e.PNPM_HOME, "store");
  return actual;
}

function fileUsage(real) {
  const stat = fs.statfsSync(real, { bigint: true });
  const { blocks, bfree, bavail, bsize, files, ffree } = stat;
  if (blocks <= 0n || bsize <= 0n || bfree < 0n || bfree > blocks || bavail < 0n || bavail > bfree)
    throw admissionError("unverified filesystem block counters");
  return {
    free: bavail * bsize,
    used: { n: blocks - bfree, d: blocks },
    inode: files > 0n && ffree >= 0n && ffree <= files ? { n: files - ffree, d: files } : null,
  };
}

const percent = ({ n, d }) => (Number(n) * 100) / Number(d);
const within = ({ n, d }, maximum) => n * 100n <= d * BigInt(maximum);
function volumes() {
  const unverified = [];
  const roles = [];
  for (const [role, input] of resourcePaths()) {
    try {
      roles.push({ role, ...nearestDirectory(input) });
    } catch (error) {
      unverified.push({ roles: [role], reason: reason(error) });
    }
  }
  const unique = [...new Set(roles.map(({ real }) => real))];
  const win = process.platform === "win32";
  let windowsVolumes = [];
  try {
    windowsVolumes = win
      ? windows(
          // A JSON object property preserves the array across Windows
          // PowerShell 5.1 and newer PowerShell enumeration semantics.
          "$request=ConvertFrom-Json -InputObject $env:HUHU_ADMISSION_PATHS; " +
            "$rows=@(foreach($p in $request.paths){if($p -isnot [string] -or !$p){throw 'invalid resource path'};" +
            "$v=@(Get-Volume -FilePath $p);if($v.Count -ne 1){throw 'ambiguous volume'};" +
            "[pscustomobject]@{path=$p;id=[string]$v[0].UniqueId;filesystem=[string]$v[0].FileSystem;" +
            "size=[string]$v[0].Size;remaining=[string]$v[0].SizeRemaining}});ConvertTo-Json -InputObject $rows -Compress",
          { HUHU_ADMISSION_PATHS: JSON.stringify({ paths: unique }) },
        )
      : [];
    if (
      win &&
      (!Array.isArray(windowsVolumes) ||
        windowsVolumes.length !== unique.length ||
        windowsVolumes.some((volume, index) => volume.path !== unique[index]))
    )
      throw admissionError("unverified Windows volume mapping");
  } catch (error) {
    return {
      observed: [],
      unverified: [...unverified, { roles: roles.map(({ role }) => role), reason: reason(error) }],
    };
  }
  const samples = new Map();
  for (const [index, real] of unique.entries()) {
    const aliases = roles.filter((entry) => entry.real === real);
    try {
      const usage = fileUsage(real);
      let id = String(fs.statSync(real, { bigint: true }).dev);
      let fileSystem = "POSIX";
      let nativeUsed = null;
      if (win) {
        const volume = windowsVolumes[index];
        id = volume.id;
        fileSystem = volume.filesystem;
        const size = uint(volume.size),
          remaining = uint(volume.remaining);
        if (!id || !fileSystem || size <= 0n || remaining > size)
          throw admissionError("unverified Windows volume counters");
        usage.free = smaller(usage.free, remaining);
        nativeUsed = { n: size - remaining, d: size };
        if (fileSystem.toUpperCase() === "NTFS") usage.inode = null;
      }
      const inodeNA = win && fileSystem.toUpperCase() === "NTFS";
      const row = {
        resolvedParent: real,
        roles: aliases.map(({ role, existingAncestor }) => ({ role, existingAncestor })),
        freeGiB: gib(usage.free),
        usedPercent: Math.max(percent(usage.used), nativeUsed ? percent(nativeUsed) : 0),
        inode: inodeNA ? "N/A (NTFS)" : usage.inode ? percent(usage.inode) : "unverified",
        qualified:
          usage.free >= 40n * GiB &&
          within(usage.used, 85) &&
          (!nativeUsed || within(nativeUsed, 85)) &&
          (inodeNA || (usage.inode !== null && within(usage.inode, 90))),
      };
      const existing = samples.get(id) ?? { volumeId: id, fileSystem, paths: [] };
      existing.paths.push(row);
      samples.set(id, existing);
    } catch (error) {
      unverified.push({ roles: aliases.map(({ role }) => role), reason: reason(error) });
    }
  }
  // Aliases share a device/volume identity; every observed path must pass
  // (including the worst free/used/quota sample of any alias).
  return {
    observed: [...samples.values()].map((volume) => ({
      ...volume,
      qualified: volume.paths.every((row) => row.qualified),
    })),
    unverified,
  };
}

const e = process.env;
const report = {
  purpose: "admission-only / not CI acceptance",
  snapshotOnly: true,
  at: new Date().toISOString(),
  commit: e.GITHUB_SHA ?? null,
  runner: {
    label: e.HUHU_ADMISSION_RUNNER_LABEL ?? null,
    environment: e.RUNNER_ENVIRONMENT ?? null,
    os: os.platform(),
    arch: os.arch(),
    release: os.release(),
    reportedOS: e.RUNNER_OS ?? null,
    reportedArch: e.RUNNER_ARCH ?? null,
    imageOS: e.ImageOS ?? null,
    imageVersion: e.ImageVersion ?? null,
    node: process.version,
  },
  thresholds: { memoryGiB: 20, eachVolumeFreeGiB: 40, maximumUsedPercent: 85, maximumInodePercent: 90 },
  failures: [],
};
const expected = { "ubuntu-22.04": "linux", "macos-15": "darwin", "windows-2022": "win32" };
const runnerOS = { linux: "Linux", darwin: "macOS", win32: "Windows" };
if (
  e.GITHUB_ACTIONS !== "true" ||
  e.GITHUB_EVENT_NAME !== "push" ||
  e.GITHUB_REF !== "refs/heads/qa/workbench-delivery-w12-admission" ||
  e.RUNNER_ENVIRONMENT !== "github-hosted" ||
  expected[e.HUHU_ADMISSION_RUNNER_LABEL] !== process.platform ||
  runnerOS[process.platform] !== e.RUNNER_OS ||
  e.RUNNER_ARCH?.toLowerCase() !== process.arch ||
  !e.ImageOS ||
  !e.ImageVersion ||
  !/^[a-f0-9]{40}$/.test(e.GITHUB_SHA ?? "")
)
  report.failures.push("unverified hosted admission job/image/architecture");
if (!report.failures.length) {
  try {
    if (
      fs.realpathSync.native(e.GITHUB_WORKSPACE) !== fs.realpathSync.native(process.cwd()) ||
      command("git", ["rev-parse", "--verify", "HEAD"]) !== e.GITHUB_SHA
    )
      throw admissionError("unexpected admission checkout");
  } catch (error) {
    report.failures.push(reason(error));
  }
}
if (!report.failures.length) {
  try {
    const observed = memory();
    const qualified =
      observed.total > 0n &&
      observed.available !== null &&
      observed.available <= observed.total &&
      observed.available >= 20n * GiB;
    report.memory = {
      ...observed.detail,
      totalGiB: gib(observed.total),
      availableGiB: observed.available === null ? null : gib(observed.available),
      qualified,
    };
    if (!qualified) report.failures.push("physical/cgroup memory floor not established");
  } catch (error) {
    report.memory = { qualified: false, status: "unverified", reason: reason(error) };
    report.failures.push("physical memory or complete cgroup hierarchy cannot be verified");
  }
  // Even on a memory failure, measure disk independently for recovery evidence.
  try {
    report.volumes = volumes();
    if (
      report.volumes.unverified.length ||
      !report.volumes.observed.length ||
      report.volumes.observed.some((volume) => !volume.qualified)
    )
      report.failures.push("one or more relevant volume floors not established");
  } catch (error) {
    report.volumes = { qualified: false, status: "unverified", reason: reason(error) };
    report.failures.push("one or more relevant write volumes cannot be verified");
  }
} else {
  report.memory = { qualified: false, status: "not run: admission context or checkout unverified" };
  report.volumes = { qualified: false, status: "not run: admission context or checkout unverified" };
}
report.qualified = report.failures.length === 0;
console.log(JSON.stringify(report, null, 2));
// No later job runs heavy work. Future authorization/reserve calculations,
// resource rechecks and hard stops are independent of this snapshot.
process.exitCode = report.qualified ? 0 : 1;
