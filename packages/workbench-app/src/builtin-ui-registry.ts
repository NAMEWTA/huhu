import {
  builtinDependencyOrder,
  builtinPluginMeta as meta,
  type BuiltinPluginMeta,
} from "@huhu/contracts/builtin-plugin-meta";
import type { PluginStatus } from "@huhu/contracts";
import * as notes from "@huhu/plugin-notes/ui";
import * as tasks from "@huhu/plugin-tasks/ui";
import * as ledger from "@huhu/plugin-ledger/ui";
import * as mail from "@huhu/plugin-mail/ui";
import * as safe from "@huhu/plugin-safe/ui";
import * as homecli from "@huhu/plugin-homecli/ui";
import * as automations from "@huhu/plugin-automations/ui";
import * as ssh from "@huhu/plugin-ssh/ui";
import * as versioning from "@huhu/plugin-versioning/ui";
import * as mcp from "@huhu/plugin-mcp/ui";
import {
  ContributionRegistry,
  useCapability,
  useEngineEvents,
  useHasCapability,
  type EngineClient,
  type ModuleProps,
  type createUiStore,
} from "@huhu/workbench";
import { Button, EmptyState } from "@huhu/ui";
import { createElement, type ComponentType, type ReactNode } from "react";

type Contributions = Parameters<ContributionRegistry["register"]>[0];
type LoadedModule = { default: ComponentType<ModuleProps> };
type Release = () => void;

export interface BuiltinUiModuleEntry {
  readonly id: string;
  readonly title: string;
  readonly dependsOn?: readonly string[];
  readonly keepAlive: BuiltinPluginMeta["keepAlive"];
  readonly contributions: Contributions;
  loadComponent(): Promise<LoadedModule>;
  renderLoadError(error: unknown, retry: () => void): ReactNode;
  /** Connections live for the enabled interval, independently of page loads. */
  connect?(defer: (release: Release) => void): void;
}

export function builtinUiModule<T>(
  meta: BuiltinPluginMeta,
  initial: T,
  load: () => Promise<T>,
  select: (source: T) => Contributions,
): BuiltinUiModuleEntry {
  const { id, packageName, keepAlive } = meta;
  const selected = select(initial);
  const contributions = {
    ...selected,
    ...(selected.modules && {
      modules: selected.modules.map((module) => (module.id === id ? { ...module, keepAlive } : module)),
    }),
  };
  const title = contributions.modules?.find((module) => module.id === id)?.title ?? id;
  return {
    id,
    title,
    dependsOn: meta.dependsOn,
    keepAlive,
    contributions,
    async loadComponent() {
      const source = await load();
      // Command factories (notably the ledger quick entry) share state with their component.
      const entry = (source === initial ? contributions : select(source)).modules?.find(
        (module) => module.id === id && module.plugin === id,
      );
      if (!entry?.component) throw new Error(`Builtin module '${id}' missing in ${packageName}/ui`);
      return { default: entry.component };
    },
    renderLoadError(_error, retry) {
      return createElement(EmptyState, {
        title: `${title}加载失败`,
        action: createElement(Button, { onClick: retry }, "重试"),
      });
    },
  };
}

interface ActiveModule {
  releases: Release[];
  loading?: Promise<LoadedModule | undefined>;
}

/** One registry per endpoint. Keep synchronous contributions for the shell
 * (including disabled icons), but invalidate in-flight imports on every stop. */
export class BuiltinUiRegistry extends ContributionRegistry {
  private entries = new Map<string, { entry: BuiltinUiModuleEntry; unregister: Release }>();
  private active = new Map<string, ActiveModule>();
  private selection: { ids: Set<string>; reasons: ReadonlyMap<string, string> | undefined } | undefined;

