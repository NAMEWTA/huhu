import { Context } from "@huhu/cordis";
import {
  errors,
  EVENT_PAYLOADS,
  isAutomationPlanEvent,
  type EventPayload,
  type EventType,
  type HuhuEvent,
} from "@huhu/contracts";
import type { SemanticRepository, SystemDeletion, VaultFiles, VaultIndex } from "@huhu/vault";
import type { CapabilityDefinition, CapabilityRegistry } from "./capabilities/define.js";

export { Context };

/** Internal coalescing boundary for a single already-committed native creation batch.
 * Not a wire payload, permission, or public publish option. */
export interface PreparedFilePublication {
  afterPublication(callback: () => unknown): void;
}
const preparedFilePublications = new WeakMap<HuhuEvent, PreparedFilePublication>();

/** 事件总线：Engine 在提交成功后发布；订阅者（WS 推送、插件）自行过滤。 */
export class EventBus {
  private readonly listeners = new Set<(e: HuhuEvent) => void>();
  private counter = 0;

  constructor(
    private readonly vaultId: () => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  subscribe(fn: (e: HuhuEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  publish<T extends EventType>(type: T, payload: EventPayload<T>): HuhuEvent<T> {
    return this.deliver(type, payload);
  }

  /** Only the prepared watcher creation path owns this call. Every event is
   * still constructed, sequenced and delivered through the ordinary bus at
   * publication time, including the actual current subscriber filters. */
  async publishPreparedFiles(paths: readonly string[], beforeFile: (path: string) => void): Promise<void> {
    const callbacks = new Set<() => unknown>();
    let completed = false;
    const failed = () => console.error("[huhu] prepared file publication completion failed");
    const notify = (callback: () => unknown) => {
      try {
        const result = callback();
        if (result && typeof result === "object") void Promise.resolve(result).catch(failed);
      } catch {
        failed();
      }
    };
    const batch: PreparedFilePublication = Object.freeze({
      afterPublication(callback: () => unknown) {
        if (completed) queueMicrotask(() => notify(callback));
        else callbacks.add(callback);
      },
    });
    let started = performance.now();
    let rows = 0;
    try {
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i]!;
        beforeFile(path);
        this.deliver("vault.fileChanged", { path, change: "created" }, batch);
        rows++;
        if (i + 1 < paths.length && (rows >= 32 || performance.now() - started >= 8)) {
          await new Promise<void>((resolve) => setImmediate(resolve));
          started = performance.now();
          rows = 0;
        }
      }
    } finally {
      completed = true;
      for (const callback of callbacks) notify(callback);
      callbacks.clear();
    }
  }

  private deliver<T extends EventType>(
    type: T,
    payload: EventPayload<T>,
    batch?: PreparedFilePublication,
  ): HuhuEvent<T> {
    const id = `evt-${++this.counter}`;
    const diagnosticType = typeof type === "string" && Object.hasOwn(EVENT_PAYLOADS, type) ? type : "unknown";
    const event: HuhuEvent<T> = { id, vaultId: this.vaultId(), type, at: this.now().toISOString(), payload };
    if (batch) preparedFilePublications.set(event as HuhuEvent, batch);
    // 只记录事件类型和序号，不泄露载荷或订阅者异常中的凭据。
    const failed = () => console.error(`[huhu] event subscriber failed (${diagnosticType}, ${id})`);
    for (const l of this.listeners) {
      try {
        const result: unknown = l(event as HuhuEvent);
        if (result && typeof result === "object") void Promise.resolve(result).catch(failed);
      } catch {
        failed();
      }
    }
    return event;
  }
}

/** 插件作用域内可用的 HUHU 门面；资源随作用域自动释放。 */
export interface VaultServices {
  repo: SemanticRepository;
  files: VaultFiles;
  index: VaultIndex;
  deletion: SystemDeletion;
  vaultId: string;
  /** 运行状态目录（通常是 `<vault>/.huhu`；Vault 不可写、只读打开时在系统临时目录）。插件把自己的状态放在这里，而不是自己拼 `.huhu`。 */
  stateDir: string;
}

export interface HuhuApi {
  vault: VaultServices;
  /** 插件间进程内服务，随提供者作用域注册和注销。 */
  provide(name: string, service: unknown): void;
  service<T>(name: string): T | undefined;
  provideScoped<T>(name: string, factory: (binding: ScopedServiceBinding) => T): ServiceCleanup;
  useService<T>(
    name: string,
    setup: (service: T, binding: ScopedServiceBinding) => void | ServiceCleanup | Promise<void | ServiceCleanup>,
  ): ServiceCleanup;
  defineCapability<I, O>(def: CapabilityDefinition<I, O>): void;
  events: Pick<EventBus, "publish"> & {
    subscribe(fn: (event: HuhuEvent, prepared?: PreparedFilePublication) => void): () => void;
  };
  call(capability: string, input: unknown, opts?: { idempotencyKey?: string; signal?: AbortSignal }): Promise<unknown>;
}

type ServiceCleanup = () => void | Promise<void>;

export interface ScopedPluginIdentity {
  readonly vaultId: string;
  readonly pluginId: string;
  readonly origin: "builtin" | "external";
  readonly generation: number;
  readonly grants: readonly string[];
}

export interface ScopedServiceBinding {
  readonly consumer: ScopedPluginIdentity;
  readonly provider: ScopedPluginIdentity;
  readonly signal: AbortSignal;
  assertActive(): void;
  onDispose(cleanup: ServiceCleanup): void;
}

export interface PluginScopeAuthority {
  origin: ScopedPluginIdentity["origin"];
  grants(): readonly string[];
}

export type PluginFacade = (pluginId: string, ctx: Context, authority?: PluginScopeAuthority) => HuhuApi;

interface ScopedProvider<T> {
  identity: ScopedPluginIdentity;
  context: Context;
  factory(binding: ScopedServiceBinding): T;
}

const scopedServiceKey = (name: string) => `huhu.scoped:${name}`;

function connectScopedService<T>(
  name: string,
  context: Context,
  consumerContext: Context,
  consumer: ScopedPluginIdentity,
  setup: (service: T, binding: ScopedServiceBinding) => void | ServiceCleanup | Promise<void | ServiceCleanup>,
) {
  const provider = context.get(scopedServiceKey(name)) as ScopedProvider<T> | undefined;
  if (!provider) return;
  const generation = context.fiber.uid;
  if (generation === null) return;
  const controller = new AbortController();
  const cleanups = new Set<ServiceCleanup>();
  const binding: ScopedServiceBinding = Object.freeze({
    consumer,
    provider: provider.identity,
    signal: controller.signal,
    assertActive() {
      controller.signal.throwIfAborted();
      if (
        context.fiber.uid !== generation ||
        consumerContext.fiber.uid !== consumer.generation ||
        provider.context.fiber.uid !== provider.identity.generation ||
        context.get(scopedServiceKey(name)) !== provider
      ) {
        throw errors.pluginDisabled(provider.identity.pluginId);
      }
    },
    onDispose(cleanup: ServiceCleanup) {
      binding.assertActive();
      cleanups.add(cleanup);
    },
  });
  const dispose = context.effect(
    () => async () => {
      controller.abort();
      const tasks = [...cleanups].reverse().map(async (cleanup) => cleanup());
      cleanups.clear();
      for (const result of await Promise.allSettled(tasks)) {
        if (result.status === "rejected") context.logger.error(result.reason);
      }
    },
    `huhu.useService(${name})`,
  );

  // A pending setup must not keep Cordis from unloading the dependent and aborting the binding.
  void (async () => {
    try {
      binding.assertActive();
      const cleanup = await setup(provider.factory(binding), binding);
      if (!cleanup) return;
      if (binding.signal.aborted) await cleanup();
      else cleanups.add(cleanup);
    } catch (error) {
      if (error !== binding.signal.reason) context.logger.error(error);
      await dispose();
    }
  })();
}

declare module "@huhu/cordis" {
  interface Context {
    huhu: HuhuApi;
  }
}

export interface RootDeps {
  registry: CapabilityRegistry;
  events: EventBus;
  vault: VaultServices;
  call: (
    caller: `plugin:${string}`,
    capability: string,
    input: unknown,
    idempotencyKey?: string,
    signal?: AbortSignal,
  ) => Promise<unknown>;
}

/** 创建绑定了 HUHU 门面的根上下文；`forPlugin` 为每个插件生成带其身份的门面。 */
export function createHuhuContext(deps: RootDeps): {
  root: Context;
  facade: PluginFacade;
  getService<T>(name: string): T | undefined;
} {
  const root = new Context();
  const services = new Map<string, unknown>();
  const facade: PluginFacade = (pluginId, ctx, authority) => ({
    // 订阅挂到插件作用域，停用后不再收到事件
    events: {
      publish: (type, payload) => {
        if (isAutomationPlanEvent(type, payload) && pluginId !== "automations")
          throw errors.permissionDenied("发布计划变更");
        return deps.events.publish(type, payload);
      },
      subscribe: (fn: (e: HuhuEvent, prepared?: PreparedFilePublication) => void) => {
        let off: (() => void) | undefined;
        ctx.effect(() => {
          off = deps.events.subscribe((event) => {
            if (isAutomationPlanEvent(event.type, event.payload)) {
              if (
                event.payload.sourcePlugin !== pluginId ||
                !authority ||
                (authority.origin === "external" && !authority.grants().includes("automations.register"))
              )
                return;
            }
            // Only the built-in Notes consumer owns this coalescing hint.
            // External/plugin subscribers keep their exact ordinary event callback.
            const prepared =
              pluginId === "notes" && authority?.origin === "builtin" ? preparedFilePublications.get(event) : undefined;
            return prepared ? fn(event, prepared) : fn(event);
          });
          return () => off?.();
        });
        return () => off?.();
      },
    },
    vault: deps.vault,
    provide(name, service) {
      if (services.has(name)) throw new Error(`服务重复提供：${name}`);
      ctx.effect(() => {
        services.set(name, service);
        return () => {
          if (services.get(name) === service) services.delete(name);
        };
      });
    },
    service: <T>(name: string) => services.get(name) as T | undefined,
    provideScoped(name, factory) {
      if (!name.startsWith(`${pluginId}.`) || name.length === pluginId.length + 1) throw errors.permissionDenied(name);
      const identity = scopedIdentity(pluginId, ctx, deps.vault.vaultId, authority);
      return ctx.provide(scopedServiceKey(name), { identity, context: ctx, factory });
    },
    useService(name, setup) {
      const identity = scopedIdentity(pluginId, ctx, deps.vault.vaultId, authority);
      const fiber = ctx.inject([scopedServiceKey(name)], (context) =>
        connectScopedService(name, context, ctx, identity, setup),
      );
      return () => fiber.dispose();
    },
    defineCapability(def) {
      if (def.plugin !== pluginId)
        throw errors.permissionDenied(`${def.name}（插件 ${pluginId} 不能注册属于 ${def.plugin} 的能力）`);
      ctx.effect(() => deps.registry.register(def));
    },
    call: async (capability, input, opts) => {
      opts?.signal?.throwIfAborted();
      const r = await deps.call(`plugin:${pluginId}`, capability, input, opts?.idempotencyKey, opts?.signal);
      return r;
    },
  });
  return { root, facade, getService: <T>(name: string) => services.get(name) as T | undefined };
}

function scopedIdentity(
  pluginId: string,
  ctx: Context,
  vaultId: string,
  authority: PluginScopeAuthority | undefined,
): ScopedPluginIdentity {
  const generation = ctx.fiber.uid;
  if (!authority || !generation) throw errors.permissionDenied(pluginId);
  return Object.freeze({
    pluginId,
    vaultId,
    origin: authority.origin,
    generation,
    get grants() {
      return Object.freeze([...authority.grants()]);
    },
  });
}
