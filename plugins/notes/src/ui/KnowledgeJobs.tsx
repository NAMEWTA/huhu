import type { EventPayload, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { DialogPresence, type DialogPresentation, AnchoredPopover, Button, Dialog, Field } from "@huhu/ui";
import { createPlanIntentId, useCapability, useEngine, useEngineEvents, useQueryClient, writeAutomationPlanLink } from "@huhu/workbench";
import { ArrowUpRight, History, RefreshCw, Settings2 } from "lucide-react";
import { useId, useRef, useState } from "react";

type Jobs = KnowledgeCapabilityOutput<"knowledge.jobs.list">;
type JobRun = KnowledgeCapabilityOutput<"knowledge.jobs.run">;
type Plan = { plan: { planId: string; title: string; intent: "enabled" | "paused"; availability: { state: "ready" | "blocked"; detail?: string } } | null; schedulerAvailable: boolean };
type Model = {
  available: boolean;
  configured: boolean;
  revision: string | null;
  definition: { enabled: boolean; endpoint: string; model: string; embeddingModel?: string; embeddingDimensions?: number; maintenanceDailyTokens?: number; maintenanceBatchSize?: number } | null;
};
const errors: Record<string, string> = {
  "scheduler-unavailable": "自动化中心已停用",
  "model-unconfigured": "尚未配置知识模型",
  "plan-unavailable": "知识整理计划已移除",
  "stage-unavailable": "该知识阶段尚未提供",
};

const jobStates: Record<Jobs["jobs"][number]["state"], string> = {
  pending: "等待整理",
  running: "整理中",
  committed: "整理已完成",
  "no-op": "整理完成，记忆无需改动",
  retry: "整理等待重试",
  "dead-letter": "整理停止重试",
  blocked: "整理受阻",
  cancelled: "已取消整理",
};
const jobReasons: Record<string, string> = {
  budget: "可用模型预算不足",
  "daily-budget": "今日整理预算已用完",
  schema: "模型返回格式无效",
  finish: "模型返回不完整",
  "fence-changed": "处理期间来源或授权发生变化",
  "invalid-source-or-publication": "来源或发布记录无法核验",
  "lease-exhausted": "处理租约已多次过期",
  "core-file-changed": "核心索引已被编辑，保留现有内容",
  "core-budget": "核心记忆已达容量上限",
  "locked-or-edited": "人工锁定或编辑的记忆已保留",
};

export function KnowledgeJobs({ openAutomations, writable }: { openAutomations?(): void; writable: boolean }) {
  const engine = useEngine();
  const plan = useCapability<Plan>("knowledge.jobs.plan", { stage: "consolidate" });
  const jobs = useCapability<Jobs>("knowledge.jobs.list", { stage: "consolidate", limit: 1 });
  const extraction = useCapability<Jobs>("knowledge.jobs.list", { stage: "extract", limit: 1 });
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: [engine.vaultId, "knowledge.jobs.list"] });
  useEngineEvents((event) => {
    if (event.type === "entity.changed" && (event.payload as EventPayload<"entity.changed">).kind === "periodic-occurrence") void refresh();
  });
  const [edit, setEdit] = useState(false);
  const [historyAnchor, setHistoryAnchor] = useState<HTMLButtonElement | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const pending = useRef<string | null>(null);
  const active = plan.data?.plan;
  const latest = jobs.data?.jobs[0];
  const usage = latest?.maintenance?.usage;
  const reason = latest?.maintenance?.reason;
  const noteworthy = latest?.maintenance?.changes.find(({ reason }) => jobReasons[reason]);

  async function run() {
    if (busy) return;
    setBusy(true);
    setStatus("");
    pending.current ??= createPlanIntentId();
    try {
      const result = await engine.call<JobRun>("knowledge.jobs.run", { stage: "consolidate" }, { write: true, intentKey: pending.current });
      setStatus(result.state === "blocked" ? (errors[result.reason] ?? result.reason) : "已安排一次知识整理。");
      pending.current = null;
      void refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="notes-kn-head-actions">
      {active && openAutomations ? (
        <Button
          layout="pill"
          controlSize="compact"
          icon={ArrowUpRight}
          onClick={() => {
            writeAutomationPlanLink(engine.vaultId, active.planId);
            openAutomations();
          }}
        >
          {active.availability.state === "blocked" ? "整理：计划受阻" : active.intent === "paused" ? "整理：计划已暂停" : "整理：计划运行中"}
        </Button>
      ) : (
        <span className="notes-kn-plan">{plan.isLoading ? "读取整理计划…" : plan.data?.schedulerAvailable ? "未配置整理计划" : "自动化中心不可用"}</span>
      )}
      {writable && (
        <>
          <Button layout="pill" controlSize="compact" icon={RefreshCw} loading={busy} disabled={!active || active.availability.state === "blocked"} onClick={() => void run()}>
            立即整理
          </Button>
          <Button layout="pill" controlSize="compact" icon={Settings2} onClick={() => setEdit(true)}>
            模型设置
          </Button>
        </>
      )}
      {(status || latest || active?.availability.detail || extraction.data?.jobs[0]?.reason === "MATERIAL_BUDGET") && (
        <>
          <Button ref={setHistoryAnchor} icon={History} aria-haspopup="dialog" aria-expanded={historyOpen} onClick={() => setHistoryOpen((open) => !open)}>
            整理记录
          </Button>
          <AnchoredPopover anchor={historyAnchor} open={historyOpen} onOpenChange={setHistoryOpen} returnFocus={historyAnchor} variant="list" align="end" role="dialog" aria-label="整理记录">
            {active?.availability.detail && <p>{active.availability.detail}</p>}
            {latest && <p>{jobStates[latest.state]}</p>}
            {usage && (
              <details>
                <summary>技术详情</summary>
                <p>
                  本次 {usage.chargedTokens} / {usage.maxTokens} tokens · {usage.calls} 次调用 · 今日 {usage.dayTokens} / {usage.dailyLimit} tokens
                </p>
              </details>
            )}
            {reason && <p>{jobReasons[reason] ?? reason}</p>}
            {extraction.data?.jobs[0]?.reason === "MATERIAL_BUDGET" && <p>提取受阻。来源超出本次材料预算，可缩短原文或提高材料预算后重试。</p>}
            {noteworthy && <p>{jobReasons[noteworthy.reason]}</p>}
          </AnchoredPopover>
        </>
      )}
      {status && (
        <span role="status" className="notes-kn-visually-hidden">
          {status}
        </span>
      )}
      <DialogPresence>{(presentation) => edit && <ModelSettings presentation={presentation} close={() => setEdit(false)} />}</DialogPresence>
    </div>
  );
}

