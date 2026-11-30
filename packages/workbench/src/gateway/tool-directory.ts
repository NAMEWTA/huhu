import type { CapabilityCatalogEntry, CapabilityScope, McpCatalogView, McpSourcesView } from "@huhu/contracts";
import { createRequestId, type EngineClient } from "../engine-client/client.js";

type ExternalEntry = McpCatalogView["entries"][number];
type SourceView = McpSourcesView["sources"][number];

export type ToolSource = { id: string; label: string; kind: "builtin" | "external" };
export type ToolRow = {
  key: string;
  name: string;
  title: string;
  description: string;
  source: ToolSource;
  selected: boolean;
} & ({ kind: "builtin"; capability: CapabilityCatalogEntry } | { kind: "external"; entry: ExternalEntry; state: SourceView["state"] | undefined });

export type ToolChange = { row: ToolRow; selected: boolean };
type Target = { name: string; source: string; before: boolean; after: boolean; risk?: "normal" | "high"; scope?: CapabilityScope };
type GatewayPreview = { revision: number; catalogRevision: string; targets: { capability: string; selected: boolean | null; exposed: boolean; risk: "normal" | "high"; scope: CapabilityScope }[] };
type GatewayInput = { expectedRevision: number; catalogRevision: string; changes: { capability: string; exposed: boolean }[] };
type ExternalInput = { expectedPolicyRevision: number; expectedCatalogRevision: number; choices: Pick<ExternalEntry, "sourceId" | "kind" | "upstreamIdentity" | "selected">[] };
export type ToolPlan = {
  changes: ToolChange[];
  targets: Target[];
  requestId: string;
} & ({ kind: "builtin"; input: GatewayInput } | { kind: "external"; input: ExternalInput });

type Client = Pick<EngineClient, "call">;

export function toolDirectory(entries: CapabilityCatalogEntry[], external: McpCatalogView | undefined, sources: SourceView[]) {
  const sourceMap = new Map<string, ToolSource>();
  const sourceStates = new Map(sources.map(({ source, state }) => [source.sourceId, state]));
  const addSource = (kind: ToolSource["kind"], name: string, label: string) => {
    const id = `${kind}:${name}`;
    const source = sourceMap.get(id) ?? { id, label, kind };
    sourceMap.set(id, source);
    return source;
  };
  for (const { source } of sources) {
    const duplicates = sources.some((other) => other.source.sourceId !== source.sourceId && other.source.displayName === source.displayName);
    addSource("external", source.sourceId, duplicates ? `${source.displayName} · ${source.namespace}` : source.displayName);
  }

  const rows: ToolRow[] = entries.map((capability) => ({
    key: `builtin:${capability.name}`,
    kind: "builtin",
    name: capability.name,
    title: capability.title ?? capability.name,
    description: capability.description ?? "",
    source: addSource("builtin", capability.plugin, capability.plugin === "kernel" ? "基础能力" : capability.plugin === "ssh" ? "SSH" : capability.plugin),
    selected: capability.selected === true,
    capability,
  }));
  for (const entry of external?.entries ?? []) {
    if (entry.kind !== "tool" || entry.sourceId === "builtin") continue;
    rows.push({
      key: JSON.stringify(["external", entry.sourceId, entry.upstreamIdentity]),
      kind: "external",
      name: entry.publicKey,
      title: entry.publicKey,
      description: entry.description,
      source: sourceMap.get(`external:${entry.sourceId}`) ?? addSource("external", entry.sourceId, "外部 MCP"),
      state: sourceStates.get(entry.sourceId),
      selected: entry.selected,
      entry,
    });
  }
  return { rows, sources: [...sourceMap.values()].sort((a, b) => a.label.localeCompare(b.label)) };
}

export function matchTools(rows: ToolRow[], text: string, sources: readonly string[], states: readonly string[]) {
  const query = text.trim().toLocaleLowerCase();
  return rows.filter(
    (row) =>
      (!sources.length || sources.includes(row.source.id)) &&
      (!states.length || states.includes(row.selected ? "open" : "closed")) &&
      (!query || [row.name, row.title, row.description].some((value) => value.toLocaleLowerCase().includes(query))),
  );
}

export function canChangeTool(row: ToolRow, selected: boolean, batch: boolean) {
  if (row.kind === "external") return selected ? row.state !== undefined : row.selected;
  return row.capability.exposable && (selected ? row.capability.availability === "active" && !(batch && row.capability.individualExposure) : row.selected);
}

export async function previewToolChanges(client: Client, changes: ToolChange[], revisions: { builtin?: number; external?: McpCatalogView }) {
  const plans: ToolPlan[] = [];
  const builtin = changes.filter(({ row }) => row.kind === "builtin");
  if (builtin.length) {
    const patch = builtin.map(({ row, selected }) => ({ capability: row.name, exposed: selected }));
    const preview = await client.call<GatewayPreview>("gateway.policy.preview", { changes: patch, ...(revisions.builtin === undefined ? {} : { expectedRevision: revisions.builtin }) });
    plans.push({
      kind: "builtin",
      input: { expectedRevision: preview.revision, catalogRevision: preview.catalogRevision, changes: patch },
      changes: builtin,
      targets: preview.targets.map((target) => ({
        name: target.capability,
        source: builtin.find(({ row }) => row.name === target.capability)?.row.source.label ?? "",
        before: target.selected === true,
        after: target.exposed,
        risk: target.risk,
        scope: target.scope,
      })),
      requestId: createRequestId(),
    });
  }
  const external = changes.filter((change): change is ToolChange & { row: Extract<ToolRow, { kind: "external" }> } => change.row.kind === "external");
  if (external.length) {
    if (!revisions.external) throw new Error("请先刷新外部来源目录。");
    const catalog = revisions.external;
    const input = {
      expectedPolicyRevision: catalog.policyRevision,
      expectedCatalogRevision: catalog.catalogRevision,
      choices: external.map(({ row: { entry }, selected }) => ({ sourceId: entry.sourceId, kind: entry.kind, upstreamIdentity: entry.upstreamIdentity, selected })),
    };
    await client.call("mcp.policy.preview", input);
    plans.push({
      kind: "external",
      input,
      changes: external,
      targets: external.map(({ row, selected }) => ({
        name: row.name,
        source: row.source.label,
        before: catalog.entries.find((entry) => entry.sourceId === row.entry.sourceId && entry.kind === row.entry.kind && entry.upstreamIdentity === row.entry.upstreamIdentity)?.selected ?? false,
        after: selected,
      })),
      requestId: createRequestId(),
    });
  }
  return plans;
}

export function saveToolPlan(client: Client, plan: ToolPlan) {
  return client.call<{ revision: number; changed?: boolean }>(plan.kind === "builtin" ? "gateway.policy.update" : "mcp.policy.update", plan.input, { write: true, idempotencyKey: plan.requestId });
}
