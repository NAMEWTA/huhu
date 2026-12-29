import { withFeatureSkin } from "./feature-skin.js";
import {
  builtinDependencyOrder,
  builtinPluginMeta as meta,
  type BuiltinPluginMeta,
} from "@huhu/contracts/builtin-plugin-meta";
import { useMailUnread } from "./use-mail-unread.js";
import * as notes from "@huhu/plugin-notes/ui-meta";
import * as tasks from "@huhu/plugin-tasks/ui-meta";
import * as ledger from "@huhu/plugin-ledger/ui-meta";
import * as mail from "@huhu/plugin-mail/ui-meta";
import * as safe from "@huhu/plugin-safe/ui-meta";
import * as homecli from "@huhu/plugin-homecli/ui-meta";
import * as automations from "@huhu/plugin-automations/ui-meta";
import * as ssh from "@huhu/plugin-ssh/ui-meta";
import * as versioning from "@huhu/plugin-versioning/ui-meta";
import * as tools from "@huhu/plugin-tools/ui-meta";
import * as mcp from "@huhu/plugin-mcp/ui-meta";
import { ContributionRegistry, type EngineClient, type ModuleProps, type createUiStore } from "@huhu/workbench";
import { Button, EmptyState } from "@huhu/ui";
import { deferredUi } from "@huhu/ui/deferred";
import { withCommitGraph } from "@huhu/ui/review-loader";
import { createElement, type ComponentType, type ReactNode } from "react";

import type { BuiltinUiManifestEntry, BuiltinUiManifestRegistry } from "./builtin-ui-manifest-contract.js";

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
  /** Drop only unmounted, already queued user intents at a confirmed source boundary. */
  discardPending?(): void;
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
export class BuiltinUiRegistry extends ContributionRegistry implements BuiltinUiManifestRegistry {
  private entries = new Map<string, { entry: BuiltinUiModuleEntry; unregister: Release }>();
  private active = new Map<string, ActiveModule>();
  private confirmed = new Set<string>();
  private intentRevision = new Map<string, number>();
  private intentBlocks = new Set<string>();
  private intentFence = 0;
  private intentClosed = false;
  private selection: { ids: Set<string>; reasons: ReadonlyMap<string, string> | undefined } | undefined;

  private affectedIntents(id: string) {
    const affected = new Set([id]);
    let previousSize: number;
    do {
      previousSize = affected.size;
      for (const { entry } of this.entries.values()) {
        if (entry.dependsOn?.some((dependency) => affected.has(dependency))) affected.add(entry.id);
      }
    } while (affected.size !== previousSize);
    return affected;
  }

  isIntentBlocked(id: string) {
    return [...this.intentBlocks].some((blocked) => this.affectedIntents(blocked).has(id));
  }

  canDeliverIntent(id: string) {
    return !this.intentClosed && this.hasVisiblePlugin(id) && !this.isIntentBlocked(id);
  }

  /** A stop and restart can be batched into a single render with no visible disabled state. */
  intentGeneration(id: string) {
    return this.canDeliverIntent(id) ? (this.intentRevision.get(id) ?? 0) : undefined;
  }

  captureIntent(id: string, current: () => boolean) {
    const revision = current() ? this.intentGeneration(id) : undefined;
    return () => revision !== undefined && current() && this.intentGeneration(id) === revision;
  }

  /** A confirmed event is a fence now, not when the asynchronous list refresh happens to settle. */
  observePluginIntentState(id: string, state: "active" | "disabled" | "failed") {
    if (!this.entries.has(id)) return [];
    ++this.intentFence;
    if (state === "active") {
      this.releaseIntentBlocks([id]);
      return [];
    }
    const wasVisible = this.canDeliverIntent(id);
    this.intentBlocks.add(id);
    const affected = [...this.affectedIntents(id)];
    for (const target of affected) this.discardIntent(target);
    if (wasVisible) this.changed();
    return affected;
  }

  intentListFence() {
    return this.intentFence;
  }

  /** Only an independently initiated, still-current authoritative read can release event blocks. */
  confirmFreshIntentList(fence: number, active: ReadonlySet<string>) {
    if (this.intentFence === fence) this.releaseIntentBlocks(active);
  }

  // An independent confirmation can restore delivery without changing the
  // plugin list. Wake the shell once, without restarting any connections.
  private releaseIntentBlocks(active: Iterable<string>) {
    let restored = false;
    for (const id of active) {
      if (this.intentBlocks.delete(id) && this.canDeliverIntent(id)) restored = true;
    }
    if (restored) this.changed();
  }

  private discardIntent(id: string) {
    this.intentRevision.set(id, (this.intentRevision.get(id) ?? 0) + 1);
    this.entries.get(id)?.entry.discardPending?.();
  }

