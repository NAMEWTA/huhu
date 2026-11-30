import type { KnowledgeCapabilityOutput, KnowledgeReadItem, KnowledgeRef } from "@huhu/contracts";
import { Button, DateTimeField, Dialog } from "@huhu/ui";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useEffect, useRef, useState } from "react";

type Cleanup = KnowledgeCapabilityOutput<"memory.cleanup.read">;
type Preview = Extract<KnowledgeCapabilityOutput<"memory.forget">, { mode: "preview" }>;
const categories: Record<Cleanup["cleanup"][number]["kind"], string> = {
  source: "原始来源",
  revision: "来源修订",
  evidence: "证据片段",
  claim: "结论记录",
  index: "搜索与向量索引",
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
    <ul>
      {steps.map((step) => (
        <li key={step.kind}>
          {categories[step.kind]} · {states[step.state]}
          {step.count ? `（${step.count}）` : ""}
          {step.reason ? ` · ${step.reason}` : ""}
        </li>
      ))}
    </ul>
  );
}

export function ForgetMemory({ item, close, forgotten }: { item: KnowledgeReadItem; close(): void; forgotten(id: string): void }) {
  const api = useEngine();
  const cancel = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    void api.call<Preview>("memory.forget", { mode: "preview", ref: item.ref }, { write: true, signal: abort.signal }).then(setPreview, (failure) => {
      if (!abort.signal.aborted) setError(message(failure));
    });
    return () => abort.abort();
  }, [api, item.ref]);

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.call<KnowledgeCapabilityOutput<"memory.forget">>("memory.forget", { mode: "apply", ref: item.ref, expectedRevision: item.revision }, { write: true });
      if (result.mode === "apply") forgotten(result.cleanupId);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      title="遗忘记忆"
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
          <Button variant="danger" loading={busy} disabled={!preview || busy} onClick={() => void apply()}>
            确认遗忘
          </Button>
        </>
      }
    >
      <p>提交后立即阻断这条记忆、历史版本和相关派生内容，随后清理本地副本。原始笔记与系统回收站里的文件保留在原处。</p>
      {preview ? <CleanupSteps steps={preview.cleanup} /> : !error && <p role="status">正在核对清理范围…</p>}
    </Dialog>
  );
}

export function ForgottenMemory({ selected, select }: { selected: string | undefined; select(id: string | undefined): void }) {
  const api = useEngine();
  const cache = useQueryClient();
  const list = useCapability<Cleanup[]>("memory.cleanup.list");
  const [failure, setFailure] = useState<string>();
  const current = list.data?.find(({ cleanupId }) => cleanupId === selected) ?? list.data?.at(-1);
  const refresh = () => cache.invalidateQueries({ queryKey: [api.vaultId, "memory.cleanup.list"] });
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || (event.type === "entity.changed" && (event.payload as { kind?: string }).kind === "knowledge-cleanup")) void refresh();
  });
  if (list.error) return <p role="alert">{message(list.error)}</p>;
  return (
    <section aria-label="遗忘记录" className="notes-wiki-content">
      {!current && !list.isLoading && <p>没有遗忘记录。</p>}
      {(list.data?.length ?? 0) > 1 && (
        <ul>
          {list.data?.map((report) => (
            <li key={report.cleanupId}>
              <Button onClick={() => select(report.cleanupId)}>查看删除代次 {report.deletionEpoch}</Button>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <div className="notes-knowledge-memory-detail">
          <h3>遗忘清理</h3>
          <p role="status">已阻断读取 · 删除代次 {current.deletionEpoch}</p>
          <CleanupSteps steps={current.cleanup} />
          {current.cleanup.some(({ state }) => state === "pending" || state === "failed") && (
            <Button
              onClick={() => {
                setFailure(undefined);
                void api.call("memory.cleanup.retry", { cleanupId: current.cleanupId }, { write: true }).then(refresh, (reason) => setFailure(message(reason)));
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
  const timeline = useCapability<KnowledgeCapabilityOutput<"memory.timeline">>("memory.timeline", { ref: reference });
  return (
    <details>
      <summary>时间线</summary>
      {timeline.error && <p role="alert">{message(timeline.error)}</p>}
      <ul>
        {timeline.data?.map((row) => (
          <li key={row.ref}>
            <Button onClick={() => select(row.ref)}>获知于 {row.recordedAt}</Button>
            <p>
              有效范围 {row.validFrom ?? "未指定"} 至 {row.validTo ?? "未指定"}
              {row.supersededAt ? ` · 此版本替代于 ${row.supersededAt}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function TimeQueryField({ label, value, set }: { label: string; value: string | null; set(value: string | null): void }) {
  return (
    <DateTimeField
      label={label}
      showLabel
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
  const status = useCapability<KnowledgeCapabilityOutput<"knowledge.restore.status">>("knowledge.restore.status", {}, { enabled: writable });
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!status.data?.isolated) return null;
  const acknowledge = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.call("knowledge.restore.approve", { expectedDeletionEpoch: status.data!.deletionEpoch }, { write: true });
      await cache.invalidateQueries({ queryKey: [api.vaultId] });
      setConfirm(false);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="notes-knowledge-memory-bar">
      <p role="status">恢复的知识已隔离。无法证明旧备份含有后续全部删除记录。</p>
      <Button onClick={() => setConfirm(true)}>核对恢复治理</Button>
      {confirm && (
        <Dialog
          open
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
          <p>确认后可在本机查看恢复的受管内容。已知墓碑继续生效，来源用途、外部主体和自动化计划须重新配置。</p>
        </Dialog>
      )}
    </div>
  );
}
