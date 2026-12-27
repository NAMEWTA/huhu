import type {
  CapabilityCatalogEntry,
  GatewayMcpStatus,
  KnowledgeCapabilityOutput,
  KnowledgeRef,
  ToolAccessSnapshot,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Badge, Banner, Button, ChoiceSwitch, EmptyState, Field, Select } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import {
  useWorkbenchTimeZone,
  createRequestId,
  useCapability,
  useEngine,
  useEngineEvents,
  useHasCapability,
  useQueryClient,
} from "@huhu/workbench";
import { ArrowUpRight, Play, Server, Terminal } from "lucide-react";
import { useId, useState } from "react";
import { KnowledgeReference, SearchStatus, visibleHits } from "./KnowledgeSearchResults.js";

type Gateway = { mcp: GatewayMcpStatus; tokens: number; toolAccess: ToolAccessSnapshot; canManageToolPolicy: boolean };
type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Preview = { revision: number; catalogRevision: string };

function ContextExpiry({ at }: { at: string }) {
  const { zone } = useWorkbenchTimeZone();
  return formatVaultInstant(at, zone, { includeYear: true });
}

function AgentTools({
  tools,
  loading,
  failed,
  enabled,
  toggle,
}: {
  tools: CapabilityCatalogEntry[];
  loading: boolean;
  failed: boolean;
  enabled: boolean;
  toggle(name: string, value: boolean): void;
}) {
  const canUpdatePolicy = useHasCapability("gateway.policy.update");
  if (!tools.length && !loading) return failed ? null : <EmptyState title="没有可见的知识能力" />;
  return (
    <div className="notes-kn-table-card">
      <DataTable
        label="知识能力开放"
        density="compact"
        rows={tools}
        rowKey={({ name }) => name}
        loading={loading}
        columns={[
          { id: "tool", header: "能力", cell: ({ name }) => <code>{name}</code> },
          {
            id: "scope",
            header: "类型",
            width: 70,
            cell: ({ scope }) => (scope ? { read: "读取", write: "写入", execute: "执行", admin: "管理" }[scope] : "—"),
          },
          {
            id: "risk",
            header: "风险",
            width: 66,
            cell: ({ risk }) => (
              <Badge tone={risk === "high" ? "danger" : "neutral"}>{risk === "high" ? "高" : "普通"}</Badge>
            ),
          },
          {
            id: "open",
            header: "开放",
            width: 68,
            cell: (tool) =>
              tool.exposable && tool.risk === "normal" && !tool.individualExposure ? (
                <ChoiceSwitch
                  checked={tool.selected === true}
                  label={"开放 " + tool.name}
                  disabled={!enabled || !canUpdatePolicy || tool.availability !== "active"}
                  onChange={(value) => {
                    if (canUpdatePolicy && enabled && tool.availability === "active") toggle(tool.name, value);
                  }}
                />
              ) : (
                <span className="notes-kn-meta">{tool.selected ? "已选" : "—"}</span>
              ),
          },
        ]}
      />
    </div>
  );
}