  discardPendingIntents() {
    ++this.intentFence;
    for (const id of this.entries.keys()) this.discardIntent(id);
    this.changed();
  }

  /** Engine closing ends delivery to this registry; a replacement client gets its own registry. */
  closeIntentSource() {
    this.intentClosed = true;
    this.discardPendingIntents();
  }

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
      if (this.confirmed.delete(id)) this.discardIntent(id);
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
    if (this.selection) {
      for (const id of this.confirmed) if (!next.has(id)) this.discardIntent(id);
      this.confirmed = new Set(next);
    }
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

export function builtinUiModules(
  registry: BuiltinUiManifestRegistry,
  ui: ReturnType<typeof createUiStore>,
  engine: EngineClient | null,
  current: () => boolean,
): BuiltinUiModuleEntry[] {
  const visible = (id: string) => current() && registry.hasVisiblePlugin(id);
  const capture = (id: string) => registry.captureIntent(id, current);
  const open = (id: string) => (onOpen: () => void) => {
    void ui.getState().openModule(id, { onOpen, isCurrent: capture(id) });
  };
  const openForCommand = (id: string) => {
    const valid = capture(id);
    if (!valid()) return false;
    const state = ui.getState();
    // While the active renderer is still importing, there is no listener yet.
    // Do not turn a command into a click on the already-selected rail icon.
    return state.activeModule === id || state.openModule(id, { isCurrent: valid });
  };
  // The shell needs metadata synchronously, including disabled icons. Immutable code is
  // imported only for a requested primary page, visible widget, or settings view.
  const main = {
    notes: deferredUi("知识库", () =>
      withFeatureSkin("notes", import("@huhu/plugin-notes/ui")).then(({ NotesModule }) => NotesModule),
    ),
    tasks: deferredUi("任务", () =>
      withFeatureSkin("tasks", import("@huhu/plugin-tasks/ui")).then(({ TasksModule }) => TasksModule),
    ),
    ledger: deferredUi("账本", () =>
      withFeatureSkin("ledger", import("@huhu/plugin-ledger/ui")).then(({ LedgerModule }) => LedgerModule),
    ),
    mail: deferredUi("邮件", () =>
      withFeatureSkin("mail", import("@huhu/plugin-mail/ui")).then(({ MailModule }) => MailModule),
    ),
    safe: deferredUi("保险箱", () =>
      withFeatureSkin("safe", import("@huhu/plugin-safe/ui")).then(({ SafeModule }) => SafeModule),
    ),
    homecli: deferredUi("智能体", () =>
      withFeatureSkin(
        "homecli",
        withCommitGraph(() => import("@huhu/plugin-homecli/ui")),
      ).then(({ HomecliModule }) => HomecliModule),
    ),
    automations: deferredUi("自动化", () =>
      withFeatureSkin("automations", import("@huhu/plugin-automations/ui")).then(
        ({ AutomationsModule }) => AutomationsModule,
      ),
    ),
    ssh: deferredUi("远程连接", () =>
      withFeatureSkin("sshModule", import("@huhu/plugin-ssh/ui")).then(({ SshModule }) => SshModule),
    ),
    versioning: deferredUi("版本", () =>
      withFeatureSkin(
        "versioning",
        withCommitGraph(() => import("@huhu/plugin-versioning/ui")),
      ).then(({ VersioningModule }) => VersioningModule),
    ),
    tools: deferredUi("工具", () =>
      withFeatureSkin("tools", import("@huhu/plugin-tools/ui")).then(({ ToolsModule }) => ToolsModule),
    ),
    mcp: deferredUi("MCP 管理", () =>
      withFeatureSkin("mcp", import("@huhu/plugin-mcp/ui")).then(({ McpModule }) => McpModule),
    ),
  };
  const register = <T extends Contributions & { discardPending?(): void }>(
    id: keyof typeof main,
    contributions: T,
  ) => ({
    ...builtinUiModule(
      meta[id],
      contributions,
      async () => {
        await main[id].preload();
        return contributions;
      },
      (source) => source,
    ),
    ...(contributions.discardPending && { discardPending: contributions.discardPending }),
  });
  const ledgerContributions = ledger.createLedgerContributions(
    () => ui.getState().setSection("ledger", "records"),
    main.ledger.component,
  );
  const mailContributions = mail.createMailContributions(
    () => openForCommand("mail"),
    { MailModule: main.mail.component },
    () => capture("mail"),
  );
  return [
    register(
      "notes",
      notes.createNotesContributions(open("notes"), {
        NotesModule: main.notes.component,
        RecentNotesHomeWidget: deferredUi("最近笔记", () =>
          import("@huhu/plugin-notes/ui-widget").then(({ RecentNotesHomeWidget }) => RecentNotesHomeWidget),
        ).component,
        DisplayIgnoreSettings: deferredUi("知识库设置", () =>
          import("@huhu/plugin-notes/ui-settings").then(({ DisplayIgnoreSettings }) => DisplayIgnoreSettings),
        ).component,
      }),
    ),
    register(
      "tasks",
      tasks.createTasksContributions(open("tasks"), {
        TasksModule: main.tasks.component,
        TasksHomeWidget: deferredUi("任务卡片", () =>
          import("@huhu/plugin-tasks/ui-widget").then(({ TasksHomeWidget }) => TasksHomeWidget),
        ).component,
        TasksHomeWidgetConfig: deferredUi("任务卡片设置", () =>
          import("@huhu/plugin-tasks/ui-widget").then(({ TasksHomeWidgetConfig }) => TasksHomeWidgetConfig),
        ).component,
      }),
    ),
    // Wait for leave guard before setting the shared quick-entry flag.
    register("ledger", {
      ...ledgerContributions,
      commands: ledgerContributions.commands.map((command) => ({ ...command, run: () => open("ledger")(command.run) })),
    }),
    register("mail", {
      ...mailContributions,
      modules: mailContributions.modules.map((module) => ({ ...module, badge: useMailUnread })),
    }),
    register(
      "safe",
      safe.createSafeContributions(() => (visible("safe") ? engine : null), {
        SafeModule: main.safe.component,
        SafeSettingsPage: deferredUi("保险箱设置", () =>
          import("@huhu/plugin-safe/ui-settings").then(({ SafeSettingsPage }) => SafeSettingsPage),
        ).component,
      }),
    ),
    register(
      "homecli",
      homecli.createHomecliContributions(
        () => openForCommand("homecli"),
        {
          HomecliModule: main.homecli.component,
          HomecliSettingsPage: deferredUi("智能体设置", () =>
            withFeatureSkin("palette", import("@huhu/plugin-homecli/ui-settings")).then(
              ({ HomecliSettingsPage }) => HomecliSettingsPage,
            ),
          ).component,
          HomecliEntryHomeWidget: deferredUi("智能体卡片", () =>
            import("@huhu/plugin-homecli/ui-widget").then(({ HomecliEntryHomeWidget }) => HomecliEntryHomeWidget),
          ).component,
        },
        () => capture("homecli"),
      ),
    ),
    register(
      "automations",
      automations.createAutomationsContributions({
        AutomationsModule: main.automations.component,
        AutomationHomeWidget: deferredUi("自动化卡片", () =>
          import("@huhu/plugin-automations/ui-widget").then(({ AutomationHomeWidget }) => AutomationHomeWidget),
        ).component,
        AutomaticRunSettings: deferredUi("自动化设置", () =>
          import("@huhu/plugin-automations/ui-settings").then(({ AutomaticRunSettings }) => AutomaticRunSettings),
        ).component,
      }),
    ),
    register(
      "ssh",
      ssh.createSshContributions({
        SshModule: main.ssh.component,
        SshHomeWidget: deferredUi("SSH 主机卡片", () =>
          withFeatureSkin("rows", import("@huhu/plugin-ssh/ui-widget")).then(({ SshHomeWidget }) => SshHomeWidget),
        ).component,
        SshHomeWidgetConfig: deferredUi("SSH 卡片设置", () =>
          withFeatureSkin("rows", import("@huhu/plugin-ssh/ui-widget")).then(
            ({ SshHomeWidgetConfig }) => SshHomeWidgetConfig,
          ),
        ).component,
        SshSettingsPage: deferredUi("SSH 设置", () =>
          withFeatureSkin("reorder", import("@huhu/plugin-ssh/ui-settings")).then(
            ({ SshSettingsPage }) => SshSettingsPage,
          ),
        ).component,
      }),
    ),
    register(
      "versioning",
      versioning.createVersioningContributions({
        VersioningModule: main.versioning.component,
        VersioningHomeWidget: deferredUi("版本卡片", () =>
          import("@huhu/plugin-versioning/ui-widget").then(({ VersioningHomeWidget }) => VersioningHomeWidget),
        ).component,
        SyncSettingsPage: deferredUi("版本与同步设置", () =>
          withFeatureSkin("syncSettings", import("@huhu/plugin-versioning/ui-settings")).then(
            ({ SyncSettingsPage }) => SyncSettingsPage,
          ),
        ).component,
      }),
    ),
    register("tools", tools.createToolsContributions(main.tools.component)),
    register("mcp", mcp.createMcpContributions(registry, main.mcp.component)),
  ] satisfies BuiltinUiManifestEntry[];
}
