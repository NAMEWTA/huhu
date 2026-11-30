import { Context } from "@huhu/cordis";
import { errors, type EventPayload, type EventType, type HuhuEvent } from "@huhu/contracts";
import type { SemanticRepository, SystemDeletion, VaultFiles, VaultIndex } from "@huhu/vault";
import type { CapabilityDefinition, CapabilityRegistry } from "./capabilities/define.js";

export { Context };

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
    const event: HuhuEvent<T> = { id: `evt-${++this.counter}`, vaultId: this.vaultId(), type, at: this.now().toISOString(), payload };
    for (const l of this.listeners) {
      try {
        l(event as HuhuEvent);
      } catch {
        // 订阅者异常不得影响发布者与其他订阅者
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
  defineCapability<I, O>(def: CapabilityDefinition<I, O>): void;
  events: Pick<EventBus, "publish" | "subscribe">;
  call(capability: string, input: unknown, opts?: { idempotencyKey?: string; signal?: AbortSignal }): Promise<unknown>;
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
  call: (caller: `plugin:${string}`, capability: string, input: unknown, idempotencyKey?: string, signal?: AbortSignal) => Promise<unknown>;
}

/** 创建绑定了 HUHU 门面的根上下文；`forPlugin` 为每个插件生成带其身份的门面。 */
export function createHuhuContext(deps: RootDeps): { root: Context; facade: (pluginId: string, ctx: Context) => HuhuApi; getService<T>(name: string): T | undefined } {
  const root = new Context();
  const services = new Map<string, unknown>();
  const facade = (pluginId: string, ctx: Context): HuhuApi => ({
    // 订阅挂到插件作用域，停用后不再收到事件
    events: {
      publish: (type, payload) => deps.events.publish(type, payload),
      subscribe: (fn: (e: HuhuEvent) => void) => {
        let off: (() => void) | undefined;
        ctx.effect(() => {
          off = deps.events.subscribe(fn);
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
    defineCapability(def) {
      if (def.plugin !== pluginId) throw errors.permissionDenied(`${def.name}（插件 ${pluginId} 不能注册属于 ${def.plugin} 的能力）`);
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
