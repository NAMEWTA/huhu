export type PluginActivationMode = "vault-open" | "on-demand";
export type ModuleKeepAlivePolicy = "lru" | "while-tab-open" | "on-demand";

export interface BuiltinPluginMeta {
  readonly id: string;
  readonly packageName: string;
  readonly cssPrefix: string;
  readonly defaultEnabled: boolean;
  readonly keepAlive: ModuleKeepAlivePolicy;
  readonly activation: PluginActivationMode;
  readonly hasBackgroundGuards: boolean;
  readonly dependsOn: readonly string[];
  readonly optionalDeps: readonly string[];
}

// All current builtins participate in scheduling, recovery, service publication
// or vault lifetime guards once enabled. A new vault's selection is independent.
function builtin<const Id extends string>(
  id: Id,
  defaultEnabled: boolean,
  keepAlive: ModuleKeepAlivePolicy,
  optionalDeps: readonly string[] = [],
  cssPrefix = id + "-",
) {
  return {
    id,
    packageName: `@huhu/plugin-${id}`,
    cssPrefix,
    defaultEnabled,
    keepAlive,
    activation: "vault-open",
    hasBackgroundGuards: true,
    dependsOn: [],
    optionalDeps,
  } as const satisfies BuiltinPluginMeta;
}

export const builtinPluginMeta = {
  tasks: builtin("tasks", true, "lru", ["homecli", "automations", "mail"]),
  notes: builtin("notes", true, "lru"),
  ledger: builtin("ledger", false, "lru", ["automations", "notes"]),
  mail: builtin("mail", false, "lru"),
  safe: builtin("safe", false, "on-demand"),
  homecli: builtin("homecli", false, "while-tab-open", ["safe", "tasks"]),
  automations: builtin("automations", true, "lru", ["tasks", "homecli"]),
  versioning: builtin("versioning", false, "lru", ["automations", "safe"], "version-"),
  ssh: builtin("ssh", false, "while-tab-open"),
  tools: builtin("tools", false, "while-tab-open"),
  mcp: builtin("mcp", true, "lru"),
} as const;

export type BuiltinPluginId = keyof typeof builtinPluginMeta;

/** Resolve hard dependencies only. Optional services may refer to each other. */
export function builtinDependencyOrder<T extends { readonly id: string; readonly dependsOn?: readonly string[] }>(
  entries: readonly T[],
  selected?: ReadonlySet<string>,
): T[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const ordered: T[] = [];
  const visited = new Set<string>();
  const path: string[] = [];
  const visit = (entry: T) => {
    const { id, dependsOn = [] } = entry;
    if (visited.has(id)) return;
    const index = path.indexOf(id);
    if (index !== -1) throw new Error(`dependsOn: cycle ${[...path.slice(index), id].join(" -> ")}`);
    path.push(id);
    for (const dependency of dependsOn) {
      if (dependency === id) throw new Error(`${id}.dependsOn: self dependency`);
      const target = byId.get(dependency);
      if (!target) throw new Error(`${id}.dependsOn: unknown plugin ${dependency}`);
      visit(target);
    }
    path.pop();
    visited.add(id);
    ordered.push(entry);
  };
  for (const entry of entries) if (!selected || selected.has(entry.id)) visit(entry);
  return ordered;
}
