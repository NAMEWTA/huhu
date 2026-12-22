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
  readonly optionalDeps: readonly string[];
}

// All current builtins participate in scheduling, recovery, service publication
// or vault lifetime guards once enabled. A new vault's selection is independent.
function builtin<const Id extends string>(id: Id, defaultEnabled: boolean, keepAlive: ModuleKeepAlivePolicy, optionalDeps: readonly string[] = [], cssPrefix = id + "-") {
  return { id, packageName: `@huhu/plugin-${id}`, cssPrefix, defaultEnabled, keepAlive, activation: "vault-open", hasBackgroundGuards: true, optionalDeps } as const satisfies BuiltinPluginMeta;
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
  mcp: builtin("mcp", true, "lru"),
} as const;

export type BuiltinPluginId = keyof typeof builtinPluginMeta;