  registerBuiltin(entry: BuiltinUiModuleEntry) {
    const { id } = entry;
    if (this.entries.has(id)) throw new Error(`Duplicate builtin module '${id}'`);
    const registration = { entry, unregister: this.register(entry.contributions) };
    this.entries.set(id, registration);
    const unregister = () => {
      if (this.entries.get(id) !== registration) return;
      this.unregisterBuiltin(id, registration.unregister);
    };
    try {
      if (this.selection?.ids.has(id)) this.setEnabledPlugins(this.selection.ids, this.selection.reasons);
    } catch (error) {
      unregister();
      throw error;
    }
    return unregister;
  }

  override setEnabledPlugins(ids: Iterable<string> | "pending", reasons?: ReadonlyMap<string, string>) {
    const selection = ids === "pending" ? undefined : { ids: new Set(ids), reasons };
    // Registration may be out of order. Validate the entire requested graph before connecting anything.
    const order = selection
      ? builtinDependencyOrder(
          Array.from(this.entries.values(), ({ entry }) => entry),
          selection.ids,
        )
      : [];
    this.selection = selection;
    this.reconcile(order);
  }

  override removePlugin(id: string) {
    if (!this.entries.has(id)) return super.removePlugin(id);
    this.unregisterBuiltin(id, () => super.removePlugin(id));
  }

  private unregisterBuiltin(id: string, unregister: Release) {
    // Cascade through live connections only. Keep the requested selection so a replacement
    // can restore its dependents without another endpoint notification.
    try {
      if (this.active.has(id))
        this.reconcile(
          Array.from(this.active.keys(), (key) => this.entries.get(key)!.entry),
          id,
        );
    } finally {
      this.entries.delete(id);
      unregister();
    }
  }

  private reconcile(order: BuiltinUiModuleEntry[], removing?: string) {
    const next = new Set(this.selection?.ids);
    if (removing) next.delete(removing);
    // A disabled prerequisite blocks dependents. Never expand the endpoint's selection.
    for (const entry of order) {
      if (entry.dependsOn?.some((id) => !next.has(id))) next.delete(entry.id);
    }
    const failures: unknown[] = [];
    // Active entries are inserted only after their prerequisites and removed with all dependents.
    for (const id of [...this.active.keys()].reverse()) {
      if (next.has(id)) continue;
      try {
        this.stop(id);
      } catch (error) {
        failures.push(error);
      }
    }
    for (const entry of order) {
      if (!next.has(entry.id) || this.active.has(entry.id) || entry.dependsOn?.some((id) => !this.active.has(id)))
        continue;
      try {
        this.start(entry);
      } catch (error) {
        failures.push(error);
      }
    }
    // Revoke stale contributions, including blocked dependents, even after a connection failure.
    for (const id of this.entries.keys()) if (!this.active.has(id)) next.delete(id);
    super.setEnabledPlugins(this.selection ? next : "pending", this.selection?.reasons);
    if (failures.length) throw new AggregateError(failures, "内置插件连接状态更新失败");
  }

  private start(entry: BuiltinUiModuleEntry) {
    const releases: Release[] = [];
    this.active.set(entry.id, { releases });
    try {
      entry.connect?.((release) => releases.push(release));
    } catch (error) {
      this.stop(entry.id);
      throw error;
    }
  }

