import { refreshNoteReads } from "./note-read-models.js";
import type { EventPayload, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, type DialogPresentation, AnchoredPopover, Button, Dialog, Field } from "@huhu/ui";
import {
  createPlanIntentId,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  useWorkbenchTimeZone,
  writeAutomationPlanLink,
} from "@huhu/workbench";
import { ArrowUpRight, History, RefreshCw, Settings2 } from "lucide-react";
import { useId, useRef, useState } from "react";

type Jobs = KnowledgeCapabilityOutput<"knowledge.jobs.list">;
type JobRun = KnowledgeCapabilityOutput<"knowledge.jobs.run">;
type Plan = KnowledgeCapabilityOutput<"knowledge.jobs.plan">;
type Model = {
  available: boolean;
  configured: boolean;
  revision: string | null;
  definition: {
    enabled: boolean;
    endpoint: string;
    model: string;
    maintenanceDailyTokens?: number;
    maintenanceBatchSize?: number;
  } | null;
};
const errors: Record<string, string> = {
  "scheduler-unavailable": "自动化中心已停用",
  "model-unconfigured": "尚未配置知识模型",
  "plan-unavailable": "知识整理计划已移除",
  "stage-unavailable": "该知识阶段尚未提供",
};

const planBlocks: Record<Extract<NonNullable<Plan["plan"]>["availability"], { state: "blocked" }>["reason"], string> = {
  "plugin-disabled": "来源插件未启用",
  "read-only": "当前知识库只读",
  "foreign-owner": "由另一设备执行整理",
  "credentials-unavailable": "请检查知识模型设置和凭据",
  "connection-unavailable": "整理所需的连接不可用",
  "domain-conflict": "来源状态冲突",
  "target-unavailable": "整理目标不可用",
  "needs-adjustment": "请在自动化中心调整整理计划",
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
  ...errors,
  SOURCE_CHANGED: "来源已变更，请核对最新内容后重试",
  SOURCE_PENDING_RECONCILIATION: "来源正在同步，请稍后重试",
  REVISION_UNAVAILABLE: "无法读取所需版本，请检查来源",
  SNAPSHOT_INVALIDATED: "整理期间内容发生变化，请重试",
  INDEX_NOT_READY: "知识索引尚未就绪，请稍后重试",
  MODEL_UNAVAILABLE: "知识模型不可用，请检查模型设置",
  MATERIAL_BUDGET: "来源超出材料预算，请缩短原文或提高预算后重试",
  WIKI_STALE: "Wiki 需要更新",
  COVERAGE_INCOMPLETE: "部分来源尚未处理",
  "waiting-time": "距离开始整理或上次完成还未满 24 小时",
  "waiting-sessions": "同一范围内已完成提取的新会话还不足 5 个",
  "waiting-retry": "等待上一批材料继续处理",
  "no-material": "暂无需要整理的材料",
  "separate-review": "确认状态不同，保留候选供单独审核",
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
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const plan = useCapability<Plan>("knowledge.jobs.plan", { stage: "consolidate" });
  const active = plan.error ? undefined : plan.data?.plan;
  const jobs = useCapability<Jobs>(
    "knowledge.jobs.list",
    { stage: "consolidate", planId: active?.planId, limit: 1 },
    { enabled: !!active },
  );
  const extraction = useCapability<Jobs>("knowledge.jobs.list", { stage: "extract", limit: 1 });
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all(
      ["knowledge.jobs.list", "knowledge.jobs.plan"].map((key) =>
        qc.invalidateQueries({ queryKey: [engine.vaultId, key] }),
      ),
    );
  useEngineEvents((event) => {
    if (
      event.type === "entity.changed" &&
      (event.payload as EventPayload<"entity.changed">).kind === "periodic-occurrence"
    )
      void refresh();
  });
  const [edit, setEdit] = useState(false);
  if (edit && !writable) setEdit(false);
  const [historyAnchor, setHistoryAnchor] = useState<HTMLButtonElement | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const pending = useRef<string | null>(null);
  const latest = jobs.error ? undefined : jobs.data?.jobs.find((job) => job.planId === active?.planId);
  const lastSuccess = latest?.lastSuccessfulAt ?? active?.lastSuccessfulAt;
  const reason = latest?.maintenance?.reason ?? latest?.reason;
  const failure = latest?.state === "dead-letter" || latest?.state === "blocked" || latest?.state === "retry";
  const explanation = (reason && jobReasons[reason]) || (failure ? "请检查模型设置和来源权限后重试" : null);
  const noteworthy = latest?.maintenance?.changes.find(
    (change) => change.reason !== reason && jobReasons[change.reason],
  );

  async function run() {
    if (busy) return;
    setBusy(true);
    setStatus("");
    pending.current ??= createPlanIntentId();
    try {
      const result = await engine.call<JobRun>(
        "knowledge.jobs.run",
        { stage: "consolidate" },
        { write: true, intentKey: pending.current },
      );
      setStatus(
        result.state === "blocked"
          ? (errors[result.reason] ?? "暂时无法整理，请检查整理计划。")
          : "已安排一次知识整理。",
      );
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
          {active.availability.state === "blocked"
            ? "整理：计划受阻"
            : active.intent === "paused"
              ? "整理：计划已暂停"
              : "整理：计划运行中"}
        </Button>
      ) : (
        <span className="notes-kn-plan">
          {active
            ? "知识整理"
            : plan.isLoading
              ? "读取整理计划…"
              : plan.error
                ? "无法读取整理计划"
                : plan.data?.schedulerAvailable
                  ? "未配置整理计划"
                  : "自动化中心不可用"}
        </span>
      )}
      {writable && (
        <>
          <Button
            layout="pill"
            controlSize="compact"
            icon={RefreshCw}
            loading={busy}
            disabled={!active || active.availability.state === "blocked"}
            onClick={() => void run()}
          >
            {failure ? "重试整理" : "立即整理"}
          </Button>
          <Button layout="pill" controlSize="compact" icon={Settings2} onClick={() => setEdit(true)}>
            模型设置
          </Button>
        </>
      )}
      {(active || extraction.data?.jobs[0]?.reason === "MATERIAL_BUDGET") && (
        <>
          <Button
            ref={setHistoryAnchor}
            icon={History}
            aria-haspopup="dialog"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((open) => !open)}
          >
            整理记录
          </Button>
          <AnchoredPopover
            anchor={historyAnchor}
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            returnFocus={historyAnchor}
            variant="list"
            align="end"
            role="dialog"
            aria-label="整理记录"
          >
            {active?.availability.state === "blocked" && <p>{planBlocks[active.availability.reason]}</p>}
            {jobs.error && <p role="alert">无法读取整理记录，请稍后重试。</p>}
            {latest && <p>{jobStates[latest.state]}</p>}
            {explanation && <p>{explanation}</p>}
            {latest && (
              <p>
                {latest.trigger === "manual" ? "手动运行" : "定时检查"} ·{" "}
                <time dateTime={latest.actualAt ?? latest.updatedAt}>
                  {formatVaultInstant(latest.actualAt ?? latest.updatedAt, zone)}
                </time>
              </p>
            )}
            {active?.intent === "enabled" && active.nextAt && (
              <p>
                下次检查 <time dateTime={active.nextAt}>{formatVaultInstant(active.nextAt, zone)}</time>
              </p>
            )}
            {lastSuccess && (
              <p>
                上次完整整理 <time dateTime={lastSuccess}>{formatVaultInstant(lastSuccess, zone)}</time>
              </p>
            )}
            {latest?.maintenance?.retryAt && (
              <p>
                下次重试{" "}
                <time dateTime={latest.maintenance.retryAt}>
                  {formatVaultInstant(latest.maintenance.retryAt, zone)}
                </time>
              </p>
            )}
            {extraction.data?.jobs[0]?.reason === "MATERIAL_BUDGET" && (
              <p>提取受阻。来源超出本次材料预算，可缩短原文或提高材料预算后重试。</p>
            )}
            {noteworthy && <p>{jobReasons[noteworthy.reason]}</p>}
          </AnchoredPopover>
        </>
      )}
      {status && <span role="status">{status}</span>}
      <DialogPresence>
        {(presentation) => edit && <ModelSettings presentation={presentation} close={() => setEdit(false)} />}
      </DialogPresence>
    </div>
  );
}

