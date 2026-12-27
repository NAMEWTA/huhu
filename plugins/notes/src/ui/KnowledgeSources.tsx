import "./knowledge-surfaces.css";
import {
  encodeKnowledgeRef,
  KnowledgePurpose,
  type KnowledgeCapabilityOutput,
  type KnowledgeSource,
} from "@huhu/contracts";
import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Banner,
  Button,
  ChoiceSwitch,
  EmptyState,
  Field,
  FormDialog,
  Select,
  type BadgeTone,
} from "@huhu/ui";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import { useHasCapability, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { Database, Plus, RefreshCw } from "lucide-react";
import { useId, useState } from "react";
import type { WikiPages } from "../shared/wiki.js";
import { KnowledgeReference } from "./KnowledgeSearchResults.js";
import { KnowledgeVaultPurposes, knowledgePurposeLabels as purposes } from "./KnowledgeVaultPurposes.js";
import { SourceMemories } from "./SourceMemories.js";

type SourceList = KnowledgeCapabilityOutput<"knowledge.sources.list">;
type Source = SourceList["sources"][number];

const coverage: Record<KnowledgeSource["coverage"]["state"], string> = {
  "raw-only": "仅原始资料",
  "text-ready": "文本可读",
  "partially-parsed": "部分解析",
  extracted: "已抽取",
  failed: "解析失败",
  unsupported: "格式未支持",
};
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

function sourceLabel(source: Source) {
  const locator = source.locator;
  if (locator.kind === "vault") return locator.path;
  if (locator.kind === "session") return locator.session.machine + " · " + locator.session.sessionId;
  if (locator.kind === "run") return locator.runId;
  return locator.producerId + " · " + locator.externalId;
}

const coverageTone: Record<KnowledgeSource["coverage"]["state"], BadgeTone> = {
  "raw-only": "neutral",
  "text-ready": "blue",
  "partially-parsed": "warning",
  extracted: "success",
  failed: "danger",
  unsupported: "neutral",
};
const fileColumns: DataTableColumn<Source>[] = [
  { id: "name", header: "文件", cell: (source) => <code>{sourceLabel(source)}</code> },
  {
    id: "coverage",
    header: "覆盖状态",
    width: 124,
    cell: (source) => <Badge tone={coverageTone[source.coverage.state]}>{coverage[source.coverage.state]}</Badge>,
  },
  {
    id: "detail",
    header: "说明",
    cell: (source) =>
      source.coverage.missing[0]?.reason ?? (source.admittedHash !== source.contentHash ? "待核对与接纳" : "—"),
  },
  {
    id: "rev",
    header: "版本",
    width: 92,
    cell: (source) => <code title={source.sourceRevision}>{source.sourceRevision.slice(0, 10)}</code>,
  },
];
const sessionPurposes = { evidence: "读取", retain: "留存", extract: "提取", wiki: "Wiki", model: "模型" } as const;
type SessionPurpose = keyof typeof sessionPurposes;
type SessionSource = Source & { locator: Extract<Source["locator"], { kind: "session" }> };

export function KnowledgeSources({ writable, path }: { writable: boolean; path?: string | undefined }) {
  const api = useEngine();
  const canConfigure = useHasCapability("knowledge.sources.configure");
  const canWrite = writable && canConfigure;
  const cache = useQueryClient();
  const [cursor, setCursor] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [editing, edit] = useState(false);
  const [sessionChange, setSessionChange] = useState<{ purpose: SessionPurpose; checked: boolean }>();
  const model = useCapability<{ configured: boolean }>("knowledge.model.read", {}, { enabled: canWrite && !path });
  const [reference, setReference] = useState<KnowledgeCapabilityOutput<"knowledge.read">["ref"]>();
  const list = useCapability<SourceList>("knowledge.sources.list", {
    ...(path && { path }),
    ...(cursor && { cursor }),
    limit: path ? 1 : 20,
  });
  const source = !list.error
    ? path
      ? list.data?.sources[0]
      : list.data?.sources.find((row) => row.sourceId === selected)
    : undefined;

  const wiki = useCapability<WikiPages>(
    "wiki.pages",
    { scope: source?.scope, sourceId: source?.sourceId },
    {
      enabled: source?.locator.kind === "vault",
    },
  );
  const memoryPath = path ?? (source?.locator.kind === "vault" ? source.locator.path : undefined);
  const wikiLinks = source?.locator.kind === "vault" && !wiki.error ? (wiki.data?.pages ?? []) : [];

  function refresh() {
    setCursor(undefined);
    void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.sources.list"] });
    void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.read"] });
    void cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
    void cache.invalidateQueries({ queryKey: [api.vaultId, "wiki.pages"] });
  }

  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      setReference(undefined);
      if (event.type === "knowledge.policyChanged") refresh();
    }
  });

  const visible = list.error ? [] : (list.data?.sources ?? []);
  const files = visible.filter(({ locator }) => locator.kind !== "session");
  const sessions = visible.filter((row): row is SessionSource => row.locator.kind === "session");
  const machines = new Map<string, SessionSource[]>();
  for (const row of sessions) {
    const { coreId, machine, provider } = row.locator.session;
    const key = JSON.stringify([coreId, machine, provider]);
    const group = machines.get(key);
    if (group) group.push(row);
    else machines.set(key, [row]);
  }
  const selectSource = (row: Source) => {
    setReference(undefined);
    setSelected(row.sourceId);
  };
  return (
    <div className={path ? "notes-knowledge-notes-section" : "notes-wiki-content"}>
      {!path && (
        <>
          <div className="notes-kn-toolbar">
            <h2>来源</h2>
            <div className="notes-kn-toolbar-end">
              <Button icon={RefreshCw} onClick={refresh}>
                刷新来源
              </Button>
              {canWrite && (
                <Button
                  icon={Plus}
                  variant="primary"
                  onClick={() => {
                    setSelected(undefined);
                    setSessionChange(undefined);
                    edit(true);
                  }}
                >
                  登记文件…
                </Button>
              )}
            </div>
          </div>
          <KnowledgeVaultPurposes writable={canWrite} />
          <section className="notes-kn-stack">
            <h3>解析覆盖</h3>
            {list.error && <Banner tone="danger">{list.error.message}</Banner>}
            <div className="notes-kn-table-card">
              <DataTable
                label="解析覆盖"
                rows={files}
                columns={fileColumns}
                rowKey={(row) => row.sourceId}
                loading={list.isLoading}
                density="compact"
                onSelect={selectSource}
                onOpen={selectSource}
                selectedKey={selected ?? null}
                empty={<EmptyState icon={Database} title="没有可见的登记资料" />}
              />
            </div>
          </section>
          <section className="notes-kn-stack">
            <h3>会话来源</h3>
            {sessions.length ? (
              <div className="notes-kn-table-card">
                <DataTable<SessionSource>
                  label="会话来源"
                  density="compact"
                  groups={[...machines].map(([key, rows]) => {
                    const { machine, provider } = rows[0]!.locator.session;
                    return {
                      id: key,
                      label: (
                        <>
                          <Badge>{machine}</Badge> {provider}
                        </>
                      ),
                      rows,
                    };
                  })}
                  columns={[
                    { id: "session", header: "会话", cell: ({ locator }) => locator.session.sessionId },
                    ...Object.entries(sessionPurposes).map(([value, label]) => {
                      const purpose = value as SessionPurpose;
                      return {
                        id: purpose,
                        header: label,
                        width: 68,
                        cell: (row: SessionSource) => {
                          const checked = purpose === "retain" ? row.retain : row.permissions[purpose] === true;
                          return (
                            <ChoiceSwitch
                              checked={checked}
                              label={row.locator.session.sessionId + " " + label}
                              disabled={!canWrite || (purpose === "model" && !checked && !model.data?.configured)}
                              onChange={(next) => {
                                selectSource(row);
                                setSessionChange({ purpose, checked: next });
                                edit(true);
                              }}
                            />
                          );
                        },
                      };
                    }),
                  ]}
                  rowKey={(row) => row.sourceId}
                  onSelect={selectSource}
                  onOpen={selectSource}
                  selectedKey={selected ?? null}
                />
              </div>
            ) : (
              !list.isLoading && <EmptyState icon={Database} title="没有可见的会话来源" />
            )}
          </section>
          {(cursor || list.data?.nextCursor) && (
            <div className="notes-kn-toolbar">
              {cursor && (
                <Button
                  onClick={() => {
                    setSelected(undefined);
                    setCursor(undefined);
                  }}
                >
                  返回第一页
                </Button>
              )}
              {list.data?.nextCursor && (
                <Button
                  onClick={() => {
                    setSelected(undefined);
                    setCursor(list.data?.nextCursor);
                  }}
                >
                  下一页
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {path && !source && !list.error && list.data && <p>当前文件没有登记用途。</p>}
      {path && list.error && <p role="alert">{list.error.message}</p>}
      {source && (
        <section className="notes-kn-card" aria-label="来源详情">
          <h3>{path ? "当前来源版本" : sourceLabel(source)}</h3>
          <div className="notes-knowledge-memory-actions">
            <Badge tone={coverageTone[source.coverage.state]}>{coverage[source.coverage.state]}</Badge>
            <code>{source.sourceRevision}</code>
          </div>
          <dl className="notes-kn-facts">
            <dt>内容 hash</dt>
            <dd>
              <code>{source.contentHash}</code>
            </dd>
            <dt>用途</dt>
            <dd>
              {KnowledgePurpose.options
                .filter((purpose) => source.permissions[purpose])
                .map((purpose) => purposes[purpose])
                .join("、") || "无"}
            </dd>
            {source.inheritedFrom !== undefined && (
              <>
                <dt>继承自</dt>
                <dd>{source.inheritedFrom ?? "整个 Vault"}</dd>
              </>
            )}
            <dt>范围</dt>
            <dd>{source.scope.projectId ?? source.scope.scopeId ?? "当前 Vault"}</dd>
            <dt>记忆准入</dt>
            <dd>{source.admission === "auto" ? "按用途自动提取" : "仅显式保存"}</dd>
          </dl>
          {source.admittedHash !== source.contentHash && <p>文件修订已变化，请复核当前内容并重新接纳。</p>}
          {source.coverage.missing.map((gap, index) => (
            <p key={index}>{gap.reason}</p>
          ))}
          {wikiLinks.length > 0 && (
            <div>
              <h4>引用此来源的 Wiki 页面</h4>
              <div className="notes-kn-stack">
                {wikiLinks.map((page) => (
                  <Button key={page.ref} onClick={() => setReference(page.ref)}>
                    {page.title}
                    {page.freshness.state !== "current" && " · 查看历史修订"}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div className="notes-knowledge-memory-actions">
            {canWrite && (
              <Button
                onClick={() => {
                  setSessionChange(undefined);
                  edit(true);
                }}
              >
                {source.admittedHash !== source.contentHash ? "重新接纳…" : "调整用途…"}
              </Button>
            )}
            {source.locator.kind === "vault" && (
              <Button
                onClick={() =>
                  setReference(
                    encodeKnowledgeRef({ kind: "source", id: source.sourceId, revision: source.sourceRevision }),
                  )
                }
              >
                读取准确原文
              </Button>
            )}
          </div>
        </section>
      )}
      {path && canWrite && !source && !list.error && list.data && (
        <Button onClick={() => edit(true)}>为当前文件登记用途…</Button>
      )}
      {memoryPath && <SourceMemories key={memoryPath} path={memoryPath} open={setReference} />}
      <DialogPresence>
        {(presentation) =>
          reference && (
            <KnowledgeReference
              presentation={presentation}
              key={reference}
              reference={reference}
              historical={wikiLinks.some((page) => page.ref === reference && page.freshness.state !== "current")}
              close={() => setReference(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          editing && (
            <SourceForm
              presentation={presentation}
              path={path}
              source={source}
              change={sessionChange}
              close={() => edit(false)}
              saved={() => {
                edit(false);
                refresh();
              }}
            />
          )
        }
      </DialogPresence>
    </div>
  );
}

function SourceForm({
  presentation,
  path,
  source,
  change,
  close,
  saved,
}: {
  path?: string | undefined;
  source?: Source | undefined;
  change: { purpose: SessionPurpose; checked: boolean } | undefined;
  close(): void;
  saved(): void;
} & { presentation?: DialogPresentation }) {
  const api = useEngine();
  const id = useId();
  const [file, setFile] = useState(path ?? "");
  const [permissions, setPermissions] = useState<Source["permissions"]>(() => {
    if (!change || change.purpose === "retain") return source?.permissions ?? {};
    return { ...source?.permissions, [change.purpose]: change.checked };
  });
  const model = useCapability<{ configured: boolean }>("knowledge.model.read");
  const revoked = source
    ? KnowledgePurpose.options.filter((purpose) => source.permissions[purpose] && !permissions[purpose])
    : [];
  const [admission, setAdmission] = useState(source?.admission ?? "explicit_only");
  const [retain, setRetain] = useState(change?.purpose === "retain" ? change.checked : (source?.retain ?? false));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function save(next: Source["permissions"] | null) {
    if (busy) return;
    setBusy(true);
    setError("");
    void api
      .call(
        "knowledge.sources.configure",
        {
          ...(source
            ? { sourceId: source.sourceId, scope: source.scope }
            : { registration: { kind: "vault", path: file.trim() } }),
          expectedRevision: source?.configurationRevision ?? "r0",
          permissions: next,
          admission,
          retain,
        },
        { write: true },
      )
      .then(saved, (failure: unknown) => setError(errorMessage(failure)))
      .finally(() => setBusy(false));
  }
  return (
    <FormDialog
      {...(presentation ?? { open: true })}
      title={source ? "复核来源用途" : "登记知识来源"}
      error={error || undefined}
      onClose={() => {
        if (!busy) close();
      }}
      actions={(form) => (
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          {source?.locator.kind === "vault" && source.inheritedFrom === undefined && (
            <Button disabled={busy} onClick={() => save(null)}>
              恢复范围继承
            </Button>
          )}
          <Button variant="primary" form={form} type="submit" loading={busy}>
            确认保存用途
          </Button>
        </>
      )}
      onSubmit={(event) => {
        event.preventDefault();
        save(permissions);
      }}
      main={
        <>
          {source ? (
            <p>
              {sourceLabel(source)} · {source.sourceRevision}
            </p>
          ) : (
            <Field label="Vault 内文件路径" htmlFor={id + "-path"}>
              <input
                id={id + "-path"}
                required
                className="hu-input"
                value={file}
                onChange={(event) => setFile(event.target.value)}
              />
            </Field>
          )}
          <fieldset className="notes-kn-stack">
            <legend>允许用途</legend>
            <p id={id + "-effect"}>关闭用途会撤回对应访问，依赖它的 Wiki 或技能可能暂停。</p>
            {KnowledgePurpose.options.map((purpose) => (
              <label key={purpose} className="notes-kn-switch-row">
                <input
                  type="checkbox"
                  checked={permissions[purpose] === true}
                  disabled={purpose === "model" && !permissions.model && !model.data?.configured}
                  aria-describedby={id + "-effect"}
                  onChange={(event) => setPermissions({ ...permissions, [purpose]: event.target.checked })}
                />
                {purposes[purpose]}
              </label>
            ))}
          </fieldset>
          <Field label="记忆准入" htmlFor={id + "-admission"}>
            <Select
              id={id + "-admission"}
              value={admission}
              onChange={(event) => setAdmission(event.target.value === "auto" ? "auto" : "explicit_only")}
            >
              <option value="explicit_only">仅显式保存</option>
              <option value="auto">已授权的后台候选</option>
            </Select>
          </Field>
          {source && (source.locator.kind === "session" || source.locator.kind === "external") && (
            <label className="notes-kn-switch-row">
              <input type="checkbox" checked={retain} onChange={(event) => setRetain(event.target.checked)} />{" "}
              留存获准片段
            </label>
          )}
        </>
      }
      aside={
        source && (
          <section className="notes-kn-card">
            <h3>用途变更预览</h3>
            {revoked.length ? (
              <>
                <Badge tone="warning">即将关闭</Badge>
                <ul>
                  {revoked.map((purpose) => (
                    <li key={purpose}>{purposes[purpose]}</li>
                  ))}
                </ul>
                <p>依赖这些用途的候选、证据、Wiki 结论或 Skills 将按来源授权重新核对。</p>
              </>
            ) : (
              <p className="notes-kn-meta">未关闭已启用的用途。</p>
            )}
            {source.retain && !retain && <p>关闭留存会影响离线时读取来源片段。</p>}
          </section>
        )
      }
    />
  );
}
