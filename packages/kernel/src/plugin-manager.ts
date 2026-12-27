import {
  desiredEnabled,
  findDependencyCycle,
  HuhuError,
  type PluginManifest,
  type PluginReasonCode,
  type PluginRuntimeState,
  type PluginSelection,
  type PluginStatus,
} from "@huhu/contracts";
import type { Context } from "@huhu/cordis";
import type { EventBus, HuhuApi, PluginFacade } from "./context.js";

export type PluginState = "active" | "disabled" | "failed";

export interface PluginEntry {
  manifest: PluginManifest;
  installationId?: string;
  apply: (ctx: Context, api: HuhuApi) => void | Promise<void>;
  /** Host-supplied current grants for an external plugin. */
  grantedPermissions?: () => readonly string[];
  /** 确认由 Engine 托管的设备资源已停止。可在停用状态下重试。 */
  confirmStopped?: () => Promise<void>;
}

interface Runtime {
  entry: PluginEntry;
  state: PluginState;
  pendingInstall?: true;
  error?: string;
  dispose?: () => Promise<void>;
  cleanupError?: HuhuError;
}

interface DependencyBlock {
  reasonCode: Extract<PluginReasonCode, "missing-dependency" | "dependency-disabled">;
  missingOrDisabledDeps: string[];
}

type InvalidManifest = Pick<PluginStatus, "id" | "title" | "version" | "error" | "installationId">;

export type PluginAdmission = Extract<PluginReasonCode, "untrusted" | "hash-mismatch" | "read-only">;

interface PluginPolicy {
  selection(id: string): PluginSelection;
  admission?(id: string): PluginAdmission | null;
  contentDigest?(id: string): string | undefined;
}

interface ReconcileScope {
  origin?: PluginManifest["origin"];
  ids?: readonly string[];
}

/** 按 dependsOn 拓扑启停插件；停用先拒绝新调用，再释放作用域。 */
export class PluginManager {
  private readonly plugins = new Map<string, Runtime>();
  private readonly invalidManifests = new Map<string, InvalidManifest>();
  private readonly enabling = new Map<string, Promise<PluginState>>();
  private readonly onDemand = new Map<string, Promise<PluginRuntimeState>>();
  private readonly disabling = new Map<string, Promise<string[]>>();
  private readonly unregistering = new Map<string, Promise<void>>();
  private reconciliation: Promise<void> = Promise.resolve();

  constructor(
    private readonly root: Context,
    private readonly facade: PluginFacade,
    private readonly events: EventBus,
    private readonly policy: PluginPolicy = { selection: () => ({ source: "default" }) },
  ) {}

  register(entry: PluginEntry, pendingInstall = false): void {
    const id = entry.manifest.id;
    if (this.plugins.has(id)) throw new Error(`插件重复：${id}`);
    const cycle = findDependencyCycle([...[...this.plugins.values()].map((p) => p.entry.manifest), entry.manifest]);
    if (cycle) throw new Error(`插件依赖成环：${cycle.join(" → ")}`);
    this.onRegister?.(entry.manifest, pendingInstall);
    this.plugins.set(id, { entry, state: "disabled", ...(pendingInstall && { pendingInstall: true }) });
    this.invalidManifests.delete(id);
  }

  completeInstall(id: string): void {
    delete this.plugins.get(id)?.pendingInstall;
  }

  /** 已安装扩展的清单无法读取时，保留可管理的记录。 */
  reportInvalidManifest(info: InvalidManifest): void {
    if (!this.plugins.has(info.id)) this.invalidManifests.set(info.id, info);
  }

  private invalidManifestStatus(id: string): PluginStatus | undefined {
    const info = this.invalidManifests.get(id);
    if (!info) return;
    const selection = this.policy.selection(id);
    const contentDigest = this.policy.contentDigest?.(id);
    return {
      ...info,
      ...(contentDigest && { contentDigest }),
      description: "",
      origin: "external",
      activation: "vault-open",
      dependsOn: [],
      optionalDeps: [],
      permissions: [],
      contributes: { modules: [], settingsPages: [], capabilities: [] },
      defaultEnabled: false,
      selectionSource: selection.source,
      desiredEnabled: desiredEnabled({ defaultEnabled: false }, selection),
      runtimeState: "inactive",
      reasonCode: "invalid-manifest",
      missingOrDisabledDeps: [],
    };
  }

