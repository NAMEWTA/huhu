import { type McpDirectoryEntry } from "@huhu/kernel";
import { errors, type McpSource, type McpSourceCatalog } from "@huhu/contracts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  PromptListChangedNotificationSchema,
  ResourceListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { discoverCatalog } from "./catalog.js";
import type { McpSourceStore } from "./store.js";
import packageInfo from "../../package.json" with { type: "json" };
import { GroupStdioTransport } from "./stdio.js";
import type { ProcessExit } from "../shared/source-view.js";
import { sourceTransport } from "./transport.js";
import type { McpCredentialMaterial, McpCredentials } from "./credentials.js";

export const initializeMs = 6_000;
export const discoverMs = 8_000;
export type Catalog = {
  fingerprint: string;
  catalogRevision: number;
  entries: McpDirectoryEntry[];
  state: McpSourceCatalog["state"];
  checkedAt: string;
  diagnostic: string | null;
  exit?: ProcessExit | undefined;
};
export type Connection = {
  fingerprint: string;
  lifetime: AbortSignal;
  discovered: boolean;
  close(): Promise<void>;
  ready: Promise<Client>;
  exit(): ProcessExit | undefined;
  renewAuthentication(): Promise<void>;
  detach?: () => void;
  refresh?: Promise<Catalog>;
  refreshAgain?: true;
};
export async function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    void promise.catch(() => undefined);
    throw signal.reason;
  }
  let abort!: () => void;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

interface ConnectionContext {
  retiring: ReadonlyMap<string, Promise<void>>;
  closing: Set<Promise<void>>;
  store: McpSourceStore;
  credentials: McpCredentials | undefined;
  endpoint(): string | null | undefined;
}
export function connectSource(
  context: ConnectionContext,
  source: McpSource,
  scope: AbortSignal,
  changed?: () => void,
): Connection {
  const owner = new AbortController();
  const lifetime = AbortSignal.any([scope, owner.signal]);
  const client = new Client({ name: "huhu", version: packageInfo.version });
  let stdio: GroupStdioTransport | undefined;
  let material: McpCredentialMaterial | undefined;
  const renewAuthentication = async () => {
    if (material?.kind === "oauth" && material.expiresAt !== null && material.expiresAt <= Date.now() + 5_000) {
      material = await context.credentials?.values(source, lifetime);
    }
  };
  let closed: Promise<void> | undefined;
  const abort = () => {
    void close();
  };
  const close = () => {
    scope.removeEventListener("abort", abort);
    if (!closed) {
      owner.abort();
      closed = Promise.resolve()
        .then(() => client.close())
        .catch(() => undefined);
      context.closing.add(closed);
      void closed.finally(() => context.closing.delete(closed!));
    }
    return closed;
  };
  scope.addEventListener("abort", abort, { once: true });
  if (changed) {
    client.setNotificationHandler(ToolListChangedNotificationSchema, changed);
    client.setNotificationHandler(ResourceListChangedNotificationSchema, changed);
    client.setNotificationHandler(PromptListChangedNotificationSchema, changed);
  }
  const ready = (async () => {
    const handshake = AbortSignal.any([lifetime, AbortSignal.timeout(initializeMs)]);
    try {
      const retiring = context.retiring.get(source.sourceId);
      if (retiring) await untilAborted(retiring, handshake);
      material = await untilAborted(Promise.resolve(context.credentials?.values(source, handshake)), handshake);
      handshake.throwIfAborted();
      const transport = sourceTransport(source, context.endpoint, () => material);
      if (transport instanceof GroupStdioTransport) stdio = transport;
      await untilAborted(client.connect(transport, { signal: handshake, timeout: initializeMs }), handshake);
      lifetime.throwIfAborted();
      return client;
    } catch (error) {
      await close();
      if (
        source.configuration.transport === "stdio" &&
        (stdio?.exit?.error === "ENOENT" || (error instanceof Error && "code" in error && error.code === "ENOENT"))
      ) {
        throw errors.invalidInput("找不到 MCP stdio 程序或工作目录");
      }
      throw error;
    }
  })();
  return {
    fingerprint: context.store.fingerprint(source),
    lifetime,
    discovered: false,
    close,
    ready,
    renewAuthentication,
    exit: () => stdio?.exit,
  };
}

export async function fetchCatalog(connection: Connection): Promise<McpDirectoryEntry[]> {
  const client = await connection.ready;
  const signal = AbortSignal.any([connection.lifetime, AbortSignal.timeout(discoverMs)]);
  await untilAborted(connection.renewAuthentication(), signal);
  return discoverCatalog(client, signal);
}
