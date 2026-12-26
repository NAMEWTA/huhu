import type { CapabilityCatalogEntry, GatewayMcpStatus, ToolAccessSnapshot } from "@huhu/contracts";
import { useCrossfadePaneActive } from "@huhu/ui";
import {
  catalogReturn,
  queryKey,
  useEngineEvents,
  type EngineClient,
  type useCapability,
  type useDiscoveredCapabilities,
  type useQueryClient,
} from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { currentPublicCatalogView, rememberPublicCatalogView, takePublicCatalogView } from "./public-catalog-view.js";

export type Page = "policy" | "directory" | "sources";
export type McpTab = "tools" | "resources" | "templates" | "prompts";
export type McpGatewayRead = {
  mcp: GatewayMcpStatus;
  tokens: number;
  toolAccess: ToolAccessSnapshot;
  canManageToolPolicy: boolean;
};
type RouteInputs = {
  engine: EngineClient;
  qc: ReturnType<typeof useQueryClient>;
  vault: ReturnType<typeof useCapability<{ readOnly: boolean }>>;
  gw: ReturnType<typeof useCapability<McpGatewayRead>>;
  caps: ReturnType<typeof useCapability<CapabilityCatalogEntry[]>>;
  discovered: ReturnType<typeof useDiscoveredCapabilities>;
  canManagePolicy: boolean;
  canEditVault: boolean;
};