export function ModelSettings({ presentation, close }: { close(): void } & { presentation?: DialogPresentation }) {
  const info = useCapability<Model>("knowledge.model.read", {});
  return info.data ? (
    <ModelForm {...(presentation && { presentation })} key={info.data.revision} model={info.data} close={close} />
  ) : (
    <Dialog compact {...(presentation ?? { open: true })} title="知识模型设置" onClose={close} error={info.error?.message}>
      <p role="status">读取配置…</p>
    </Dialog>
  );
}

function ModelForm({ presentation, model, close }: { model: Model; close(): void } & { presentation?: DialogPresentation }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const id = useId();
  const [enabled, setEnabled] = useState(model.definition?.enabled ?? true);
  const [endpoint, setEndpoint] = useState(model.definition?.endpoint ?? "");
  const [name, setName] = useState(model.definition?.model ?? "");
  const [embedding, setEmbedding] = useState(model.definition?.embeddingModel ?? "");
  const [dimensions, setDimensions] = useState(model.definition?.embeddingDimensions?.toString() ?? "");
  const [daily, setDaily] = useState(model.definition?.maintenanceDailyTokens ?? 48_000);
  const [batch, setBatch] = useState(model.definition?.maintenanceBatchSize ?? 6);
  const [key, setKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    if (busy || !model.available) return;
    setBusy(true);
    setError(undefined);
    try {
      await engine.call(
        "knowledge.model.configure",
        {
          expectedRevision: model.revision,
          endpoint,
          model: name,
          enabled,
          maintenanceDailyTokens: daily,
          maintenanceBatchSize: batch,
          ...(embedding.trim() && { embeddingModel: embedding.trim() }),
          ...(embedding.trim() && dimensions && { embeddingDimensions: Number(dimensions) }),
          key: clearKey ? { action: "clear" } : key ? { action: "replace", value: key } : { action: "keep" },
        },
        { write: true },
      );
      close();
      void qc.invalidateQueries({ queryKey: [engine.vaultId] });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title="知识模型设置"
      error={error}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button onClick={close} disabled={busy}>
            取消
          </Button>
          <Button type="submit" form={id} variant="primary" loading={busy} disabled={!model.available}>
            保存
          </Button>
        </>
      }
    >
      {!model.available && <p role="status">当前宿主没有知识模型凭据存储。</p>}
      <form
        id={id}
        className="notes-knowledge-model-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> 启用知识模型
        </label>
        <Field label="服务端点" htmlFor={id + "-url"}>
          <input className="hu-input" id={id + "-url"} type="url" required value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
        </Field>
        <Field label="生成模型" htmlFor={id + "-name"}>
          <input className="hu-input" id={id + "-name"} required value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="嵌入模型（可选）" htmlFor={id + "-embedding"}>
          <input className="hu-input" id={id + "-embedding"} value={embedding} onChange={(event) => setEmbedding(event.target.value)} />
        </Field>
        <Field label="嵌入维度" htmlFor={id + "-dimensions"}>
          <input className="hu-input" id={id + "-dimensions"} type="number" min={1} max={8192} value={dimensions} required={!!embedding.trim()} disabled={!embedding.trim()} onChange={(event) => setDimensions(event.target.value)} />
        </Field>
        <Field label="每日整理预算（tokens）" htmlFor={id + "-daily"}>
          <input className="hu-input" id={id + "-daily"} type="number" min={100} max={1_000_000} required value={daily} onChange={(event) => setDaily(Number(event.target.value))} />
        </Field>
        <Field label="每批记忆条数" htmlFor={id + "-batch"}>
          <input className="hu-input" id={id + "-batch"} type="number" min={1} max={24} required value={batch} onChange={(event) => setBatch(Number(event.target.value))} />
        </Field>
        <Field label="替换 API 密钥" htmlFor={id + "-key"}>
          <input className="hu-input" id={id + "-key"} type="password" autoComplete="new-password" disabled={clearKey} value={key} onChange={(event) => setKey(event.target.value)} />
        </Field>
        <label>
          <input type="checkbox" checked={clearKey} onChange={(event) => setClearKey(event.target.checked)} /> 清除现有密钥
        </label>
      </form>
    </Dialog>
  );
}