export function ModelSettings({ presentation, close }: { close(): void } & { presentation?: DialogPresentation }) {
  const info = useCapability<Model>("knowledge.model.read", {});
  return info.data ? (
    <ModelForm {...(presentation && { presentation })} key={info.data.revision} model={info.data} close={close} />
  ) : (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title="知识模型设置"
      onClose={close}
      error={info.error?.message}
    >
      <p role="status">读取配置…</p>
    </Dialog>
  );
}

function ModelForm({
  presentation,
  model,
  close,
}: { model: Model; close(): void } & { presentation?: DialogPresentation }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const id = useId();
  const [enabled, setEnabled] = useState(model.definition?.enabled ?? true);
  const [endpoint, setEndpoint] = useState(model.definition?.endpoint ?? "");
  const [name, setName] = useState(model.definition?.model ?? "");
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
          key: clearKey ? { action: "clear" } : key ? { action: "replace", value: key } : { action: "keep" },
        },
        { write: true },
      );
      close();
      void refreshNoteReads(qc, engine.vaultId, "model");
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
      {!model.available && <p role="status">当前资料库的知识模型凭据存储不可用。</p>}
      <form
        id={id}
        className="notes-knowledge-model-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />{" "}
          启用知识模型
        </label>
        <Field label="服务端点" htmlFor={id + "-url"}>
          <input
            className="hu-input"
            id={id + "-url"}
            type="url"
            required
            value={endpoint}
            onChange={(event) => setEndpoint(event.target.value)}
          />
        </Field>
        <Field label="生成模型" htmlFor={id + "-name"}>
          <input
            className="hu-input"
            id={id + "-name"}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="每日整理预算（tokens）" htmlFor={id + "-daily"}>
          <input
            className="hu-input"
            id={id + "-daily"}
            type="number"
            min={100}
            max={1_000_000}
            required
            value={daily}
            onChange={(event) => setDaily(Number(event.target.value))}
          />
        </Field>
        <Field label="每批记忆条数" htmlFor={id + "-batch"}>
          <input
            className="hu-input"
            id={id + "-batch"}
            type="number"
            min={1}
            max={24}
            required
            value={batch}
            onChange={(event) => setBatch(Number(event.target.value))}
          />
        </Field>
        <Field label="替换 API 密钥" htmlFor={id + "-key"}>
          <input
            className="hu-input"
            id={id + "-key"}
            type="password"
            autoComplete="new-password"
            disabled={clearKey}
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </Field>
        <p>API 密钥保存在当前资料库中，普通 Git 同步可携带此密钥。</p>
        <label>
          <input type="checkbox" checked={clearKey} onChange={(event) => setClearKey(event.target.checked)} />{" "}
          清除现有密钥
        </label>
      </form>
    </Dialog>
  );
}
