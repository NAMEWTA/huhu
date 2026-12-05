import { desiredEnabled, findDependencyCycle, HuhuError, type PluginManifest, type PluginReasonCode, type PluginRuntimeState, type PluginSelection, type PluginStatus } from "@huhu/contracts";
import type { Context } from "@huhu/cordis";
import type { EventBus, HuhuApi, PluginFacade } from "./context.js";

export type PluginState = "active" | "disabled" | "failed";

export interface PluginEntry {
  manifest: PluginManifest;
  apply: (ctx: Context, api: HuhuApi) => void | Promise<void>;
  /** Host-supplied current grants for an external plugin. */
  grantedPermissions?: () => readonly string[];
  /** 确认由 Engine 托管的设备资源已停止。可在停用状态下重试。 */
  confirmStopped?: () => Promise<void>;
}

interface Runtime {
  entry: PluginEntry;
  state: PluginState;
  error?: string;
  dispose?: () => Promise<void>;
  cleanupError?: HuhuError;
}

interface DependencyBlock {
  reasonCode: Extract<PluginReasonCode, "missing-dependency" | "dependency-disabled">;
  missingOrDisabledDeps: string[];
}

export type PluginAdmission = Extract<PluginReasonCode, "untrusted" | "hash-mismatch" | "read-only">;

interface PluginPolicy {
  selection(id: string): PluginSelection;
  admission?(id: string): PluginAdmission | null;
}

interface ReconcileScope {
  origin?: PluginManifest["origin"];
  ids?: readonly string[];
}

