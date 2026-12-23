// Windows CIM lifetime counters and gauges. Linux process-tree-sample.ts keeps its own units.
const gauges = ["workingSetBytes", "privateBytes", "threads", "handles"] as const;
const counters = ["user100ns", "kernel100ns", "logicalReadBytes", "logicalWriteBytes", "logicalOtherBytes"] as const;
const groups = ["all", "driver", "product", "unknown"] as const;
type Group = (typeof groups)[number];
export type Role = Exclude<Group, "all">;
type Gauge = (typeof gauges)[number];
type Counter = (typeof counters)[number];
type Values<K extends string> = Record<K, number | null>;
type Peak = { value: number; sweep: number };
export type WindowsRow = {
  id: string;
  parent: string | null;
  kind: "desktop" | "browser" | "service" | null;
} & Values<Gauge | Counter>;
export type WindowsBatch = { root: string | null; unresolved: number; rows: WindowsRow[] };

type Life = {
  id: string;
  role: Role;
  first: number;
  last: number;
  samples: number;
  missing: number;
  regressions: number;
  observed: Values<Counter>;
};

function fields<K extends string, T>(keys: readonly K[], fn: (key: K) => T) {
  return Object.fromEntries(keys.map((key) => [key, fn(key)])) as Record<K, T>;
}

function sum(values: (number | null)[]) {
  if (!values.length || values.includes(null)) return null;
  const total = values.reduce<number>((n, v) => n + v!, 0);
  return Number.isSafeInteger(total) ? total : null;
}

function cpuSeconds(values: Values<Counter>) {
  const ticks = sum([values.user100ns, values.kernel100ns]);
  return ticks === null ? null : ticks / 10_000_000;
}

function accumulated(lives: Life[], group: Group) {
  // Each ID contributes once, even if its parent has already exited.
  const members = lives.filter((life) => group === "all" || life.role === group);
  const observed = fields(counters, (key) => sum(members.map((life) => life.observed[key])));
  return { births: members.length, observed, cpuSeconds: cpuSeconds(observed) };
}

export class WindowsTree {
  private root: string | null = null;
  private rootRole: Role;
  private sweep = 0;
  private failed = 0;
  private unresolved = 0;
  private lives = new Map<string, Life>();
  private peaks = fields(groups, () => fields<Gauge, Peak | null>(gauges, () => null));
  private present: Set<string> | null = null;

  constructor(role: Role) {
    this.rootRole = role;
  }

  sample(batch: WindowsBatch | null) {
    const sweep = ++this.sweep;
    if (!batch || (this.root && this.root !== batch.root)) {
      this.failed++;
      this.present = null;
      return { sweep, failed: true, rows: null, totals: null, disappeared: null };
    }
    this.root = batch.root;
    this.unresolved += batch.unresolved;
    const table = new Map(batch.rows.map((row) => [row.id, row]));
    const roleOf = (row: WindowsRow): Role => {
      const visited = new Set<string>();
      let current: WindowsRow | undefined = row;
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        if (current.id === this.root) return this.rootRole;
        if (current.kind) return "product";
        const known = this.lives.get(current.id);
        if (known) return known.role;
        current = current.parent ? table.get(current.parent) : undefined;
      }
      return "unknown";
    };
    const rows = batch.rows.map((row) => {
      const role = roleOf(row);
      const life: Life = this.lives.get(row.id) ?? {
        id: row.id,
        first: sweep,
        last: sweep,
        samples: 0,
        missing: 0,
        regressions: 0,
        role,
        observed: fields(counters, () => null),
      };
      const missing: (Gauge | Counter)[] = [];
      const regressions: Counter[] = [];
      const value = (key: Gauge | Counter) => {
        const v = row[key];
        if (v !== null && Number.isSafeInteger(v) && v >= 0) return v;
        missing.push(key);
        return null;
      };
      const point = fields(gauges, (key) => value(key));
      const readings = fields(counters, (key) => {
        const v = value(key);
        if (v !== null) {
          if (v < (life.observed[key] ?? 0)) regressions.push(key);
          else life.observed[key] = v;
        }
        return v;
      });
      life.samples++;
      life.last = sweep;
      life.missing += missing.length;
      life.regressions += regressions.length;
      this.lives.set(row.id, life);
      return { id: row.id, parent: row.parent, kind: row.kind, role, ...point, ...readings, missing, regressions };
    });
    const disappeared = this.present && [...this.present].filter((id) => !table.has(id));
    this.present = new Set(table.keys());
    const lives = [...this.lives.values()];
    const totals = fields(groups, (group) => {
      const members = rows.filter((row) => group === "all" || row.role === group);
      const point = fields(gauges, (key) => {
        const value = batch.unresolved ? null : sum(members.map((row) => row[key]));
        if (value !== null && value > (this.peaks[group][key]?.value ?? -1)) this.peaks[group][key] = { value, sweep };
        return value;
      });
      return { members: members.length, ...point, ...accumulated(lives, group) };
    });
    return { sweep, failed: false, rows, totals, disappeared, unresolved: batch.unresolved };
  }

  summary() {
    const present = this.present;
    const processes = [...this.lives.values()].map((life) => ({
      ...life,
      cpuSeconds: cpuSeconds(life.observed),
      presentAtEnd: present?.has(life.id) ?? null,
    }));
    const totals = fields(groups, (group) => ({ ...accumulated(processes, group), peaks: this.peaks[group] }));
    return {
      root: this.root,
      sweeps: this.sweep,
      failedSweeps: this.failed,
      unresolved: this.unresolved,
      processes,
      totals,
    };
  }
}
