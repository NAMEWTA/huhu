import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { Button, Dialog, Field } from "@huhu/ui";
import { createPlanIntentId, useCapability, useEngine, useQueryClient, writeAutomationPlanLink } from "@huhu/workbench";
import { useId, useRef, useState } from "react";

type JobRun = KnowledgeCapabilityOutput<"knowledge.jobs.run">;
type Plan = { plan: { planId: string; title: string; intent: "enabled" | "paused"; availability: { state: "ready" | "blocked"; detail?: string } } | null; schedulerAvailable: boolean };
type Model = { available: boolean; configured: boolean; revision: string | null; definition: { enabled: boolean; endpoint: string; model: string; embeddingModel?: string; embeddingDimensions?: number } | null };
const errors: Record<string, string> = {
  "scheduler-unavailable": "自动化中心已停用",
  "model-unconfigured": "尚未配置知识模型",
  "plan-unavailable": "知识整理计划已移除",
  "stage-unavailable": "该知识阶段尚未提供",
};

export function KnowledgeJobs({ openAutomations, writable }: { openAutomations?(): void; writable: boolean }) {
  const engine = useEngine();
  const plan = useCapability<Plan>("knowledge.jobs.plan", { stage: "consolidate" });
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const pending = useRef<string | null>(null);
  const active = plan.data?.plan;

  async function run() {
    if (busy) return;
    setBusy(true);
    setStatus("");
    pending.current ??= createPlanIntentId();
    try {
      const result = await engine.call<JobRun>("knowledge.jobs.run", { stage: "consolidate" }, { write: true, intentKey: pending.current });
      setStatus(result.state === "blocked" ? (errors[result.reason] ?? result.reason) : "已安排一次知识整理。");
      pending.current = null;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="knowledge-memory-bar">
      <span>{active?.availability.detail ?? (active ? (active.intent === "paused" ? "知识整理已暂停" : "知识整理已启用") : plan.data?.schedulerAvailable ? "没有知识整理计划" : "自动化中心不可用")}</span>
      <div className="knowledge-memory-actions">
        {active && openAutomations && (
          <Button
            onClick={() => {
              writeAutomationPlanLink(engine.vaultId, active.planId);
              openAutomations();
            }}
          >
            打开整理计划
          </Button>
        )}
        <Button loading={busy} disabled={!writable || !active || active.availability.state === "blocked"} onClick={() => void run()}>
          立即整理
        </Button>
        <Button disabled={!writable} onClick={() => setEdit(true)}>
          模型设置
        </Button>
      </div>
      {status && <p role="status">{status}</p>}
      {edit && <ModelSettings close={() => setEdit(false)} />}
    </div>
  );
}

function ModelSettings({ close }: { close(): void }) {
  const info = useCapability<Model>("knowledge.model.read", {});
  return info.data ? (
    <ModelForm key={info.data.revision} model={info.data} close={close} />
  ) : (
    <Dialog open title="知识模型设置" onClose={close} error={info.error?.message}>
      <p role="status">读取配置…</p>
    </Dialog>
  );
}

function ModelForm({ model, close }: { model: Model; close(): void }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const id = useId();
  const [enabled, setEnabled] = useState(model.definition?.enabled ?? true);
  const [endpoint, setEndpoint] = useState(model.definition?.endpoint ?? "");
  const [name, setName] = useState(model.definition?.model ?? "");
  const [embedding, setEmbedding] = useState(model.definition?.embeddingModel ?? "");
  const [dimensions, setDimensions] = useState(model.definition?.embeddingDimensions?.toString() ?? "");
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
      open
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
        className="knowledge-model-form"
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