  removeInvalidManifest(id: string): void {
    this.invalidManifests.delete(id);
  }

  state(id: string): PluginState | undefined {
    const rt = this.plugins.get(id);
    return rt?.pendingInstall ? undefined : rt?.state;
  }

  error(id: string): string | undefined {
    return this.plugins.get(id)?.error;
  }

  cleanupError(id: string): HuhuError | undefined {
    return this.plugins.get(id)?.cleanupError;
  }

  /** 插件清单中声明的权限（内置插件的授予范围）。 */
  originOf(id: string): "builtin" | "external" {
    return this.plugins.get(id)?.entry.manifest.origin === "builtin" ? "builtin" : "external";
  }

  permissionsOf(id: string): readonly string[] {
    return this.plugins.get(id)?.entry.manifest.permissions ?? [];
  }

  isEnabled(id: string): boolean {
    return id === "kernel" || this.isRunning(id, new Set());
  }

  isAwaitingActivation(id: string): boolean {
    const rt = this.plugins.get(id);
    if (
      !rt ||
      rt.pendingInstall ||
      rt.state !== "disabled" ||
      rt.cleanupError ||
      this.disabling.has(id) ||
      this.unregistering.has(id)
    )
      return false;
    const { manifest } = rt.entry;
    return (
      manifest.activation === "on-demand" &&
      !this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest))
    );
  }

  private isRunning(id: string, visited: Set<string>): boolean {
    if (visited.has(id)) return true;
    const rt = this.plugins.get(id);
    if (!rt || rt.state !== "active" || this.disabling.has(id) || this.unregistering.has(id)) return false;
    visited.add(id);
    return rt.entry.manifest.dependsOn.every((dep) => this.isRunning(dep, visited));
  }

  status(id: string): PluginStatus | undefined {
    const rt = this.plugins.get(id);
    if (!rt) return this.invalidManifestStatus(id);
    if (rt.pendingInstall) return;
    const manifest = rt.entry.manifest;
    const { title, description, version, origin, activation, dependsOn, optionalDeps, permissions } = manifest;
    const { modules, settingsPages, capabilities } = manifest.contributes;
    const selection = this.policy.selection(id);
    const desired = desiredEnabled(manifest, selection);
    const deps = this.dependencyBlock(manifest);
    let reasonCode: PluginReasonCode | undefined;
    const active = this.isEnabled(id);
    if (!active) {
      const canWait = activation === "on-demand" && !this.disabling.has(id) && !this.unregistering.has(id);
      reasonCode = rt.cleanupError
        ? "cleanup-unconfirmed"
        : (this.policyBlock(manifest, desired, deps) ??
          (rt.state === "failed" ? "activation-failed" : canWait ? "awaiting-activation" : undefined));
    }
    const contentDigest =
      origin === "external" && reasonCode !== "read-only" ? this.policy.contentDigest?.(id) : undefined;
    return {
      id,
      title,
      description,
      version,
      origin,
      activation,
      dependsOn,
      optionalDeps,
      permissions,
      contributes: { modules, settingsPages, capabilities },
      defaultEnabled: manifest.defaultEnabled ?? false,
      selectionSource: selection.source,
      desiredEnabled: desired,
      runtimeState: active ? "active" : reasonCode === "activation-failed" ? "failed" : "inactive",
      ...(reasonCode && { reasonCode }),
      missingOrDisabledDeps: deps?.missingOrDisabledDeps ?? [],
      ...(rt.error && { error: rt.error }),
      ...(rt.entry.installationId && { installationId: rt.entry.installationId }),
      ...(contentDigest && { contentDigest }),
    };
  }

  list(): PluginStatus[] {
    return [...this.plugins.keys(), ...this.invalidManifests.keys()].flatMap((id) => {
      const status = this.status(id);
      return status ? [status] : [];
    });
  }

  selectionPlan(id: string, next: boolean | null) {
    const target = this.plugins.get(id);
    if (!target || target.pendingInstall || this.unregistering.has(id)) return;
    const enabled = next ?? target.entry.manifest.defaultEnabled ?? false;
    const alsoEnabled: string[] = [];
    const alsoDisabled: string[] = [];
    const affected = new Set([id]);
    if (enabled) {
      const visit = (plugin: string) => {
        const rt = this.plugins.get(plugin);
        if (!rt) return;
        for (const dep of rt.entry.manifest.dependsOn) {
          if (affected.has(dep)) continue;
          affected.add(dep);
          visit(dep);
          const dependency = this.plugins.get(dep);
          if (dependency && !this.wantsEnabled(dependency.entry.manifest)) alsoEnabled.push(dep);
        }
      };
      visit(id);
    }
    const changes = new Set([id, ...alsoEnabled]);
    for (const candidate of this.dependencyOrder()) {
      const rt = this.plugins.get(candidate)!;
      if (!rt.entry.manifest.dependsOn.some((dep) => changes.has(dep))) continue;
      changes.add(candidate);
      const running = rt.state === "active" || this.enabling.has(candidate) || rt.cleanupError !== undefined;
      if (!enabled && running) alsoDisabled.push(candidate);
      if (running || (enabled && this.wantsEnabled(rt.entry.manifest))) affected.add(candidate);
    }
    return { enabled, affected, alsoEnabled: alsoEnabled.sort(), alsoDisabled: alsoDisabled.sort() };
  }

  selectionChanged(ids: Iterable<string>): void {
    for (const id of ids) this.events.publish("entity.changed", { kind: "plugins", id, op: "updated" });
  }

  private wantsEnabled(manifest: PluginManifest): boolean {
    return desiredEnabled(manifest, this.policy.selection(manifest.id));
  }

  private policyBlock(
    manifest: PluginManifest,
    desired: boolean,
    deps: DependencyBlock | undefined,
  ): PluginReasonCode | undefined {
    if (!desired) return "plugin-disabled";
    return (
      deps?.reasonCode ??
      (manifest.origin === "external" ? (this.policy.admission?.(manifest.id) ?? undefined) : undefined)
    );
  }

  /** 已授权调用才可触发；并发请求共用同一次启动。 */
  activateOnDemand(id: string): Promise<PluginRuntimeState> {
    const running = this.onDemand.get(id);
    if (running) return running;
    const rt = this.plugins.get(id);
    if (rt?.entry.manifest.activation !== "on-demand")
      return Promise.resolve(this.status(id)?.runtimeState ?? "inactive");
    const pending = this.start(id, true)
      .then(async (state) => {
        if (state === "active") await this.reconcile({ ids: [id] });
        return this.status(id)?.runtimeState ?? "inactive";
      })
      .finally(() => this.onDemand.delete(id));
    this.onDemand.set(id, pending);
    return pending;
  }

  /** 启用单个插件，要求其硬依赖已经运行。 */
  enable(id: string): Promise<PluginState> {
    return this.start(id, false);
  }

  private start(id: string, onDemand: boolean): Promise<PluginState> {
    if (this.unregistering.has(id) || this.plugins.get(id)?.pendingInstall) return Promise.resolve("disabled");
    const running = this.enabling.get(id);
    if (running) return running;
    // Capture the preceding stop. A later stop waits for this enable to settle.
    const disabling = this.disabling.get(id);
    const p = Promise.resolve()
      .then(() => this.doEnable(id, disabling, onDemand))
      .finally(() => this.enabling.delete(id));
    this.enabling.set(id, p);
    return p;
  }

  private dependencyBlock(manifest: PluginManifest): DependencyBlock | undefined {
    let missing = false;
    const unavailable = new Set<string>();
    for (const dep of manifest.dependsOn) {
      const target = this.plugins.get(dep);
      if ((!target || target.pendingInstall) && !this.invalidManifests.has(dep)) missing = true;
      else if (target && this.isEnabled(dep) && this.wantsEnabled(target.entry.manifest)) continue;
      unavailable.add(dep);
    }
    if (unavailable.size)
      return {
        reasonCode: missing ? "missing-dependency" : "dependency-disabled",
        missingOrDisabledDeps: [...unavailable],
      };
  }

  private async doEnable(
    id: string,
    disabling: Promise<string[]> | undefined,
    onDemand: boolean,
  ): Promise<PluginState> {
    const rt = this.plugins.get(id);
    if (!rt) throw new Error(`未知插件：${id}`);
    if (disabling) await disabling;
    if (rt.state === "active") return "active";
    const { manifest } = rt.entry;
    if (!this.wantsEnabled(manifest) || (!onDemand && manifest.activation === "on-demand")) return "disabled";
    if (rt.cleanupError) {
      await this.releaseResources(rt);
      if (rt.cleanupError) return "disabled";
    }
    // Independently requested enables can already be in flight in the same batch.
    const pending = rt.entry.manifest.dependsOn
      .map((dep) => this.enabling.get(dep))
      .filter((enable) => enable !== undefined);
    if (pending.length) await Promise.allSettled(pending);
    if (this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest))) return "disabled";
    let applyError: Error | undefined;
    const ctx = this.root;
    const fiber = ctx.plugin({
      name: id,
      apply: async (scoped: Context) => {
        try {
          const { origin, permissions } = rt.entry.manifest;
          await rt.entry.apply(
            scoped,
            this.facade(id, scoped, {
              origin,
              grants: () => (origin === "builtin" ? permissions : (rt.entry.grantedPermissions?.() ?? [])),
            }),
          );
        } catch (e) {
          applyError = e instanceof Error ? e : new Error(String(e));
          throw e;
        }
      },
    });
    const dispose = () => fiber.dispose();
    try {
      await fiber.await?.();
    } catch (e) {
      applyError ??= e instanceof Error ? e : new Error(String(e));
    }
    if (applyError) {
      rt.dispose = dispose;
      await this.releaseResources(rt);
      return this.fail(rt, applyError.message);
    }
    // apply 可能等待异步资源，此时依赖或准入条件可能已变化。
    if (this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest))) {
      rt.dispose = dispose;
      await this.releaseResources(rt);
      return "disabled";
    }
    rt.dispose = dispose;
    rt.state = "active";
    delete rt.error;
    this.events.publish("plugin.stateChanged", { id, state: "active" });
    return "active";
  }

  /** 停用插件；依赖它的插件先被停用，返回被一并停用的 id（含自身）。 */
  disable(id: string): Promise<string[]> {
    return this.stop(id);
  }

  private stop(id: string, failure?: string): Promise<string[]> {
    const running = this.disabling.get(id);
    if (running) return running;
    const enabling = this.enabling.get(id);
    const pending = Promise.resolve()
      .then(() => this.doDisable(id, enabling, failure))
      .finally(() => this.disabling.delete(id));
    this.disabling.set(id, pending);
    return pending;
  }

  private async doDisable(
    id: string,
    enabling: Promise<PluginState> | undefined,
    failure: string | undefined,
  ): Promise<string[]> {
    const rt = this.plugins.get(id);
    if (!rt) throw new Error(`未知插件：${id}`);
    await enabling?.catch(() => undefined);
    const stopped: string[] = [];
    for (const [otherId, other] of this.plugins) {
      if (other.state === "active" && other.entry.manifest.dependsOn.includes(id))
        stopped.push(...(await this.disable(otherId)));
    }
    const changed = rt.state !== "disabled";
    rt.state = failure === undefined ? "disabled" : "failed";
    const hadCleanupError = rt.cleanupError !== undefined;
    await this.releaseResources(rt);
    if (!rt.cleanupError) {
      if (failure !== undefined) rt.error = failure;
      else delete rt.error;
    }
    if (changed || failure !== undefined || hadCleanupError || rt.cleanupError) {
      this.events.publish("plugin.stateChanged", { id, state: rt.state, ...(rt.error && { error: rt.error }) });
      stopped.push(id);
    }
    return stopped;
  }

  private async releaseResources(rt: Runtime): Promise<void> {
    try {
      await rt.dispose?.();
      delete rt.dispose;
      await rt.entry.confirmStopped?.();
      if (rt.cleanupError) {
        delete rt.cleanupError;
        delete rt.error;
      }
    } catch (error) {
      rt.cleanupError =
        error instanceof HuhuError
          ? error
          : new HuhuError("INTERNAL", "无法确认设备资源已回收", { retryable: false, details: { outcome: "unknown" } });
      rt.error = rt.cleanupError.message;
    }
  }

  /** 运行期故障（例如外部扩展进程崩溃）：标记 failed 并释放资源，状态页显示原因并允许重试。 */
  async markFailed(id: string, error: string): Promise<void> {
    const rt = this.plugins.get(id);
    if (!rt || rt.state !== "active") return;
    await this.stop(id, error);
  }

  /** 卸载外部扩展时移除注册（先停用）。 */
  async unregister(id: string, beforeRemove?: () => Promise<void>): Promise<void> {
    const running = this.unregistering.get(id);
    if (running) return running;
    const rt = this.plugins.get(id);
    if (!rt) return beforeRemove?.();
    const pending = (rt.pendingInstall ? Promise.resolve<string[]>([]) : this.disable(id))
      .then(async (stopped) => {
        for (const plugin of [id, ...stopped]) {
          const error = this.cleanupError(plugin);
          if (error) throw error;
        }
        await beforeRemove?.();
        this.plugins.delete(id);
        this.onUnregister?.(id);
      })
      .finally(() => this.unregistering.delete(id));
    this.unregistering.set(id, pending);
    return pending;
  }

  has(id: string): boolean {
    return this.plugins.has(id);
  }

  /** 注册时回调（Engine 用它把清单声明的能力登记给注册表）。 */
  onRegister?: (manifest: PluginManifest, pendingInstall: boolean) => void;
  onUnregister?: (id: string) => void;

  private dependencyOrder(): string[] {
    const visited = new Set<string>();
    const order: string[] = [];
    const visit = (id: string) => {
      const rt = this.plugins.get(id);
      if (!rt || visited.has(id)) return;
      visited.add(id);
      for (const dep of rt.entry.manifest.dependsOn) visit(dep);
      order.push(id);
    };
    for (const id of this.plugins.keys()) visit(id);
    return order;
  }

  /** 按硬依赖拓扑更新指定插件和受其变化影响的依赖者。 */
  reconcile(scope: ReconcileScope = {}): Promise<void> {
    const ids = scope.ids && new Set(scope.ids);
    const run = this.reconciliation.then(async () => {
      const selected = new Set<string>();
      for (const id of this.dependencyOrder()) {
        const rt = this.plugins.get(id);
        if (!rt || rt.pendingInstall || this.unregistering.has(id)) continue;
        const { manifest } = rt.entry;
        if (scope.origin === "builtin" && manifest.origin !== "builtin") continue;
        const requested = (!scope.origin || manifest.origin === scope.origin) && (!ids || ids.has(id));
        if (!requested && !manifest.dependsOn.some((dep) => selected.has(dep))) continue;
        selected.add(id);
        const block = this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest));
        if (block) {
          const ownsResources = rt.state === "active" || this.enabling.has(id) || rt.cleanupError;
          if (ownsResources || (block === "plugin-disabled" && rt.state === "failed")) await this.disable(id);
        } else if (rt.state !== "active" && manifest.activation === "vault-open") {
          await this.enable(id);
        } else if (rt.cleanupError || (ids?.has(id) && rt.state === "failed")) {
          await this.disable(id);
        }
      }
    });
    this.reconciliation = run.catch(() => undefined);
    return run;
  }

  async disposeAll(): Promise<void> {
    await this.reconciliation;
    for (const id of this.dependencyOrder().reverse()) await this.disable(id);
  }

  private fail(rt: Runtime, message: string): PluginState {
    rt.state = "failed";
    rt.error = rt.cleanupError?.message ?? message;
    this.events.publish("plugin.stateChanged", { id: rt.entry.manifest.id, state: "failed", error: message });
    return "failed";
  }
}