/** 按 dependsOn 拓扑启停插件；停用先拒绝新调用，再释放作用域。 */
export class PluginManager {
  private readonly plugins = new Map<string, Runtime>();
  private readonly enabling = new Map<string, Promise<PluginState>>();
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
    this.plugins.set(id, { entry, state: "disabled" });
  }

  state(id: string): PluginState | undefined {
    return this.plugins.get(id)?.state;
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
    return id === "kernel" || this.plugins.get(id)?.state === "active";
  }

  status(id: string): PluginStatus | undefined {
    const rt = this.plugins.get(id);
    if (!rt) return;
    const manifest = rt.entry.manifest;
    const { title, description, version, origin, activation, dependsOn, optionalDeps, permissions, defaultEnabled = false } = manifest;
    const { modules, settingsPages, capabilities } = manifest.contributes;
    const selection = this.policy.selection(id);
    const desired = desiredEnabled(manifest, selection);
    const deps = this.dependencyBlock(manifest);
    let reasonCode: PluginReasonCode | undefined;
    if (rt.state !== "active") {
      reasonCode = rt.cleanupError
        ? "cleanup-unconfirmed"
        : this.policyBlock(manifest, desired, deps) ?? (rt.state === "failed" ? "activation-failed" : activation === "on-demand" ? "awaiting-activation" : undefined);
    }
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
      defaultEnabled,
      selectionSource: selection.source,
      desiredEnabled: desired,
      runtimeState: rt.state === "active" ? "active" : reasonCode === "activation-failed" ? "failed" : "inactive",
      ...(reasonCode && { reasonCode }),
      missingOrDisabledDeps: deps?.missingOrDisabledDeps ?? [],
      ...(rt.error && { error: rt.error }),
    };
  }

  list(): PluginStatus[] {
    return Array.from(this.plugins.keys(), (id) => this.status(id)!);
  }

  private wantsEnabled(manifest: PluginManifest): boolean {
    return desiredEnabled(manifest, this.policy.selection(manifest.id));
  }

  private policyBlock(manifest: PluginManifest, desired: boolean, deps: DependencyBlock | undefined): PluginReasonCode | undefined {
    if (!desired) return "plugin-disabled";
    return deps?.reasonCode ?? (manifest.origin === "external" ? this.policy.admission?.(manifest.id) ?? undefined : undefined);
  }

  /** 已授权调用才可触发；并发请求共用同一次启动。 */
  async activateOnDemand(id: string): Promise<PluginRuntimeState> {
    const rt = this.plugins.get(id);
    if (!rt) return "inactive";
    if (rt.entry.manifest.activation === "on-demand" && (await this.start(id, true)) === "active") {
      await this.reconcile({ ids: [id] });
    }
    return this.status(id)?.runtimeState ?? "inactive";
  }

  /** 启用单个插件，要求其硬依赖已经运行。 */
  enable(id: string): Promise<PluginState> {
    return this.start(id, false);
  }

  private start(id: string, onDemand: boolean): Promise<PluginState> {
    if (this.unregistering.has(id)) return Promise.resolve("disabled");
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
      if (!target) missing = true;
      else if (target.state === "active" && !this.disabling.has(dep) && this.wantsEnabled(target.entry.manifest)) continue;
      unavailable.add(dep);
    }
    if (unavailable.size) return { reasonCode: missing ? "missing-dependency" : "dependency-disabled", missingOrDisabledDeps: [...unavailable] };
  }

  private async doEnable(id: string, disabling: Promise<string[]> | undefined, onDemand: boolean): Promise<PluginState> {
    const rt = this.plugins.get(id);
    if (!rt) throw new Error(`未知插件：${id}`);
    if (disabling) await disabling;
    if (rt.state === "active") return "active";
    const { manifest } = rt.entry;
    if (!this.wantsEnabled(manifest) || (!onDemand && manifest.activation === "on-demand")) return "disabled";
    if (rt.cleanupError) {
      await this.confirmStopped(rt);
      if (rt.cleanupError) return "disabled";
    }
    // Independently requested enables can already be in flight in the same batch.
    const pending = rt.entry.manifest.dependsOn.map((dep) => this.enabling.get(dep)).filter((enable) => enable !== undefined);
    if (pending.length) await Promise.allSettled(pending);
    if (this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest))) return "disabled";
    let applyError: Error | undefined;
    const ctx = this.root;
    const fiber = ctx.plugin({
      name: id,
      apply: async (scoped: Context) => {
        try {
          const { origin, permissions } = rt.entry.manifest;
          await rt.entry.apply(scoped, this.facade(id, scoped, { origin, grants: () => (origin === "builtin" ? permissions : (rt.entry.grantedPermissions?.() ?? [])) }));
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
      await dispose(); // 回滚已注册的资源
      return this.fail(rt, applyError.message);
    }
    // apply 可能等待异步资源，此时依赖或准入条件可能已变化。
    if (this.policyBlock(manifest, this.wantsEnabled(manifest), this.dependencyBlock(manifest))) {
      await dispose();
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
    const running = this.disabling.get(id);
    if (running) return running;
    const pending = this.doDisable(id).finally(() => this.disabling.delete(id));
    this.disabling.set(id, pending);
    return pending;
  }

  private async doDisable(id: string): Promise<string[]> {
    const rt = this.plugins.get(id);
    if (!rt) throw new Error(`未知插件：${id}`);
    await this.enabling.get(id)?.catch(() => undefined); // 等进行中的启用结束，再停用
    const stopped: string[] = [];
    for (const [otherId, other] of this.plugins) {
      if (other.state === "active" && other.entry.manifest.dependsOn.includes(id)) stopped.push(...(await this.disable(otherId)));
    }
    const changed = rt.state !== "disabled";
    if (changed) {
      // 先标记为非活动（Dispatcher 据此拒绝新调用），再释放作用域
      rt.state = "disabled";
      await rt.dispose?.();
      delete rt.dispose;
      if (!rt.cleanupError) delete rt.error;
    }
    const hadCleanupError = rt.cleanupError !== undefined;
    if (rt.entry.confirmStopped) await this.confirmStopped(rt);
    if (changed || hadCleanupError || rt.cleanupError) {
      this.events.publish("plugin.stateChanged", { id, state: "disabled", ...(rt.cleanupError && { error: rt.cleanupError.message }) });
      stopped.push(id);
    }
    return stopped;
  }

  private async confirmStopped(rt: Runtime): Promise<void> {
    try {
      await rt.entry.confirmStopped?.();
      if (rt.cleanupError) {
        delete rt.cleanupError;
        delete rt.error;
      }
    } catch (error) {
      rt.cleanupError = error instanceof HuhuError ? error : new HuhuError("INTERNAL", "无法确认设备资源已回收", { retryable: false, details: { outcome: "unknown" } });
      rt.error = rt.cleanupError.message;
    }
  }

  /** 运行期故障（例如外部扩展进程崩溃）：标记 failed 并释放资源，状态页显示原因并允许重试。 */
  async markFailed(id: string, error: string): Promise<void> {
    const rt = this.plugins.get(id);
    if (!rt || rt.state !== "active") return;
    rt.state = "failed";
    rt.error = error;
    await rt.dispose?.();
    delete rt.dispose;
    this.events.publish("plugin.stateChanged", { id, state: "failed", error });
  }

  /** 卸载外部扩展时移除注册（先停用）。 */
  async unregister(id: string): Promise<void> {
    const running = this.unregistering.get(id);
    if (running) return running;
    if (!this.plugins.has(id)) return;
    const pending = this.disable(id)
      .then(() => {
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
        if (!rt || this.unregistering.has(id)) continue;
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
    rt.error = message;
    this.events.publish("plugin.stateChanged", { id: rt.entry.manifest.id, state: "failed", error: message });
    return "failed";
  }
}
