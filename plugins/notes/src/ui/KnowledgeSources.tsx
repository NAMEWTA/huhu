import { KnowledgePurpose, type KnowledgeCapabilityOutput, type KnowledgeSource } from "@huhu/contracts";
import { Button, DataTable, Dialog, EmptyState, Field, Select, type DataTableColumn } from "@huhu/ui";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useId, useState } from "react";
import type { WikiPages } from "../shared/wiki.js";
import { KnowledgeReference } from "./KnowledgeSearch.js";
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

const columns: DataTableColumn<Source>[] = [
  { id: "name", header: "来源", cell: (source) => sourceLabel(source) },
  { id: "coverage", header: "解析覆盖", width: 112, cell: (source) => coverage[source.coverage.state] },
  { id: "state", header: "授权", width: 112, cell: (source) => (source.admittedHash !== source.contentHash ? "待接纳" : Object.values(source.permissions).some(Boolean) ? "已设用途" : "无开放用途") },
];

export function KnowledgeSources({ writable, path }: { writable: boolean; path?: string | undefined }) {
  const api = useEngine();
  const canWrite = writable && !api.endpoint.browserSessionId;
  const cache = useQueryClient();
  const [cursor, setCursor] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [editing, edit] = useState(false);
  const [readError, setReadError] = useState("");
  const [reference, setReference] = useState<KnowledgeCapabilityOutput<"knowledge.read">["ref"]>();
  const list = useCapability<SourceList>("knowledge.sources.list", { ...(path && { path }), ...(cursor && { cursor }), limit: path ? 1 : 20 });
  const source = !list.error ? (path ? list.data?.sources[0] : list.data?.sources.find((row) => row.sourceId === selected)) : undefined;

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
    if (event.type === "knowledge.policyChanged") {
      setReadError("");
      setReference(undefined);
      refresh();
    }
  });

  return (
    <div className={path ? "notes-knowledge-notes-section" : "notes-knowledge-memory-grid"}>
      {!path && (
        <div>
          <KnowledgeVaultPurposes writable={canWrite} />
          <div className="notes-knowledge-memory-actions">
            {canWrite && (
              <Button
                onClick={() => {
                  setSelected(undefined);
                  edit(true);
                }}
              >
                登记文件…
              </Button>
            )}
            <Button onClick={refresh}>刷新来源</Button>
          </div>
          {list.error && <p role="alert">{list.error.message}</p>}
          <DataTable
            label="知识来源"
            rows={list.error ? [] : (list.data?.sources ?? [])}
            columns={columns}
            rowKey={(row) => row.sourceId}
            loading={list.isLoading}
            onSelect={(row) => {
              setReference(undefined);
              setSelected(row.sourceId);
            }}
            selectedKey={selected ?? null}
            empty={<EmptyState title="没有可见来源" />}
          />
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
      {path && !source && !list.error && list.data && <p>当前文件没有登记用途。</p>}
      {path && list.error && <p role="alert">{list.error.message}</p>}
      {source && (
        <section className="notes-knowledge-notes-section" aria-label="来源详情">
          {path ? <h4>{coverage[source.coverage.state]}</h4> : <h3>{sourceLabel(source)}</h3>}
          <p>
            {coverage[source.coverage.state]} · {source.sourceRevision}
          </p>
          <p>
            内容 hash <code>{source.contentHash}</code>
          </p>
          <p>
            用途{" "}
            {KnowledgePurpose.options
              .filter((purpose) => source.permissions[purpose])
              .map((purpose) => purposes[purpose])
              .join("、") || "无"}
          </p>
          {source.inheritedFrom !== undefined && <p>继承自 {source.inheritedFrom ?? "整个 Vault"}</p>}
          <p>
            范围 {source.scope.projectId ?? source.scope.scopeId ?? "当前 Vault"} · {source.admission === "auto" ? "按用途自动提取" : "仅显式保存"}
          </p>
          {source.admittedHash !== source.contentHash && <p>文件修订已变化，请复核当前内容并重新接纳。</p>}
          {source.coverage.missing.map((gap, index) => (
            <p key={index}>{gap.reason}</p>
          ))}
          {wikiLinks.length > 0 && (
            <div>
              <h4>引用此来源的 Wiki 页面</h4>
              <div className="notes-knowledge-memory-actions">
                {wikiLinks.map((page) => (
                  <Button key={page.ref} onClick={() => setReference(page.ref)}>
                    {page.title}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <div className="notes-knowledge-memory-actions">
            {canWrite && <Button onClick={() => edit(true)}>{source.admittedHash !== source.contentHash ? "重新接纳…" : "调整用途…"}</Button>}
            {source.locator.kind === "vault" && (
              <Button
                onClick={() => {
                  setReadError("");
                  const ref = { kind: "source", id: source.sourceId, revision: source.sourceRevision };
                  void api.call<KnowledgeCapabilityOutput<"knowledge.read">>("knowledge.read", { ref }).then(
                    (value) => setReference(value.ref),
                    (failure: unknown) => setReadError(errorMessage(failure)),
                  );
                }}
              >
                读取准确原文
              </Button>
            )}
          </div>
        </section>
      )}
      {path && canWrite && !source && !list.error && list.data && <Button onClick={() => edit(true)}>为当前文件登记用途…</Button>}
      {memoryPath && <SourceMemories key={memoryPath} path={memoryPath} open={setReference} />}
      {readError && <p role="alert">{readError}</p>}
      {reference && <KnowledgeReference key={reference} reference={reference} close={() => setReference(undefined)} choose={setReference} />}
      {editing && (
        <SourceForm
          path={path}
          source={source}
          close={() => edit(false)}
          saved={() => {
            edit(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function SourceForm({ path, source, close, saved }: { path?: string | undefined; source?: Source | undefined; close(): void; saved(): void }) {
  const api = useEngine();
  const id = useId();
  const [file, setFile] = useState(path ?? "");
  const [permissions, setPermissions] = useState<Source["permissions"]>(source?.permissions ?? {});
  const [admission, setAdmission] = useState(source?.admission ?? "explicit_only");
  const [retain, setRetain] = useState(source?.retain ?? false);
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
          ...(source ? { sourceId: source.sourceId, scope: source.scope } : { registration: { kind: "vault", path: file.trim() } }),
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
    <Dialog
      open
      title={source ? "复核来源用途" : "登记知识来源"}
      error={error || undefined}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          {source?.locator.kind === "vault" && source.inheritedFrom === undefined && (
            <Button disabled={busy} onClick={() => save(null)}>
              恢复范围继承
            </Button>
          )}
          <Button variant="primary" form={id} type="submit" loading={busy}>
            确认保存用途
          </Button>
        </>
      }
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();
          save(permissions);
        }}
      >
        {source ? (
          <p>
            {sourceLabel(source)} · {source.sourceRevision}
          </p>
        ) : (
          <Field label="Vault 内文件路径" htmlFor={id + "-path"}>
            <input id={id + "-path"} required className="hu-input" value={file} onChange={(event) => setFile(event.target.value)} />
          </Field>
        )}
        <fieldset>
          <legend>允许用途</legend>
          <p id={id + "-effect"}>关闭用途会撤回对应访问，依赖它的 Wiki 或技能可能暂停。</p>
          {KnowledgePurpose.options.map((purpose) => (
            <label key={purpose} className="notes-wiki-source-option">
              <input type="checkbox" checked={permissions[purpose] === true} aria-describedby={id + "-effect"} onChange={(event) => setPermissions({ ...permissions, [purpose]: event.target.checked })} />
              {purposes[purpose]}
            </label>
          ))}
        </fieldset>
        <Field label="记忆准入" htmlFor={id + "-admission"}>
          <Select id={id + "-admission"} value={admission} onChange={(event) => setAdmission(event.target.value === "auto" ? "auto" : "explicit_only")}>
            <option value="explicit_only">仅显式保存</option>
            <option value="auto">已授权的后台候选</option>
          </Select>
        </Field>
        {source && (source.locator.kind === "session" || source.locator.kind === "external") && (
          <label>
            <input type="checkbox" checked={retain} onChange={(event) => setRetain(event.target.checked)} /> 留存获准片段
          </label>
        )}
      </form>
    </Dialog>
  );
}
