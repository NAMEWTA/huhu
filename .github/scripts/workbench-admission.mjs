// Admission-only: standard hosted runner, no setup/install/build/verification.
// A pass is an observed resource floor, not approval for a future heavy job.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const GiB = 1024n ** 3n;
const gib = (bytes) => Number(bytes) / Number(GiB);
const read = (file) => fs.readFileSync(file, "utf8").trim();
const admissionError = (reason) => Object.assign(new Error(reason), { admissionReason: reason });
export const reason = (error) =>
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
const command = (binary, args, env = process.env, timeout = 45_000) =>
  execFileSync(binary, args, { encoding: "utf8", timeout, windowsHide: true, env }).trim();

function windows(script, extra = {}, timeout = 45_000) {
  return JSON.parse(
    command(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "$ErrorActionPreference='Stop'; " + script],
      {
        ...process.env,
        ...extra,
      },
      timeout,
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

// Verified Linux 6.8 Azure hosted-runner kernel: the init namespace has a reserved
// inode; new namespaces allocate only above it. This is an independent READ of
// our own kernel namespace, not a workaround for denied /proc/1/ns access.
// https://github.com/torvalds/linux/blob/v6.8/include/linux/proc_ns.h
// https://github.com/torvalds/linux/blob/v6.8/fs/proc/generic.c
// https://github.com/torvalds/linux/blob/v6.8/kernel/cgroup/namespace.c
// https://docs.kernel.org/6.8/admin-guide/cgroup-v2.html#the-root-and-views
function verifiedInitialCgroupNamespace() {
  const self = "/proc/self/ns/cgroup";
  if (!/^6\.8\.0-\d+-azure$/.test(os.release()))
    return { verified: false, status: "kernel outside reviewed Azure 6.8 source" };
  if (exists("/.dockerenv") || exists("/run/.containerenv"))
    return { verified: false, status: "container marker observed" };
  const link = fs.readlinkSync(self);
  const inode = fs.statSync(self, { bigint: true }).ino;
  const nsfs = fs.statfsSync(self, { bigint: true }).type;
  const procfs = fs.statfsSync("/proc/self", { bigint: true }).type;
  const verified =
    link === "cgroup:[4026531835]" && inode === 0xeffffffbn && nsfs === 0x6e736673n && procfs === 0x9fa0n;
  let pid1Membership = "readable";
  try {
    read("/proc/1/cgroup");
  } catch (error) {
    pid1Membership = reason(error);
  }
  return {
    verified,
    status: verified ? "native reserved initial cgroup namespace (Linux 6.8)" : "native initial namespace unproven",
    link,
    inode: String(inode),
    nativeNamespaceFs: nsfs.toString(16),
    nativeProcFs: procfs.toString(16),
    pid1Membership,
  };
}

function linuxMemory(platformProbe = false) {
  const meminfo = read("/proc/meminfo");
  const field = (key) => uint(new RegExp("^" + key + ":\\s+(\\d+) kB$", "m").exec(meminfo)?.[1]) * 1024n;
  const total = field("MemTotal");
  const host = field("MemAvailable");
  let available = host;
  const samples = [];
  const oomCounters = {};
  let namespace = { verified: false, status: "unverified" };
  try {
    // Never infer namespace ancestry from a readable mount or host MemAvailable.
    // An inability to compare PID 1 is not a reason to seek elevated access.
    if (platformProbe) {
      namespace = verifiedInitialCgroupNamespace();
    } else if (exists("/.dockerenv") || exists("/run/.containerenv")) {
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
          if (platformProbe && exists(path.join(group, "memory.events"))) {
            const events = read(path.join(group, "memory.events"));
            for (const key of ["oom", "oom_kill"]) {
              const count = uint(new RegExp("^" + key + " (\\d+)$", "m").exec(events)?.[1]);
              oomCounters[`${depth}:${key}`] = String(count);
            }
          }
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
          if (platformProbe && !(depth + ":oom_kill" in oomCounters))
            throw admissionError("cgroup OOM counter missing");
          const usage = uint(read(currentFile));
          for (const name of names) limit(2, depth, name, read(path.join(group, name)), usage);
        }
      } else if (membership.controllers.includes("memory")) {
        if (platformProbe) throw admissionError("v1 OOM monitoring not qualified for the platform probe");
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
    if (platformProbe) {
      oomCounters.host = String(uint(/^oom_kill (\d+)$/m.exec(read("/proc/vmstat"))?.[1]));
      if (!memberships.some(({ id, controllers }) => id === "0" && controllers[0] === ""))
        throw admissionError("unified v2 memory hierarchy not established");
    }
    return {
      total,
      available,
      oomCounters,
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

function memory(platformProbe = false) {
  if (process.platform === "linux") return linuxMemory(platformProbe);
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
    "apps/cli/dist",
    "apps/desktop/out",
    "apps/desktop/dist",
    "apps/desktop/release",
    "apps/web/dist",
    "apps/web/out",
    "apps/server/out",
    "apps/server/dist",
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
  if (e.HUHU_QA_PRODUCT_DIR) {
    actual.push(["probe-product-worktree", e.HUHU_QA_PRODUCT_DIR]);
    add("probe-product-dependencies", e.HUHU_QA_PRODUCT_DIR, "node_modules");
    for (const directory of ["apps/cli/dist","apps/desktop/out","apps/web/dist","test-results"]) add("probe-product:"+directory,e.HUHU_QA_PRODUCT_DIR,directory);
    if (process.platform === "linux") actual.push(["native-ipc-temp", "/tmp"]);
  }
  if (e.HUHU_QA_SCRATCH_DIR) actual.push(["probe-private-fixtures", e.HUHU_QA_SCRATCH_DIR]);
  if (e.HUHU_QA_PNPM_STORE_PATH) actual.push(["pnpm-actual-store", e.HUHU_QA_PNPM_STORE_PATH]);
  if (e.HUHU_QA_REPORT_DIR) actual.push(["probe-report-root", e.HUHU_QA_REPORT_DIR]);
  if (e.HUHU_QA_PUBLIC_DIR) actual.push(["probe-public-artifact", e.HUHU_QA_PUBLIC_DIR]);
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
      const device = String(fs.statSync(real, { bigint: true }).dev);
      let id = device;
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
        device,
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

export function platformResources() {
  const observed = memory(true);
  const disks = volumes();
  return {
    memory: {
      ...observed.detail,
      totalGiB: gib(observed.total),
      availableGiB: observed.available === null ? null : gib(observed.available),
    },
    volumes: disks,
    qualified:
      observed.total > 0n &&
      observed.available !== null &&
      observed.available <= observed.total &&
      observed.available >= 10n * GiB &&
      !disks.unverified.length &&
      disks.observed.length > 0 &&
      disks.observed.every((v) => v.qualified),
  };
}

/** Periodic check: re-resolve every role and match its preflight device/parent.
 * Windows full Get-Volume -FilePath mapping is done at each stage admission.
 * Sample the actual mapped native volume IDs in a single call during the stage. */
export function samplePlatformResources(preflight, completeQualityMemory = false) {
  const win = process.platform === "win32";
  const baseline = new Map();
  for (const volume of preflight.volumes.observed)
    for (const row of volume.paths) for (const { role } of row.roles) baseline.set(role, { volume, row });
  const ids = preflight.volumes.observed.map(({ volumeId }) => volumeId);
  let native = null;
  let available;
  let oomCounters;
  let qualityMemory;
  if (win) {
    native = windows(
      "$o=Get-CimInstance Win32_OperatingSystem;" +
        "$req=ConvertFrom-Json -InputObject $env:HUHU_ADMISSION_VOLUME_IDS;" +
        "$v=@(Get-Volume -UniqueId ([string[]]$req.ids));" +
        "$query=[System.Diagnostics.Eventing.Reader.EventLogQuery]::new('System',[System.Diagnostics.Eventing.Reader.PathType]::LogName,\"*[System[Provider[@Name='Microsoft-Windows-Resource-Exhaustion-Detector'] and EventID=2004]]\");" +
        "$query.ReverseDirection=$true;$reader=[System.Diagnostics.Eventing.Reader.EventLogReader]::new($query);" +
        "try{$entry=$reader.ReadEvent();$oom=if($entry){[string]$entry.RecordId}else{'0'};if($entry){$entry.Dispose()}}finally{$reader.Dispose()};" +
        "$rows=@(foreach($x in $v){[pscustomobject]@{id=[string]$x.UniqueId;filesystem=[string]$x.FileSystem;size=[string]$x.Size;remaining=[string]$x.SizeRemaining}});" +
        "[pscustomobject]@{free=[string]$o.FreePhysicalMemory;total=[string]$o.TotalVisibleMemorySize;oom=$oom;volumes=$rows}|ConvertTo-Json -Depth 4 -Compress",
      { HUHU_ADMISSION_VOLUME_IDS: JSON.stringify({ ids }) },
      4_500,
    );
    const total = uint(native.total);
    const free = uint(native.free);
    if (!total || free > total) throw admissionError("unverified Windows memory");
    available = free * 1024n;
    oomCounters = { host: String(uint(native.oom)) };
    if (
      !Array.isArray(native.volumes) ||
      native.volumes.length !== ids.length ||
      new Set(native.volumes.map(({ id }) => id)).size !== ids.length ||
      native.volumes.some(({ id }) => !ids.includes(id))
    )
      throw admissionError("runtime Windows volume mapping changed");
  } else {
    const current = memory(true);
    if (current.available === null || !current.oomCounters || current.available > current.total)
      throw admissionError("runtime Linux memory hierarchy unverified");
    available = current.available;
    oomCounters = current.oomCounters;
    if (completeQualityMemory) qualityMemory = {
      effectiveBytes: String(current.available),
      hostAvailableGiB: current.detail.hostAvailableGiB,
      namespaceVerified: current.detail.namespace?.verified === true,
      scope: current.detail.cgroupScope,
      cgroups: current.detail.cgroups,
    };
  }
  const checked = [];
  for (const [role, input] of resourcePaths()) {
    const saved = baseline.get(role);
    if (!saved) throw admissionError("a new write-volume role appeared");
    const { real } = nearestDirectory(input);
    const relative = path.relative(saved.row.resolvedParent, real);
    if (
      relative === ".." ||
      relative.startsWith(".." + path.sep) ||
      path.isAbsolute(relative) ||
      String(fs.statSync(real, { bigint: true }).dev) !== saved.row.device
    )
      throw admissionError("a relevant write volume or canonical parent changed");
    const usage = fileUsage(real);
    let nativeUsed = null;
    let inodeNA = false;
    if (native) {
      const volume = native.volumes.find(({ id }) => id === saved.volume.volumeId);
      const remaining = uint(volume?.remaining);
      const size = uint(volume?.size);
      if (!size || remaining > size || volume.filesystem !== saved.volume.fileSystem)
        throw admissionError("runtime native volume counters changed");
      usage.free = smaller(usage.free, remaining);
      nativeUsed = { n: size - remaining, d: size };
      inodeNA = volume.filesystem.toUpperCase() === "NTFS";
    }
    const qualified =
      usage.free >= 10n * GiB &&
      within(usage.used, 85) &&
      (!nativeUsed || within(nativeUsed, 85)) &&
      (inodeNA || (usage.inode !== null && within(usage.inode, 90)));
    checked.push({
      role,
      volume: saved.volume.volumeId,
      freeGiB: gib(usage.free),
      ...(completeQualityMemory ? { freeBytes: String(usage.free) } : {}),
      usedPercent: Math.max(percent(usage.used), nativeUsed ? percent(nativeUsed) : 0),
      inode: inodeNA ? "N/A (NTFS)" : usage.inode ? percent(usage.inode) : "unverified",
      qualified,
    });
  }
  if (checked.length !== baseline.size) throw admissionError("runtime resource path set changed");
  return {
    availableGiB: gib(available),
    oomCounters,
    volumes: checked,
    diskQualified: checked.every((x) => x.qualified),
    ...(completeQualityMemory ? { qualityMemory } : {}),
  };
}

export function qualityResourceDecision(sample) {
  const memory=sample?.qualityMemory;
  const floor=6n*GiB;
  const digits=(v)=>typeof v==="string"&&/^\d+$/.test(v);
  if(!memory||memory.namespaceVerified!==true||memory.scope!=="verified process membership through mounted hierarchy root"||
    !digits(memory.effectiveBytes)||!Number.isFinite(memory.hostAvailableGiB)||!Array.isArray(memory.cgroups)||memory.cgroups.length===0)
    return "unverified-complete-memory-chain";
  if(BigInt(memory.effectiveBytes)<floor||memory.hostAvailableGiB<6||
     !Number.isFinite(sample.availableGiB)||sample.availableGiB<6)return "memory-below-6GiB";
  for(const row of memory.cgroups){
    if(row?.status==="visible-root-no-limit-files"||row?.status==="memory-controller-not-enabled-by-visible-parent")continue;
    if(row?.version!==2||!Number.isSafeInteger(row.depth)||!["memory.high","memory.max"].includes(row.name)||
      !(row.limitGiB===null||Number.isFinite(row.limitGiB))||!(row.remainingGiB===null||Number.isFinite(row.remainingGiB))||
      !Number.isFinite(row.usedGiB)||(row.limitGiB===null)!==(row.remainingGiB===null))
      return "unverified-complete-memory-chain";
    if(row.remainingGiB!==null&&row.remainingGiB<6)return "memory-below-6GiB";
  }
  if(!Array.isArray(sample.volumes)||sample.volumes.length===0||sample.volumes.some(v=>!digits(v.freeBytes)||
     !Number.isFinite(v.usedPercent)||!Number.isFinite(v.inode)))return "unverified-volume";
  if(sample.volumes.some(v=>BigInt(v.freeBytes)<floor))return "volume-below-6GiB";
  if(sample.volumes.some(v=>v.usedPercent>85||v.inode>90)||!sample.diskQualified)return "volume-or-inode-hard-limit";
  return null;
}

function admissionMain() {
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
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) admissionMain();
