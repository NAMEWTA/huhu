import enginePackage from "../package.json" with { type: "json" };
import { createEnginePublicHost } from "./public-host.js";
import {
  McpSessionResources,
  startEngineServer,
  type Dispatcher,
  type EventBus,
  type ExternalMcpTools,
  type KnowledgeAccessGate,
  type RunningServer,
} from "@huhu/kernel";
import { MCP_SOURCES_SERVICE } from "@huhu/plugin-mcp/engine";
import type { EngineMode } from "@huhu/vault";
import type { BuiltinEngineContext } from "./builtin-engine-registry.js";

// Both hosts share one MCP resource table. Prepare the public generation before
// builtin activation, but bind the private listener only after reconciliation.
export function createBootTransport(
  context: BuiltinEngineContext,
  real: Dispatcher,
  events: EventBus,
  knowledgeAccess: KnowledgeAccessGate,
  opts: { webAssetsDir?: string; lifecycle?: { mode: EngineMode }; port?: number },
  defer: (fn: () => void | Promise<void>) => void,
) {
  const {
    vault,
    tokens,
    registry,
    plugins,
    getService,
    mcpListener,
    mcpVaultInstance,
    gatewayTokens,
    mcpRegistries,
    taskMcp,
  } = context;
  const mcpOptions = {
    mcpHttp: { enabled: () => mcpListener.enabled() && plugins.isEnabled("mcp") },
    externalMcpTools: () => (plugins.isEnabled("mcp") ? getService<ExternalMcpTools>(MCP_SOURCES_SERVICE) : undefined),
    mcpSignal: () => gatewayTokens.mcpSignal(),
    vaultInstance: mcpVaultInstance,
    ...(!vault.files.readOnly &&
      context.hasRootIdentity && {
        mcpRecovery: { directory: vault.runtimeDir, generation: () => gatewayTokens.mcpRecoveryGeneration() },
      }),
    dispatcher: real,
    registry,
    events,
    tokens,
  };
  const resources = new McpSessionResources(mcpOptions);
  let ready = false;
  const publicAccess = createEnginePublicHost({
    ...mcpOptions,
    resources,
    registries: mcpRegistries,
    vault,
    keys: gatewayTokens,
    knowledgeAccess,
    getService,
    ...(opts.webAssetsDir && { assetRoot: opts.webAssetsDir }),
    hostVersion: enginePackage.version,
    webVersion: enginePackage.version,
    engineMode: opts.lifecycle?.mode ?? "temporary",
    enginePhase: () => (context.isClosing() ? "closing" : ready ? "ready" : "starting"),
    localMcpStatus: () => mcpListener.status(),
    pluginEnabled: (id) => plugins.isEnabled(id),
  });
  defer(() => publicAccess.close());
  async function listen() {
    let server: RunningServer;
    const terminal: NonNullable<Parameters<typeof startEngineServer>[0]["terminal"]> = (id, ws, options) => {
      if (id.startsWith("hc-terminal-") && !options.allowHandoff) return false;
      const bridge = getService<(i: string, w: typeof ws, x: typeof options) => Promise<boolean>>(
        id.startsWith("ssh-") ? "terminalBridge:ssh" : "terminalBridge:homecli",
      );
      return bridge ? bridge(id, ws, options) : false;
    };
    const port = mcpListener.port ?? opts.port;
    try {
      server = await startEngineServer({
        ...mcpOptions,
        taskMcp,
        terminal,
        mcpResources: resources,
        ...(port !== undefined ? { port } : {}),
      });
      defer(() => server.close());
      mcpListener.bound(server.port);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") {
        throw Object.assign(new Error(`Engine 无法使用本机端口 ${port}，该端口已被占用`, { cause: error }), {
          code: "EADDRINUSE",
        });
      }
      throw error;
    }

    mcpRegistries.add(server.mcpRegistry);
    defer(() => {
      mcpRegistries.remove(server.mcpRegistry);
    });
    return server;
  }
  return {
    publicAccess,
    listen,
    markReady: () => {
      ready = true;
    },
  };
}