export function KnowledgeAgent({
  writable,
  visible = true,
  openGateway,
}: {
  writable: boolean;
  visible?: boolean;
  openGateway?(): void;
}) {
  const api = useEngine();
  const cache = useQueryClient();
  const id = useId();
  const gateway = useCapability<Gateway>("gateway.get", {}, { enabled: visible });
  const catalog = useCapability<CapabilityCatalogEntry[]>(
    "capabilities.list",
    { includeInactive: true },
    { enabled: visible },
  );
  const [diagnose, setDiagnose] = useState(false);
  const [fetchContext, setFetchContext] = useState(false);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [corpus, setCorpus] = useState<Search["route"]["requested"]>("auto");
  const invalidQuery = query.trim() === "*" && (corpus === "auto" || corpus === "raw");
  const [cursor, setCursor] = useState<string>();
  const [reference, setReference] = useState<KnowledgeRef>();
  const [evidence, setEvidence] = useState<KnowledgeRef>();
  const [changing, setChanging] = useState<string>();
  const [error, setError] = useState("");
  const describe = useCapability<KnowledgeCapabilityOutput<"knowledge.describe">>(
    "knowledge.describe",
    {},
    { enabled: visible && diagnose },
  );
  const context = useCapability<KnowledgeCapabilityOutput<"knowledge.context.get">>(
    "knowledge.context.get",
    { maxTokens: 512, maxBytes: 4096 },
    { enabled: visible && fetchContext },
  );
  const hits = useCapability<Search>(
    "knowledge.search",
    { query: submitted, view: corpus, limit: 5, ...(cursor && { cursor }) },
    { enabled: visible && !!submitted },
  );
  const page = submitted && !hits.error && !hits.isFetching ? hits.data : undefined;
  const rows = page ? visibleHits(page, corpus) : [];
  const selected = reference && rows.some((row) => row.ref === reference);
  const item = useCapability<Read>(
    "knowledge.read",
    { ref: reference, freshness: "required", budget: { maxBytes: 4096 } },
    { enabled: visible && !!selected },
  );
  const detail = selected && !item.error && !item.isFetching ? item.data : undefined;
  function turn(next?: string) {
    setCursor(next);
    setReference(undefined);
    setEvidence(undefined);
  }
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    setDiagnose(false);
    setFetchContext(false);
    setSubmitted("");
    turn();
  });
  const status = gateway.error ? undefined : gateway.data;
  const tools = catalog.error
    ? []
    : (catalog.data?.filter(({ name }) => /^(knowledge|memory|wiki)\./.test(name)) ?? []);

  const canChangePolicy = writable && status?.canManageToolPolicy === true;
  async function toggle(capability: string, exposed: boolean) {
    if (!visible || !canChangePolicy || changing || status?.toolAccess.state !== "ready") return;
    setChanging(capability);
    setError("");
    const changes = [{ capability, exposed }];
    try {
      const preview = await api.call<Preview>("gateway.policy.preview", {
        changes,
        expectedRevision: status.toolAccess.revision,
      });
      await api.call(
        "gateway.policy.update",
        { changes, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision },
        { write: true, idempotencyKey: createRequestId() },
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      await Promise.all([
        cache.invalidateQueries({ queryKey: [api.vaultId, "gateway.get"] }),
        cache.invalidateQueries({ queryKey: [api.vaultId, "capabilities.list"] }),
      ]);
      setChanging(undefined);
    }
  }

  return (
    <div className="notes-wiki-content">
      <div className="notes-kn-two-columns">
        <section className="notes-kn-card">
          <h3>
            <Server size={15} aria-hidden /> MCP
          </h3>
          <div className="notes-knowledge-memory-actions">
            <Badge tone={status?.mcp.enabled ? "success" : "neutral"}>
              {status ? (status.mcp.enabled ? "服务已开启" : "服务未开启") : "状态不可用"}
            </Badge>
            {status && <span className="notes-kn-meta">{status.tokens} 个客户端凭据</span>}
          </div>
          {status?.mcp.url && <code>{status.mcp.url}</code>}
          {status?.mcp.restartRequired && <p>端口变更等待引擎重启。</p>}
          {openGateway && (
            <Button icon={ArrowUpRight} onClick={openGateway}>
              打开能力网关
            </Button>
          )}
        </section>
        <section className="notes-kn-card">
          <h3>
            <Terminal size={15} aria-hidden /> CLI
          </h3>
          <code>huhu call knowledge.describe --json</code>
          <code>huhu capabilities list --vault "$HUHU_VAULT_PATH" --json</code>
          <p className="notes-kn-meta">CLI 使用同一能力和来源授权，可独立于 MCP 服务运行。</p>
        </section>
      </div>
      <section className="notes-kn-stack">
        <h3>当前开放的能力</h3>
        {(error || catalog.error || gateway.error) && (
          <Banner tone="danger">{error || catalog.error?.message || gateway.error?.message}</Banner>
        )}
        {status?.toolAccess.state === "error" && <Banner tone="warning">{status.toolAccess.message}</Banner>}
        {visible && (
          <AgentTools
            tools={tools}
            loading={catalog.isLoading}
            failed={!!catalog.error}
            enabled={canChangePolicy && status?.toolAccess.state === "ready" && !changing}
            toggle={toggle}
          />
        )}
      </section>
      <section className="notes-kn-card">
        <h3>最小用例</h3>
        <ol className="notes-kn-trial">
          <li>
            <strong>发现获准范围</strong>
            <Button
              icon={Play}
              onClick={() => {
                if (!visible) return;
                if (diagnose) void describe.refetch();
                else setDiagnose(true);
              }}
            >
              诊断当前范围
            </Button>
            <Button
              onClick={() => {
                if (!visible) return;
                if (fetchContext) void context.refetch();
                else setFetchContext(true);
              }}
            >
              试取有限上下文
            </Button>
            {fetchContext && context.error && <p role="alert">{context.error.message}</p>}
            {fetchContext && !context.error && context.data && (
              <p role="status">
                已取得 {context.data.items.length} 条短导航 · 省略 {context.data.omittedCount} 条 · 有效至{" "}
                {visible && <ContextExpiry at={context.data.expiresAt} />}
              </p>
            )}
            {describe.error && diagnose && <p role="alert">{describe.error.message}</p>}
            {describe.data && !describe.error && diagnose && (
              <div role="status">
                协议 {describe.data.contractVersion} · {describe.data.collections.length} 个可用范围 · Vault 文本索引{" "}
                {describe.data.index.indexing ? "正在重建" : describe.data.index.partial ? "覆盖不完整" : "未在重建"}
                <ul>
                  {describe.data.collections.map((collection) => (
                    <li key={collection.collectionId}>
                      {collection.title} · {collection.views.join(" / ")}
                      {collection.coverage.state !== "complete" && " · 覆盖不全"}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
          <li>
            <strong>选择检索范围</strong>
            <form
              className="notes-kn-toolbar"
              aria-label="试运行知识检索"
              onSubmit={(event) => {
                event.preventDefault();
                if (!visible || !query.trim() || invalidQuery) return;
                if (!cursor && submitted === query.trim()) void hits.refetch();
                setSubmitted(query.trim());
                turn();
              }}
            >
              <Select
                aria-label="试运行范围"
                value={corpus}
                onChange={(event) => {
                  const view = event.target.value;
                  if (view !== "auto" && view !== "wiki" && view !== "memory" && view !== "raw") return;
                  setSubmitted("");
                  turn();
                  setCorpus(view);
                }}
              >
                <option value="auto">Wiki 与记忆</option>
                <option value="memory">记忆</option>
                <option value="wiki">Wiki</option>
                <option value="raw">原文</option>
              </Select>
              <Field label="试运行查询" htmlFor={id}>
                <input
                  className="hu-input"
                  id={id}
                  type="search"
                  required
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </Field>
              <Button type="submit" icon={Play} disabled={invalidQuery} loading={!!submitted && hits.isFetching}>
                试运行
              </Button>
            </form>
            {invalidQuery && <p role="alert">列举全部条目时，请选择 Wiki 或记忆。</p>}
            {hits.error && submitted && <p role="alert">{hits.error.message}</p>}
            {page && <SearchStatus data={page} count={rows.length} />}
            {cursor && <Button onClick={() => turn()}>返回第一页</Button>}
            {page?.nextCursor && <Button onClick={() => turn(page.nextCursor)}>下一页</Button>}
          </li>
          <li>
            <strong>读取准确修订</strong>
            {rows.map((hit) => (
              <Button
                key={hit.ref}
                onClick={() => {
                  setReference(hit.ref);
                  setEvidence(undefined);
                }}
              >
                {hit.title}
              </Button>
            ))}
            {selected && item.error && <p role="alert">{item.error.message}</p>}
            {detail && <p className="notes-knowledge-memory-text">{detail.content ?? detail.title}</p>}
          </li>
          <li>
            <strong>打开证据</strong>
            {detail?.sourceRefs
              .filter((ref) => ref !== reference)
              .map((ref, index) => (
                <Button key={ref} onClick={() => setEvidence(ref)}>
                  打开证据 {index + 1}
                </Button>
              ))}
            <DialogPresence>
              {(presentation) =>
                visible &&
                evidence &&
                detail?.sourceRefs.includes(evidence) && (
                  <KnowledgeReference
                    presentation={presentation}
                    key={evidence}
                    reference={evidence}
                    close={() => setEvidence(undefined)}
                  />
                )
              }
            </DialogPresence>
          </li>
        </ol>
      </section>
    </div>
  );
}