  private stop(id: string) {
    const current = this.active.get(id);
    this.active.delete(id);
    const errors: unknown[] = [];
    for (const release of current?.releases.reverse() ?? []) {
      try {
        release();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, `Failed to disconnect '${id}'`);
  }

  load(id: string): Promise<LoadedModule | undefined> {
    const entry = this.entries.get(id)?.entry;
    const current = this.active.get(id);
    if (!current || !entry) return Promise.resolve(undefined);
    return (current.loading ??= entry.loadComponent().then(
      (module) => (this.active.get(id) === current ? module : undefined),
      (error: unknown) => {
        if (this.active.get(id) !== current) return undefined;
        delete current.loading;
        throw error;
      },
    ));
  }
}

/** 与邮件账号栏共用同一个查询。未启动、未授权或任一账号的摘要未知时不推测未读数。 */
function useMailUnread() {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const permitted = useHasCapability("mail.accounts.list");
  const enabled =
    permitted && plugins.data?.some((plugin) => plugin.id === "mail" && plugin.runtimeState === "active") === true;
  const accounts = useCapability<{ accounts: { mailbox?: { unread: number } | null }[] }>(
    "mail.accounts.list",
    { includeMailboxSummary: true },
    { enabled },
  );
  useEngineEvents((event) => {
    if (!enabled || event.type !== "entity.changed" || !("kind" in event.payload)) return;
    const { kind } = event.payload;
    if (kind === "mail-message" || kind === "mail-mailbox" || kind === "mail-account" || kind === "mail-cache")
      void accounts.refetch({ cancelRefetch: false });
  });
  const rows = accounts.data?.accounts;
  if (!enabled || accounts.isError || !rows?.every((row) => row.mailbox)) return null;
  return rows.reduce((total, row) => total + (row.mailbox?.unread ?? 0), 0);
}

export function builtinUiModules(
  registry: ContributionRegistry,
  ui: ReturnType<typeof createUiStore>,
  engine: EngineClient | null,
  current: () => boolean,
): BuiltinUiModuleEntry[] {
  const visible = (id: string) => current() && registry.hasVisiblePlugin(id);
  const open = (id: string) => (onOpen: () => void) => {
    void ui.getState().openModule(id, { onOpen, isCurrent: () => visible(id) });
  };
  return [
    builtinUiModule(
      meta.notes,
      notes,
      () => import("@huhu/plugin-notes/ui"),
      ({ createNotesContributions }) => createNotesContributions(open("notes")),
    ),
    builtinUiModule(
      meta.tasks,
      tasks,
      () => import("@huhu/plugin-tasks/ui"),
      ({ createTasksContributions }) => createTasksContributions(open("tasks")),
    ),
    builtinUiModule(
      meta.ledger,
      ledger,
      () => import("@huhu/plugin-ledger/ui"),
      ({ createLedgerContributions }) => {
        const contributions = createLedgerContributions(() => ui.getState().setSection("ledger", "records"));
        // Wait for the leave guard before setting the quick-entry flag.
        return {
          ...contributions,
          commands: contributions.commands.map((command) => ({ ...command, run: () => open("ledger")(command.run) })),
        };
      },
    ),
    builtinUiModule(
      meta.mail,
      mail,
      () => import("@huhu/plugin-mail/ui"),
      ({ createMailContributions }) => {
        const contributions = createMailContributions(() => ui.getState().openModule("mail"));
        return {
          ...contributions,
          modules: contributions.modules.map((module) => ({ ...module, badge: useMailUnread })),
        };
      },
    ),
    builtinUiModule(
      meta.safe,
      safe,
      () => import("@huhu/plugin-safe/ui"),
      ({ createSafeContributions }) => createSafeContributions(() => (visible("safe") ? engine : null)),
    ),
    builtinUiModule(
      meta.homecli,
      homecli,
      () => import("@huhu/plugin-homecli/ui"),
      ({ createHomecliContributions }) => createHomecliContributions(() => ui.getState().openModule("homecli")),
    ),
    builtinUiModule(
      meta.automations,
      automations,
      () => import("@huhu/plugin-automations/ui"),
      ({ contributions }) => contributions,
    ),
    builtinUiModule(
      meta.ssh,
      ssh,
      () => import("@huhu/plugin-ssh/ui"),
      ({ contributions }) => contributions,
    ),
    builtinUiModule(
      meta.versioning,
      versioning,
      () => import("@huhu/plugin-versioning/ui"),
      ({ contributions }) => contributions,
    ),
    builtinUiModule(
      meta.mcp,
      mcp,
      () => import("@huhu/plugin-mcp/ui"),
      ({ createMcpContributions }) => createMcpContributions(registry),
    ),
  ];
}
