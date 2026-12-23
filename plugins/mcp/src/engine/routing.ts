import type { CallToolResult, GetPromptResult, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import {
  HuhuError,
  type CapabilityResult,
  type McpEntryKind,
  type McpExternalRoute,
  type McpPublishPolicy,
  type McpRoute,
  type McpRoutingReason,
  type McpSessionPrincipal,
  type McpSourceCatalog,
} from "@huhu/contracts";
import { mcpRouteError } from "@huhu/kernel";

export interface McpRoutingSnapshot {
  readonly vaultInstance: string;
  readonly serviceGeneration: string;
  readonly available: boolean;
  readonly routes: readonly McpRoute[];
  readonly policy: McpPublishPolicy;
  readonly catalogRevision: number;
  readonly sources: ReadonlyMap<string, McpSourceCatalog>;
}

export type McpRouteRequest = {
  readonly kind: McpEntryKind;
  readonly publicKey: string;
  readonly input: unknown;
  readonly correlationId?: string;
};

export type McpUpstreamResult = CallToolResult | ReadResourceResult | GetPromptResult;
export type McpRoutedResult =
  | { readonly origin: "builtin"; readonly result: CapabilityResult<unknown> }
  | { readonly origin: "external"; readonly result: McpUpstreamResult };

/**
 * Pass the current immutable Engine projection on every read. Authorization covers the
 * real session and task delegation against that projection. For external sources it
 * includes verified local approval and connection binding. Prepare may await a ready
 * connection. The returned function hands off the request synchronously before awaiting a response.
 */
export interface McpRoutingBackend {
  readSnapshot(): McpRoutingSnapshot;
  onAccessChange?(listener: () => void): () => void;
  authorize(route: McpRoute, principal: McpSessionPrincipal): boolean;
  invokeBuiltin(
    route: Extract<McpRoute, { origin: "builtin" }>,
    input: unknown,
    principal: McpSessionPrincipal,
  ): Promise<CapabilityResult<unknown>>;
  prepareExternal(
    route: McpExternalRoute,
    signal: AbortSignal,
  ): Promise<(input: unknown) => Promise<McpUpstreamResult>>;
}

// A task lease can end independently of its session. Bind the check to one
// wait only, including discovery before a route can be resolved.
export function watchDelegation(principal: McpSessionPrincipal, controller: AbortController) {
  if (!principal.taskActive) return;
  // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 仅在单次在途调用中复核任务委派，结束时释放。
  return setInterval(() => {
    try {
      if (principal.taskActive?.()) return;
    } catch {
      // Unavailable authority cannot confirm the delegation.
    }
    controller.abort(mcpRouteError("permission-denied"));
  }, 50);
}

function checkSession(snapshot: McpRoutingSnapshot, principal: McpSessionPrincipal): void {
  const { identity } = principal;
  if (principal.signal.aborted)
    throw mcpRouteError(principal.taskTools ? "permission-denied" : "cancelled-before-send");
  if (!snapshot.available) throw mcpRouteError("service-unavailable");
  if (snapshot.vaultInstance !== identity.vaultInstance || snapshot.serviceGeneration !== identity.serviceGeneration)
    throw mcpRouteError("stale-session");
}

function sourceStatus(route: McpExternalRoute, snapshot: McpRoutingSnapshot): McpRoutingReason | undefined {
  const source = snapshot.sources.get(route.sourceId);
  if (
    !source ||
    source.configRevision !== route.configRevision ||
    source.authenticationRevision !== route.authenticationRevision ||
    source.catalogRevision !== route.catalogRevision
  )
    return "stale-route";
  switch (source.state) {
    case "ready":
      return source.complete ? undefined : "stale-route";
    case "disabled":
      return "source-disabled";
    case "offline":
      return "source-offline";
    case "stale":
      return "stale-route";
    case "auth-required":
      return "authentication-required";
    case "approval-required":
      return "approval-required";
    case "incompatible":
      return "protocol-incompatible";
  }
}

function confirmRoute(
  route: McpRoute,
  snapshot: McpRoutingSnapshot,
  principal: McpSessionPrincipal,
  backend: McpRoutingBackend,
  calling: boolean,
): void {
  if (principal.taskActive && !principal.taskActive()) throw mcpRouteError("permission-denied");
  if (
    principal.taskTools &&
    (route.kind !== "tool" ||
      !principal.taskTools.some((tool) =>
        route.origin === "builtin"
          ? tool.sourceId === "builtin" && tool.upstreamIdentity === route.capability
          : tool.sourceId === route.sourceId &&
            tool.upstreamIdentity === route.upstreamIdentity &&
            tool.sourceRevision === route.configRevision,
      ))
  )
    throw mcpRouteError("permission-denied");
  if (route.origin === "external") {
    if (
      !snapshot.policy.selected.some(
        ({ sourceId, kind, upstreamIdentity }) =>
          sourceId === route.sourceId && kind === route.kind && upstreamIdentity === route.upstreamIdentity,
      )
    ) {
      throw mcpRouteError("not-exposed");
    }
    if (!backend.authorize(route, principal)) throw mcpRouteError("permission-denied");
    const status = sourceStatus(route, snapshot);
    if (status) throw mcpRouteError(status, { sourceId: route.sourceId });
    if (calling && route.kind === "tool" && principal.recovered) throw mcpRouteError("recovered-session");
  } else if (!backend.authorize(route, principal)) {
    throw mcpRouteError("permission-denied");
  }
}

/** Exact published identities cross the protocol boundary. Template matching supplies an exact template key. */
export function createMcpRouting(backend: McpRoutingBackend) {
  function resolve(principal: McpSessionPrincipal, { kind, publicKey }: McpRouteRequest): McpRoute {
    const snapshot = backend.readSnapshot();
    checkSession(snapshot, principal);
    const matches = snapshot.routes.filter((route) => route.kind === kind && route.publicKey === publicKey);
    if (matches.length > 1) throw mcpRouteError("ambiguous-entry");
    const route = matches[0];
    if (!route) throw mcpRouteError("unknown-entry");
    confirmRoute(route, snapshot, principal, backend, true);
    return route;
  }

  return {
    list(principal: McpSessionPrincipal, kind: McpEntryKind): McpRoute[] {
      const snapshot = backend.readSnapshot();
      checkSession(snapshot, principal);
      const entries = snapshot.routes.filter((route) => route.kind === kind);
      const counts = new Map<string, number>();
      for (const { publicKey } of entries) counts.set(publicKey, (counts.get(publicKey) ?? 0) + 1);
      return entries.filter((route) => {
        if (counts.get(route.publicKey) !== 1) return false;
        try {
          confirmRoute(route, snapshot, principal, backend, false);
          return true;
        } catch (error) {
          if (error instanceof HuhuError && error.details?.reason) return false;
          throw error;
        }
      });
    },

    async call(principal: McpSessionPrincipal, request: McpRouteRequest): Promise<McpRoutedResult> {
      const route = resolve(principal, request);
      let sent = false;
      const revoked = new AbortController();
      const signal =
        backend.onAccessChange || principal.taskActive
          ? AbortSignal.any([principal.signal, revoked.signal])
          : principal.signal;
      const verify = () => {
        revoked.signal.throwIfAborted();
        const current = resolve(principal, request);
        if (
          route.origin === "external" &&
          (current.origin !== "external" ||
            current.sourceId !== route.sourceId ||
            current.upstreamIdentity !== route.upstreamIdentity ||
            current.configRevision !== route.configRevision ||
            current.authenticationRevision !== route.authenticationRevision ||
            current.catalogRevision !== route.catalogRevision)
        )
          throw mcpRouteError("stale-route");
      };
      const unsubscribe = backend.onAccessChange?.(() => {
        try {
          verify();
        } catch (error) {
          revoked.abort(error);
        }
      });
      const timer = watchDelegation(principal, revoked);
      let rejectCancelled!: (reason?: unknown) => void;
      const cancelled = new Promise<never>((_, reject) => {
        rejectCancelled = reject;
      });
      const abort = () => {
        const reason = principal.taskTools
          ? "permission-denied"
          : sent
            ? "upstream-result-unknown"
            : "cancelled-before-send";
        rejectCancelled(
          revoked.signal.reason ??
            mcpRouteError(
              reason,
              sent && route.origin === "external"
                ? { sourceId: route.sourceId, ...(request.correlationId && { correlationId: request.correlationId }) }
                : undefined,
            ),
        );
      };
      signal.addEventListener("abort", abort, { once: true });
      try {
        if (route.origin === "builtin") {
          const result = await Promise.race([
            backend.invokeBuiltin(
              route,
              request.input,
              signal === principal.signal ? principal : { ...principal, signal },
            ),
            cancelled,
          ]);
          verify();
          return { origin: "builtin", result };
        }
        const send = await Promise.race([backend.prepareExternal(route, signal), cancelled]);
        verify();
        sent = true;
        const result = await Promise.race([send(request.input), cancelled]);
        verify();
        return { origin: "external", result };
      } finally {
        clearInterval(timer);
        signal.removeEventListener("abort", abort);
        unsubscribe?.();
      }
    },
  };
}
