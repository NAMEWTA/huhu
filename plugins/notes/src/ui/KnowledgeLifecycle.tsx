import {
  decodeKnowledgeRef,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRef,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Field,
  Select,
} from "@huhu/ui";
import { DateTimeField } from "@huhu/ui/date-controls";
import { DataTable } from "@huhu/ui/data-table";
import { useWorkbenchTimeZone, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useId, useRef, useState } from "react";

type Cleanup = KnowledgeCapabilityOutput<"memory.cleanup.read">;
type Preview = Extract<KnowledgeCapabilityOutput<"memory.forget">, { mode: "preview" }>;
const categories: Record<Cleanup["cleanup"][number]["kind"], string> = {
  source: "原始来源",
  revision: "来源修订",
  evidence: "证据片段",
  claim: "结论记录",
  index: "文本索引",
  wiki: "Wiki",
  memory: "记忆版本",
  skill: "技能草案",
  "shadow-history": "本地历史",
  sync: "外部分发",
  snapshot: "整理与召回副本",
  backup: "本地操作副本",
};
const states = { pending: "待清理", cleared: "已清理", failed: "待重试", "outside-control": "保留在系统外" };
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function CleanupSteps({ steps }: { steps: Cleanup["cleanup"] }) {
  return (
    <div className="notes-kn-table-card">
      <DataTable
        label="清理范围"
        density="compact"
        rows={steps}
        rowKey={({ kind }) => kind}
        columns={[
          { id: "category", header: "范围", cell: ({ kind }) => categories[kind] },
          { id: "count", header: "数量", width: 60, cell: ({ count }) => count },
          {
            id: "state",
            header: "状态",
            width: 124,
            cell: ({ state, reason }) => (
              <span title={reason}>
                <Badge tone={state === "failed" ? "danger" : state === "cleared" ? "success" : "neutral"}>
                  {states[state]}
                </Badge>
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}

type SourceAction = (path: string, action: "purposes" | "delete") => void;

export function ForgetMemory({
  presentation,
  item,
  close,
  forgotten,
  sourceAction,
}: { item: KnowledgeReadItem; close(): void; forgotten(id: string): void; sourceAction: SourceAction } & {
  presentation?: DialogPresentation;
}) {
  const api = useEngine();
  const cancel = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modeName = useId();
  const [mode, setMode] = useState<"forget" | "purposes" | "delete">("forget");
  const sourceRefs = item.sourceRefs.filter((ref) => decodeKnowledgeRef(ref).kind === "source");
  const [selected, setSelected] = useState<string>(sourceRefs[0] ?? "");
  const source = useCapability<KnowledgeCapabilityOutput<"knowledge.read">>(
    "knowledge.read",
    { ref: selected },
    { enabled: mode !== "forget" && !!selected },
  );
  const sourcePath = source.error ? undefined : source.data?.path;
  useEffect(() => {
    const abort = new AbortController();
    void api
      .call<Preview>("memory.forget", { mode: "preview", ref: item.ref }, { write: true, signal: abort.signal })
      .then(setPreview, (failure) => {
        if (!abort.signal.aborted) setError(message(failure));
      });
    return () => abort.abort();
  }, [api, item.ref]);

  async function apply() {
    if (busy || !preview) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.call<KnowledgeCapabilityOutput<"memory.forget">>(
        "memory.forget",
        { mode: "apply", ref: item.ref, expectedRevision: item.revision },
        { write: true },
      );
      if (result.mode === "apply") forgotten(result.cleanupId);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title="遗忘记忆"
      wide
      initialFocusRef={cancel}
      onClose={() => {
        if (!busy) close();
      }}
      error={error}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={close}>
            取消
          </Button>
          {mode === "forget" ? (
            <Button variant="danger" loading={busy} disabled={!preview || busy} onClick={() => void apply()}>
              确认遗忘
            </Button>
          ) : (
            <Button
              variant={mode === "delete" ? "danger" : "primary"}
              disabled={!sourcePath}
              onClick={() => {
                if (sourcePath) {
                  close();
                  sourceAction(sourcePath, mode);
                }
              }}
            >
              {mode === "delete" ? "打开删除确认" : "打开来源用途"}
            </Button>
          )}
        </>
      }
    >
      <div className="notes-kn-stack">
        <fieldset className="notes-kn-stack">
          <legend className="notes-kn-visually-hidden">操作对象</legend>
          {(
            [
              ["forget", "遗忘这条知识", "记忆和历史修订立即失效，来源文件及会话原件保留。"],
              ["purposes", "停止来源用途", "保留记忆，在来源侧栏调整提取和 Wiki 等用途。"],
              ["delete", "删除原文件", "在文件删除对话框确认移到系统回收站。"],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="notes-kn-choice" data-selected={mode === value || undefined}>
              <input
                type="radio"
                name={modeName}
                checked={mode === value}
                disabled={busy || (value !== "forget" && !sourceRefs.length)}
                onChange={() => setMode(value)}
              />
              <span>
                <strong>{label}</strong>
                <span className="notes-kn-meta">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {mode === "forget" ? (
          <>
            <Banner tone="danger">遗忘会立即阻断读取和再提取，并清理本地派生副本。此操作不能撤销。</Banner>
            <section className="notes-kn-stack">
              <h3>立即失效</h3>
              <p>当前记忆、历史、检索和相关派生内容在提交成功时同步阻断。</p>
            </section>
            <section className="notes-kn-stack">
              <h3>后台清理</h3>
              {preview ? <CleanupSteps steps={preview.cleanup} /> : !error && <p role="status">正在核对清理范围…</p>}
            </section>
            <section className="notes-kn-stack">
              <h3>外部副本</h3>
              <p>外部备份、已发送内容与第三方日志由副本持有方管理。</p>
            </section>
          </>
        ) : (
          <>
            {sourceRefs.length > 1 && (
              <Field label="来源修订">
                <Select aria-label="来源修订" value={selected} onChange={(event) => setSelected(event.target.value)}>
                  {sourceRefs.map((ref, index) => (
                    <option key={ref} value={ref}>
                      来源 {index + 1} · {decodeKnowledgeRef(ref).revision.slice(0, 14)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {source.error ? (
              <Banner>{message(source.error)}</Banner>
            ) : source.isLoading ? (
              <p role="status">核对来源文件…</p>
            ) : sourcePath ? (
              <p>{sourcePath}</p>
            ) : (
              <p>此引用没有可操作的原文件。</p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

export function ForgottenMemory({
  selected,
  select,
}: {
  selected: string | undefined;
  select(id: string | undefined): void;
}) {
  const api = useEngine();
  const cache = useQueryClient();
  const list = useCapability<Cleanup[]>("memory.cleanup.list");
  const [failure, setFailure] = useState<string>();
  const current = list.data?.find(({ cleanupId }) => cleanupId === selected) ?? list.data?.at(-1);
  const refresh = () => cache.invalidateQueries({ queryKey: [api.vaultId, "memory.cleanup.list"] });
  useEngineEvents((event) => {
    if (
      event.type === "knowledge.policyChanged" ||
      (event.type === "entity.changed" && (event.payload as { kind?: string }).kind === "knowledge-cleanup")
    )
      void refresh();
  });
  if (list.error) return <p role="alert">{message(list.error)}</p>;
  return (
    <section aria-label="遗忘记录" className="notes-wiki-content">
      {!current && !list.isLoading && <EmptyState title="没有遗忘记录" />}
      {(list.data?.length ?? 0) > 1 && (
        <ul>
          {list.data?.map((report, index) => (
            <li key={report.cleanupId}>
              <Button onClick={() => select(report.cleanupId)}>查看遗忘记录 {index + 1}</Button>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <div className="notes-kn-card">
          <Badge tone="danger">已遗忘记录</Badge>
          <h3>遗忘清理</h3>
          <p role="status">已阻止继续读取</p>
          <CleanupSteps steps={current.cleanup} />
          <p className="notes-kn-meta">外部备份、已发送内容与第三方日志仍由副本持有方管理。</p>
          {current.cleanup.some(({ state }) => state === "pending" || state === "failed") && (
            <Button
              onClick={() => {
                setFailure(undefined);
                void api
                  .call("memory.cleanup.retry", { cleanupId: current.cleanupId }, { write: true })
                  .then(refresh, (reason) => setFailure(message(reason)));
              }}
            >
              重试清理
            </Button>
          )}
          {failure && <p role="alert">{failure}</p>}
        </div>
      )}
    </section>
  );
}

export function MemoryTimeline({ reference, select }: { reference: KnowledgeRef; select(ref: KnowledgeRef): void }) {
  const { zone } = useWorkbenchTimeZone();
  const timeline = useCapability<KnowledgeCapabilityOutput<"memory.timeline">>("memory.timeline", { ref: reference });
  const [effective, setEffective] = useState<string | null>(null);
  const [known, setKnown] = useState<string | null>(null);
  if (timeline.error) return <Banner tone="danger">{message(timeline.error)}</Banner>;
  if (!timeline.data) return <p role="status">正在读取修订…</p>;
  const rows = timeline.data;
  const now = new Date().toISOString();
  const at = Date.parse(effective ?? known ?? now);
  const knownAt = Date.parse(known ?? now);
  const bounds = rows.flatMap((row) =>
    [row.validFrom, row.validTo].filter((value): value is string => !!value).map(Date.parse),
  );
  const day = 24 * 60 * 60 * 1000;
  const first = Math.min(at, ...bounds) - day;
  const last = Math.max(at, ...bounds) + day;
  const offset = (value: number) => ((value - first) * 100) / (last - first);
  const answer = [...rows]
    .filter(
      (row) =>
        (!row.validFrom || Date.parse(row.validFrom) <= at) &&
        (!row.validTo || at < Date.parse(row.validTo)) &&
        Date.parse(row.recordedAt) <= knownAt &&
        (!row.supersededAt || knownAt < Date.parse(row.supersededAt)),
    )
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
  return (
    <div className="notes-kn-stack">
      <div className="notes-knowledge-fields">
        <TimeQueryField label="当时有效" value={effective} set={setEffective} />
        <TimeQueryField label="记录时间" value={known} set={setKnown} />
      </div>
      {(effective || known) && (
        <Banner tone="blue">
          {answer ? "匹配修订 " + decodeKnowledgeRef(answer.ref).revision : "此时点没有匹配的修订。"}
        </Banner>
      )}
      {rows.map((row) => {
        const start = offset(row.validFrom ? Date.parse(row.validFrom) : first);
        const end = offset(row.validTo ? Date.parse(row.validTo) : last);
        return (
          <section className="notes-kn-card" key={row.ref} data-picture={row.ref === answer?.ref || undefined}>
            <Button variant="ghost" onClick={() => select(row.ref)}>
              {decodeKnowledgeRef(row.ref).revision} · 获知于 {formatVaultInstant(row.recordedAt, zone)}
            </Button>
            <div className="notes-kn-timeline-range" aria-hidden>
              <span style={{ marginInlineStart: start + "%", inlineSize: Math.max(1, end - start) + "%" }} />
            </div>
            <p className="notes-kn-meta">
              有效 {row.validFrom ? formatVaultInstant(row.validFrom, zone) : "未指定"} 至{" "}
              {row.validTo ? formatVaultInstant(row.validTo, zone) : "未设结束"}
            </p>
            {row.supersededAt && <p className="notes-kn-meta">被替代于 {formatVaultInstant(row.supersededAt, zone)}</p>}
          </section>
        );
      })}
    </div>
  );
}

export function TimeQueryField({
  label,
  value,
  set,
}: {
  label: string;
  value: string | null;
  set(value: string | null): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  return (
    <DateTimeField
      label={label}
      showLabel
      timeZone={zone}
      field={{ kind: "instant", value }}
      onChange={(field) => {
        if (field.kind === "instant") set(field.value);
      }}
    />
  );
}

export function KnowledgeRestoreNotice({ writable }: { writable: boolean }) {
  const api = useEngine();
  const cache = useQueryClient();
  const status = useCapability<KnowledgeCapabilityOutput<"knowledge.restore.status">>(
    "knowledge.restore.status",
    {},
    { enabled: writable },
  );
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!status.data?.isolated) return null;
  const acknowledge = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.call(
        "knowledge.restore.approve",
        { expectedDeletionEpoch: status.data!.deletionEpoch },
        { write: true },
      );
      await cache.invalidateQueries({ queryKey: [api.vaultId] });
      setConfirm(false);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="notes-kn-toolbar notes-kn-notice-bar">
      <p role="status">恢复的知识已隔离。无法证明旧备份含有后续全部删除记录。</p>
      <Button onClick={() => setConfirm(true)}>核对恢复治理</Button>
      <DialogPresence>
        {(presentation) =>
          confirm && (
            <Dialog
              compact
              {...presentation}
              title="确认恢复治理"
              initialFocusRef={cancel}
              error={error}
              onClose={() => {
                if (!busy) setConfirm(false);
              }}
              actions={
                <>
                  <Button ref={cancel} disabled={busy} onClick={() => setConfirm(false)}>
                    取消
                  </Button>
                  <Button loading={busy} onClick={() => void acknowledge()}>
                    确认已核对
                  </Button>
                </>
              }
            >
              <p>确认后可在本机查看恢复的受管内容。已有遗忘记录继续生效，来源用途、外部主体和自动化计划须重新配置。</p>
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}