/** Own only the view intent; the original query owners and policy writes remain in McpSection. */
export function useMcpCatalogRoute({
  engine,
  qc,
  vault,
  gw,
  caps,
  discovered,
  canManagePolicy,
  canEditVault,
}: RouteInputs) {
  const active = useCrossfadePaneActive();
  const [page, setPage] = useState<Page>(() => (catalogReturn.has(engine) ? "directory" : "policy"));
  const [openedCatalog, setOpenedCatalog] = useState(page !== "policy");
  const [restoredPublicQuery, setRestoredPublicQuery] = useState<string>();
  const publicFilter = useRef<string | null>(null);
  const rememberFilter = useCallback((name: string | null) => {
    publicFilter.current = name;
  }, []);
  const recoveringView = useRef<AbortController | undefined>(undefined);
  function selectPage(next: Page) {
    // User navigation takes precedence over a late read-only recovery.
    recoveringView.current?.abort();
    recoveringView.current = undefined;
    if (next !== "policy") setOpenedCatalog(true);
    setPage(next);
  }
  const [mcpTab, setMcpTab] = useState<McpTab>("tools");
  useLayoutEffect(() => {
    if (active && catalogReturn.has(engine)) {
      selectPage("directory");
      setMcpTab("tools");
    }
  }, [active, engine]);
  useEngineEvents((event) => {
    if (
      event.type !== "knowledge.policyChanged" ||
      !active ||
      page !== "directory" ||
      mcpTab !== "tools" ||
      !canManagePolicy ||
      !canEditVault ||
      gw.data?.toolAccess.state !== "ready" ||
      caps.isError ||
      !caps.data
    )
      return;
    // Only the current authorized pane's public builtin filter. Other text,
    // selections, external source data, mutations and authorization are reset
    // by the existing policy boundary just as before.
    const name = publicFilter.current;
    const builtin =
      name && caps.data.some((entry) => entry.name === name && entry.exposable && entry.availability === "active")
        ? name
        : null;
    rememberPublicCatalogView(engine, builtin);
  });
  useLayoutEffect(() => {
    if (!active || catalogReturn.has(engine)) return;
    const intent = takePublicCatalogView(engine);
    if (!intent) return;
    const controller = new AbortController();
    recoveringView.current = controller;
    // Only the four exact existing authority reads. Cancel observations that
    // started before the policy boundary, then re-read once through the usual
    // query owners, so the restored view uses those same current values.
    void (async () => {
      const keys = [
        queryKey(engine.vaultId, "vault.info", { view: "metadata" }),
        queryKey(engine.vaultId, "gateway.get"),
        queryKey(engine.vaultId, "capabilities.list", { includeInactive: true }),
        queryKey(engine.vaultId, "capabilities.discovered", { connection: engine.connectionGeneration }),
      ];
      await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey, exact: true })));
      if (
        controller.signal.aborted ||
        recoveringView.current !== controller ||
        !currentPublicCatalogView(engine, intent)
      )
        return;
      const [freshVault, freshGateway, freshCatalog, freshDiscovered] = await Promise.all([
        vault.refetch({ cancelRefetch: true, throwOnError: true }),
        gw.refetch({ cancelRefetch: true, throwOnError: true }),
        caps.refetch({ cancelRefetch: true, throwOnError: true }),
        discovered.refetch({ cancelRefetch: true, throwOnError: true }),
      ]);
      if (
        controller.signal.aborted ||
        recoveringView.current !== controller ||
        !currentPublicCatalogView(engine, intent) ||
        !freshVault.isSuccess ||
        freshVault.data?.readOnly !== false ||
        !freshGateway.isSuccess ||
        freshGateway.data?.canManageToolPolicy !== true ||
        freshGateway.data.toolAccess?.state !== "ready" ||
        !freshDiscovered.isSuccess ||
        !freshDiscovered.data?.some(({ name }) => name === "gateway.policy.update") ||
        !freshCatalog.isSuccess ||
        !freshCatalog.data ||
        (intent.capability !== null &&
          !freshCatalog.data.some(
            (entry) => entry.name === intent.capability && entry.exposable && entry.availability === "active",
          ))
      )
        return;
      setRestoredPublicQuery(intent.capability ?? "");
      setOpenedCatalog(true);
      setPage("directory");
      setMcpTab("tools");
    })()
      .catch(() => {
        // Unknown/denied authority leaves the default page. No old view data or
        // previous policy receipt is published by this optional route recovery.
      })
      .finally(() => {
        if (recoveringView.current === controller) recoveringView.current = undefined;
      });
    return () => controller.abort();
  }, [active, engine, qc, vault.refetch, gw.refetch, caps.refetch, discovered.refetch]);

  useLayoutEffect(() => {
    if (openedCatalog && page === "directory" && restoredPublicQuery !== undefined) {
      // The synchronously mounted tool pane consumed its initial query.
      // Never leave a second initial-value handoff for later user navigation.
      setRestoredPublicQuery(undefined);
    }
  }, [openedCatalog, page, restoredPublicQuery]);

  return { page, selectPage, mcpTab, setMcpTab, openedCatalog, restoredPublicQuery, rememberFilter };
}

/** Own the catalog's public filter and existing inspector-return focus lease. */
export function useBuiltinCatalogQuery(
  engine: EngineClient,
  active: boolean,
  entries: CapabilityCatalogEntry[] | undefined,
  initialPublicQuery: string | undefined,
  onPublicFilter?: (capability: string | null) => void,
) {
  const [query, setQuery] = useState(() => catalogReturn.get(engine) ?? initialPublicQuery ?? "");
  useLayoutEffect(() => {
    const builtin = entries?.find(
      (entry) => entry.name === query && entry.exposable && entry.availability === "active",
    );
    onPublicFilter?.(builtin?.name ?? null);
    return () => onPublicFilter?.(null);
  }, [entries, query, onPublicFilter]);
  const [restoreFocus, setRestoreFocus] = useState<string>();
  useLayoutEffect(() => {
    // 快速返回时目录可能仍在离场层中。等它恢复交互后再消费返回目标。
    if (!active) return;
    const capability = catalogReturn.get(engine);
    if (!capability) return;
    catalogReturn.delete(engine);
    setQuery(capability);
    setRestoreFocus(capability);
  }, [active, engine]);
  return { query, setQuery, restoreFocus, setRestoreFocus };
}
