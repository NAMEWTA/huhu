import { randomUUID } from "node:crypto";
import { createServer, type RequestListener, type Server } from "node:http";
import { isIP, type AddressInfo } from "node:net";
import { networkInterfaces } from "node:os";
import { errors } from "@huhu/contracts";
import { BlockedHttpPort, closeHttp, listenHttp } from "./listen-http.js";

export interface WebListenerConfig {
  mode: "local" | "lan";
  /** 0 由系统分配端口。 */
  port: number;
}

export interface ExplicitWebListenerConfig {
  mode: "explicit";
  bind: string;
  port: number;
}

type ListenerConfig = WebListenerConfig | ExplicitWebListenerConfig;

interface WebAddress {
  url: string;
  interfaceName: string | null;
}

type ListenerError =
  | "port-in-use"
  | "address-unavailable"
  | "permission-denied"
  | "browser-blocked-port"
  | "bind-failed";

export type WebListenerStatus<C extends ListenerConfig = WebListenerConfig> =
  | { state: "stopped" }
  | { state: "error"; config: C; reason: ListenerError }
  | { state: "running"; config: C; generation: string; port: number; addresses: WebAddress[] };

interface Binding<C extends ListenerConfig> {
  server: Server;
  config: C;
  generation: string;
  address: AddressInfo;
  closeStreams?: () => void;
}

async function bind(
  handler: RequestListener,
  port: number,
  host: string,
): Promise<{ server: Server; address: AddressInfo }> {
  const server = createServer(handler);
  const address = await listenHttp(server, host, port);
  return { server, address };
}

function bindError(error: unknown): ListenerError {
  if (error instanceof BlockedHttpPort) return "browser-blocked-port";
  switch ((error as NodeJS.ErrnoException | null)?.code) {
    case "EADDRINUSE":
      return "port-in-use";
    case "EADDRNOTAVAIL":
    case "EAFNOSUPPORT":
      return "address-unavailable";
    case "EACCES":
    case "EPERM":
      return "permission-denied";
    default:
      return "bind-failed";
  }
}

/** Web 监听与回环控制端口独立。宿主提供 Web 路由，启用和关闭均按请求序列执行。 */
export class WebListener<C extends ListenerConfig = WebListenerConfig> {
  private binding: Binding<C> | undefined;
  private failure: { config: C; reason: ListenerError } | undefined;
  private pending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly handler: RequestListener,
    private readonly interfaces = networkInterfaces,
    private readonly onBound?: (server: Server, generation: string) => () => void,
  ) {}

  private network?: ReturnType<typeof networkInterfaces>;

  // 一次同步状态投影只枚举一次，下一个事件循环即可看到断网或网卡变更。
  private displayInterfaces() {
    if (!this.network) {
      // Interface names and additional LAN addresses are optional display metadata.
      // A failed enumeration neither invalidates the bound address nor changes listener ownership.
      try {
        this.network = this.interfaces();
      } catch {
        this.network = {};
      }
      queueMicrotask(() => {
        delete this.network;
      });
    }
    return this.network;
  }

  status(): WebListenerStatus<C> {
    const active = this.binding;
    if (!active)
      return this.failure
        ? { state: "error", config: { ...this.failure.config }, reason: this.failure.reason }
        : { state: "stopped" };
    const { port, family, address } = active.address;
    if (active.config.mode === "explicit" && address !== "::" && address !== "0.0.0.0") {
      const host = family === "IPv6" ? `[${address}]` : address;
      const entry = Object.entries(this.displayInterfaces()).find(([, addresses]) =>
        addresses?.some((item) => !item.internal && item.address === address),
      );
      return {
        state: "running",
        config: { ...active.config },
        generation: active.generation,
        port,
        addresses: [{ url: `http://${host}:${port}`, interfaceName: entry?.[0] ?? null }],
      };
    }
    const addresses: WebAddress[] = [{ url: `http://127.0.0.1:${port}`, interfaceName: null }];
    if (active.config.mode !== "local") {
      if (family === "IPv6") addresses.push({ url: `http://[::1]:${port}`, interfaceName: null });
      for (const [interfaceName, entries] of Object.entries(this.displayInterfaces())) {
        for (const ip of entries ?? []) {
          if (ip.internal || (ip.family === "IPv6" && (family !== "IPv6" || ip.scopeid || ip.address.includes("%"))))
            continue;
          const host = ip.family === "IPv6" ? `[${ip.address}]` : ip.address;
          addresses.push({ url: `http://${host}:${port}`, interfaceName });
        }
      }
    }
    return { state: "running", config: { ...active.config }, generation: active.generation, port, addresses };
  }

  async start(config: C): Promise<WebListenerStatus<C>> {
    const options = { ...config };
    if (options.mode === "explicit") {
      if (isIP(options.bind) === 0) throw errors.invalidInput("Web 监听 IP 地址无效");
    } else if (options.mode !== "local" && options.mode !== "lan") throw errors.invalidInput("Web 监听范围无效");
    if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535)
      throw errors.invalidInput("Web 服务端口无效");
    return this.enqueue(async () => {
      const active = this.binding;
      if (
        active?.config.mode === options.mode &&
        active.config.port === options.port &&
        (options.mode !== "explicit" || (active.config.mode === "explicit" && active.config.bind === options.bind))
      )
        return this.status();
      await this.stopBinding();
      try {
        const bound = await this.bindMode(options);
        const generation = randomUUID();
        try {
          const closeStreams = this.onBound?.(bound.server, generation);
          this.binding = { ...bound, config: options, generation, ...(closeStreams ? { closeStreams } : {}) };
        } catch (error) {
          await closeHttp(bound.server);
          throw error;
        }
      } catch (error) {
        this.failure = { config: options, reason: bindError(error) };
      }
      return this.status();
    });
  }

  stop(): Promise<WebListenerStatus<C>> {
    return this.enqueue(async () => {
      await this.stopBinding();
      return this.status();
    });
  }

  private async bindMode(config: C): Promise<{ server: Server; address: AddressInfo }> {
    if (config.mode === "explicit") return bind(this.handler, config.port, config.bind);
    if (config.mode === "local") return bind(this.handler, config.port, "127.0.0.1");
    try {
      return await bind(this.handler, config.port, "::");
    } catch (error) {
      if (bindError(error) !== "address-unavailable") throw error;
      return bind(this.handler, config.port, "0.0.0.0");
    }
  }

  private async stopBinding(): Promise<void> {
    delete this.network;
    this.failure = undefined;
    if (!this.binding) return;
    const binding = this.binding;
    this.binding = undefined;
    try {
      binding.closeStreams?.();
    } finally {
      await closeHttp(binding.server);
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.pending.then(operation);
    this.pending = next.catch(() => undefined);
    return next;
  }
}
