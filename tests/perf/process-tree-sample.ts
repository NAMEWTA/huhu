import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { basename } from "node:path";

function read(file: string) {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function ids(dir: string) {
  try {
    return readdirSync(dir)
      .filter((id) => /^\d+$/.test(id))
      .map(Number);
  } catch {
    return null;
  }
}

function integer(value: string | undefined) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function stat(dir: string) {
  const line = read(dir + "/stat");
  // comm 可以有空格、换行和右括号。只输出数字和状态，丢弃名称。
  const end = line.lastIndexOf(")");
  if (end < 0) return null;
  const fields = line.slice(end + 2).split(/\s+/);
  const pid = integer(line.split(" ", 1)[0]);
  const ppid = integer(fields[1]);
  const session = integer(fields[3]);
  const user = integer(fields[11]);
  const system = integer(fields[12]);
  const threads = integer(fields[17]);
  const start = integer(fields[19]);
  if (
    !pid ||
    ppid === null ||
    session === null ||
    user === null ||
    system === null ||
    threads === null ||
    start === null
  )
    return null;
  return {
    pid,
    ppid,
    session,
    start,
    id: pid + "/" + start,
    threads,
    zombie: fields[0] === "Z" || fields[0] === "X",
    cpuTicks: user + system,
  };
}

type Stat = NonNullable<ReturnType<typeof stat>>;
export type Role = "driver" | "product" | "unknown";
const groups = ["all", "driver", "product", "unknown"] as const;
type Group = (typeof groups)[number];

function productKind(dir: string) {
  let name: string;
  try {
    name = basename(readlinkSync(dir + "/exe")).toLowerCase();
  } catch {
    return null;
  }
  if (["electron", "huhu"].includes(name)) return "desktop";
  if (["chrome", "chrome-headless-shell", "headless_shell", "chromium", "firefox"].includes(name)) return "browser";
  if (["hc", "herdr-core", "huhu-engine"].includes(name)) return "service";
  return null;
}

const counters = [
  "logicalReadBytes",
  "logicalWriteBytes",
  "readBytes",
  "writeBytes",
  "cancelledWriteBytes",
  "switches",
  "wakeups",
] as const;
type Counter = (typeof counters)[number];
type Values = Record<Counter, number | null>;

function empty(): Values {
  return {
    logicalReadBytes: null,
    logicalWriteBytes: null,
    readBytes: null,
    writeBytes: null,
    cancelledWriteBytes: null,
    switches: null,
    wakeups: null,
  };
}

function taskCounters(dir: string, schedstats: boolean): Values {
  // /proc/PID/io 含已回收子进程。逐 TID 读自身计数，退出线程留最后一次值。
  const io = read(dir + "/io");
  const sched = read(dir + "/sched");
  return {
    logicalReadBytes: integer(/^rchar:\s*(\d+)/m.exec(io)?.[1]),
    logicalWriteBytes: integer(/^wchar:\s*(\d+)/m.exec(io)?.[1]),
    readBytes: integer(/^read_bytes:\s*(\d+)/m.exec(io)?.[1]),
    writeBytes: integer(/^write_bytes:\s*(\d+)/m.exec(io)?.[1]),
    cancelledWriteBytes: integer(/^cancelled_write_bytes:\s*(\d+)/m.exec(io)?.[1]),
    switches: integer(/^nr_switches\s*:\s*(\d+)/m.exec(sched)?.[1]),
    wakeups: schedstats ? integer(/^se\.(?:statistics\.)?nr_wakeups\s*:\s*(\d+)/m.exec(sched)?.[1]) : null,
  };
}

function tasks(dir: string, schedstats: boolean) {
  const listed = ids(dir + "/task");
  const samples = new Map<string, Values>();
  for (const tid of listed ?? []) {
    const path = dir + "/task/" + tid;
    const before = stat(path);
    if (!before || before.pid !== tid) continue;
    const values = taskCounters(path, schedstats);
    if (stat(path)?.id === before.id) samples.set(before.id, values);
  }
  return { listed: listed?.length ?? null, samples };
}

function observed(rows: Values[]) {
  const sums = empty();
  for (const row of rows) {
    for (const key of counters) {
      const n = row[key];
      if (n !== null) sums[key] = (sums[key] ?? 0) + n;
    }
  }
  return sums;
}

function updateTasks(life: Life, batch: ReturnType<typeof tasks>, threads: number) {
  const missing = new Set<Counter>();
  let regressions = 0;
  for (const [id, values] of batch.samples) {
    const last = life.tasks.get(id) ?? empty();
    for (const key of counters) {
      const n = values[key];
      if (n === null) missing.add(key);
      else if (n < (last[key] ?? 0)) regressions++;
      else {
        life.observed[key] = (life.observed[key] ?? 0) + (n - (last[key] ?? 0));
        last[key] = n;
      }
    }
    life.tasks.set(id, last);
  }
  const incomplete = batch.listed !== threads || batch.samples.size !== threads;
  if (incomplete || missing.size || regressions) life.partialTaskSweeps++;
  return {
    observed: { ...life.observed },
    observedTasks: life.tasks.size,
    listedTasks: batch.listed,
    sampledTasks: batch.samples.size,
    regressions,
    missing: incomplete ? [...counters] : [...missing],
  };
}

export function host(proc: string) {
  const mem = read(proc + "/meminfo");
  const total = integer(/^MemTotal:\s+(\d+)/m.exec(mem)?.[1]);
  const availableKiB = integer(/^MemAvailable:\s+(\d+)/m.exec(mem)?.[1]);
  const unavailableKiB = total !== null && availableKiB !== null ? total - availableKiB : null;
  const links = read(proc + "/net/dev")
    .split("\n")
    .filter((l) => l.includes(":"));
  const network = { loopRx: 0, loopTx: 0, otherRx: 0, otherTx: 0 };
  for (const line of links) {
    const i = line.lastIndexOf(":");
    const loop = line.slice(0, i).trim() === "lo";
    const fields = line
      .slice(i + 1)
      .trim()
      .split(/\s+/);
    const rx = integer(fields[0]);
    const tx = integer(fields[8]);
    if (rx === null || tx === null) return { availableKiB, unavailableKiB, network: null };
    network[loop ? "loopRx" : "otherRx"] += rx;
    network[loop ? "loopTx" : "otherTx"] += tx;
  }
  return { availableKiB, unavailableKiB, network: links.length ? network : null };
}

type Life = {
  id: string;
  pid: number;
  start: number;
  role: Role;
  first: number;
  last: number;
  samples: number;
  cpuTicks: number;
  tasks: Map<string, Values>;
  lastParent: number;
  parentChanges: number;
  zombie: boolean;
  missingSweeps: number;
  roleChanged: boolean;
  partialTaskSweeps: number;
  observed: Values;
};

const gauges = ["pssKiB", "threads", "fds"] as const;
type Gauge = (typeof gauges)[number];
type Point = Record<Gauge, number | null> & { role: Role };
type ProcessSample = Omit<Stat, "threads"> &
  Point & {
    kind?: ReturnType<typeof productKind> | undefined;
    taskStats: ReturnType<typeof updateTasks> | null;
    anonPssKiB?: number | null;
    filePssKiB?: number | null;
    sharedPssKiB?: number | null;
    swapPssKiB?: number | null;
  };
type Peak = { value: number; sweep: number };

function sameSweep(rows: Point[], peaks: Map<Gauge, Peak>, sweep: number) {
  const sums: Record<Gauge, number | null> = { pssKiB: null, threads: null, fds: null };
  for (const key of gauges) {
    if (!rows.length || rows.some((p) => p[key] === null)) continue;
    const value = rows.reduce((n, p) => n + p[key]!, 0);
    sums[key] = value;
    if (value > (peaks.get(key)?.value ?? -1)) peaks.set(key, { value, sweep });
  }
  return { members: rows.length, ...sums };
}

export class Tree {
  private proc: string;
  private root: number;
  private rootRole: Role;
  private birth: string | undefined;
  private hz: number;
  private lives = new Map<string, Life>();
  private sessions = new Map<number, string>();
  private peaks = new Map<Group, Map<Gauge, Peak>>();
  private sweep = 0;

  constructor(proc: string, root: number, hz: number, rootRole: Role) {
    this.proc = proc;
    this.root = root;
    this.hz = hz;
    this.rootRole = rootRole;
    this.birth = stat(proc + "/" + root)?.id;
    if (this.birth) this.sessions.set(root, this.birth);
    for (const group of groups) this.peaks.set(group, new Map());
  }

  sample(rootRunning: boolean) {
    const sweep = ++this.sweep;
    const table = new Map<number, Stat>();
    const listed = ids(this.proc);
    for (const pid of listed ?? []) {
      const entry = stat(this.proc + "/" + pid);
      if (entry?.pid === pid) table.set(pid, entry);
    }
    const leader = table.get(this.root);
    if (rootRunning && !this.birth && leader) {
      this.birth = leader.id;
      this.sessions.set(this.root, leader.id);
    }
    // detached 根有独立会话。父链跟进 setsid 子树，已见身份跨 reparent 保留。
    for (const [sid, id] of this.sessions) {
      const current = table.get(sid);
      if (current && current.id !== id) this.sessions.delete(sid);
    }
    const selected = new Map<number, Stat>();
    const children = new Map<number, Stat[]>();
    const orphans = new Map<number, Stat[]>();
    for (const entry of table.values()) {
      if (entry.id === this.birth || this.lives.has(entry.id) || this.sessions.has(entry.session)) {
        selected.set(entry.pid, entry);
      }
      const parent = table.get(entry.ppid);
      if (parent && parent.start <= entry.start) {
        const list = children.get(parent.pid) ?? [];
        list.push(entry);
        children.set(parent.pid, list);
      }
      if (entry.pid !== entry.session && parent?.session !== entry.session) {
        const list = orphans.get(entry.session) ?? [];
        list.push(entry);
        orphans.set(entry.session, list);
      }
    }
    // Map 迭代也访问后加的后代。只登记确实见过的会话首进程。
    for (const parent of selected.values()) {
      if (parent.session === parent.pid) {
        this.sessions.set(parent.pid, parent.id);
        for (const child of orphans.get(parent.pid) ?? []) {
          if (child.start >= parent.start) selected.set(child.pid, child);
        }
      }
      for (const child of children.get(parent.pid) ?? []) selected.set(child.pid, child);
    }

    const schedstats = read(this.proc + "/sys/kernel/sched_schedstats").trim() === "1";
    const kinds = new Map<number, ReturnType<typeof productKind>>();
    for (const pid of selected.keys()) kinds.set(pid, productKind(this.proc + "/" + pid));
    const roleOf = (p: Stat): Role => {
      const seen = new Set<number>();
      let cursor: Stat | undefined = p;
      while (cursor && !seen.has(cursor.pid)) {
        seen.add(cursor.pid);
        if (kinds.get(cursor.pid)) return "product";
        const prior = this.lives.get(cursor.id)?.role;
        if (prior === "product") return prior;
        if (cursor.id === this.birth) return this.rootRole;
        const parent: Stat | undefined = selected.get(cursor.ppid);
        if (!parent || parent.start > cursor.start) return prior ?? "unknown";
        cursor = parent;
      }
      return "unknown";
    };
    const rows: ProcessSample[] = [];
    const raced: string[] = [];
    for (const p of selected.values()) {
      const dir = this.proc + "/" + p.pid;
      const role = roleOf(p);
      const rollup = read(dir + "/smaps_rollup");
      const pssKiB = integer(/^Pss:\s+(\d+)\s+kB/m.exec(rollup)?.[1]);
      const fds = ids(dir + "/fd")?.length ?? null;
      const batch = tasks(dir, schedstats);
      const after = stat(dir);
      const life: Life = this.lives.get(p.id) ?? {
        id: p.id,
        pid: p.pid,
        start: p.start,
        first: sweep,
        last: sweep,
        samples: 0,
        role,
        cpuTicks: 0,
        tasks: new Map(),
        partialTaskSweeps: 0,
        observed: empty(),
        lastParent: p.ppid,
        parentChanges: 0,
        zombie: false,
        missingSweeps: 0,
        roleChanged: false,
      };
      if (life.lastParent !== p.ppid) life.parentChanges++;
      if (life.role !== role) life.roleChanged = true;
      life.lastParent = p.ppid;
      life.last = sweep;
      life.samples++;
      life.role = role;
      life.cpuTicks = Math.max(life.cpuTicks, p.cpuTicks);
      life.zombie = p.zombie;
      this.lives.set(p.id, life);
      if (after?.id !== p.id || after.zombie !== p.zombie) {
        life.partialTaskSweeps++;
        raced.push(p.id);
        rows.push({ ...p, role, pssKiB: null, threads: null, fds: null, taskStats: null });
        continue;
      }
      const taskStats = updateTasks(life, batch, p.threads);
      rows.push({
        ...p,
        role,
        kind: kinds.get(p.pid),
        pssKiB,
        fds,
        taskStats,
        anonPssKiB: integer(/^Pss_Anon:\s+(\d+)\s+kB/m.exec(rollup)?.[1]),
        filePssKiB: integer(/^Pss_File:\s+(\d+)\s+kB/m.exec(rollup)?.[1]),
        sharedPssKiB: integer(/^Pss_Shmem:\s+(\d+)\s+kB/m.exec(rollup)?.[1]),
        swapPssKiB: integer(/^SwapPss:\s+(\d+)\s+kB/m.exec(rollup)?.[1]),
      });
    }
    const disappeared = [];
    for (const life of this.lives.values()) {
      if (life.last === sweep) continue;
      life.missingSweeps++;
      if (life.last === sweep - 1) disappeared.push(life.id);
    }
    const totals = Object.fromEntries(
      groups.map(
        (g) =>
          [g, sameSweep(g === "all" ? rows : rows.filter((r) => r.role === g), this.peaks.get(g)!, sweep)] as const,
      ),
    );
    return {
      sweep,
      schedstats,
      unreadableStats: listed === null ? null : listed.length - table.size,
      rootRunning,
      raced,
      disappeared,
      rows,
      totals,
    };
  }

  summary() {
    const processes = [...this.lives.values()].map(({ tasks, ...p }) => ({
      ...p,
      cpuSeconds: p.cpuTicks / this.hz,
      observed: { ...p.observed },
      observedTasks: tasks.size,
      presentAtEnd: p.last === this.sweep,
    }));
    const totals = Object.fromEntries(
      groups.map((g) => {
        const group = processes.filter((p) => g === "all" || p.role === g);
        return [
          g,
          {
            births: group.length,
            peaks: Object.fromEntries(this.peaks.get(g)!),
            cpuSeconds: group.length ? group.reduce((n, p) => n + p.cpuTicks, 0) / this.hz : null,
            observed: observed(group.map((p) => p.observed)),
          },
        ] as const;
      }),
    );
    return { root: this.birth ?? null, sweeps: this.sweep, processes, totals };
  }
}
