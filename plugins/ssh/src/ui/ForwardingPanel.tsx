import {
  ActionMenuButton,
  type ActionMenuEntry,
  useRetainedValue,
  DialogPresence,
  Button,
  ChoiceSwitch,
  Dialog,
  EmptyState,
} from "@huhu/ui";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { Plus } from "lucide-react";
import { FORWARD_RULES, FORWARD_RUNS, useForwardingTraffic, useTrafficVisible } from "./use-forwarding-traffic.js";
import { useCapability, useEngine } from "@huhu/workbench";
import { useRef, useState } from "react";
import { FORWARD_BIND, forwardLabels, type ForwardRule, type ForwardRun } from "../shared/forwarding.js";
import type { HostKeyPrompt } from "../shared/trust.js";
import { HostKeyDialog, hostEndpoint } from "./HostKeyDialog.js";
import type { Host } from "./host-record.js";
import { useRemovedRows } from "./useRemovedRows.js";
import { formatSshBytes } from "./transfer-bytes.js";
import { ForwardRuleEditor, type ForwardDraft } from "./ForwardRuleEditor.js";

const phases: Record<ForwardRun["state"], string> = {
  starting: "正在启动",
  waiting: "等待核对主机指纹",
  running: "监听中",
  stopping: "正在停止",
  "stop-failed": "尚未确认端口释放",
  failed: "启动失败",
  interrupted: "连接中断，待恢复",
  stopped: "已停止",
};

const knownTrafficCount = (value: number) => Number.isSafeInteger(value) && value >= 0;
const trafficCount = (value: number) => (knownTrafficCount(value) ? value : "未知");

/** A rounded display is never substituted for the exact engine counter. */
function TrafficBytes({ value, direction }: { value: number; direction: "uploaded" | "downloaded" }) {
  const known = knownTrafficCount(value);
  const exact = known ? `${value} B` : "字节未知";
  const summary = known ? formatSshBytes(value) : "—";
  return (
    <span data-testid={`ssh-forward-${direction}`} title={exact}>
      {summary === exact ? (
        summary
      ) : (
        <>
          <span aria-hidden="true">{summary}</span>
          <span className="ssh-visually-hidden">{exact}</span>
        </>
      )}
    </span>
  );
}

function RunningState({ run }: { run?: ForwardRun | undefined }) {
  const accepted = run && knownTrafficCount(run.accepted) ? run.accepted : undefined;
  return (
    <>
      <p role="status">
        {run?.state === "running" && run.listener?.device === "remote"
          ? "服务端已确认"
          : run
            ? phases[run.state]
            : "已配置"}
      </p>
      {run?.listener?.device === "local" && (
        <p>
          服务端实际监听 <code>{hostEndpoint(run.listener)}</code>
        </p>
      )}
      {run?.listener?.device === "remote" && (
        <>
          <p>
            远端请求 <code>{hostEndpoint({ host: run.listener.requestedHost, port: run.listener.requestedPort })}</code>{" "}
            · 服务端确认端口 <strong>{run.listener.port}</strong>
          </p>
          <p>实际绑定地址由服务端策略（如 GatewayPorts）决定，客户端无法核验。</p>
        </>
      )}
      {run?.connection && (
        <p>
          {run.connection.kind === "borrowed" ? "借用会话连接" : "专用隧道连接"} · {run.connection.holders} 条规则持有
        </p>
      )}
      {run && (run.listener || (accepted !== undefined && accepted > 0)) && (
        <p>
          活动 {trafficCount(run.active)} · 累计 {trafficCount(run.accepted)} · 上传{" "}
          <TrafficBytes value={run.uploaded} direction="uploaded" /> · 下载{" "}
          <TrafficBytes value={run.downloaded} direction="downloaded" />
        </p>
      )}
      {run?.state === "running" && (
        <p>
          {accepted === undefined
            ? "连接计数未知"
            : accepted > 0
              ? "已有连接到达目的地"
              : "监听已建立，尚未确认目的地可达"}
        </p>
      )}
      {run?.message && <p role="alert">{run.message}</p>}
      {run?.lastError && run.state === "running" && <p>{run.lastError}</p>}
    </>
  );
}

export function ForwardingPanel({
  hosts,
  hostId,
  shown = true,
  onReview,
  onPlan,
}: {
  hosts: Host[];
  hostId?: string | undefined;
  shown?: boolean;
  onReview(prompt: HostKeyPrompt): void;
  onPlan?: ((planId: string) => void) | undefined;
}) {
  const engine = useEngine();
  const visible = useTrafficVisible(shown);
  const rules = useCapability<ForwardRule[]>(FORWARD_RULES, {}, { enabled: visible });
  const runs = useCapability<ForwardRun[]>(FORWARD_RUNS, {}, { enabled: visible });
  const [editor, setEditor] = useState<ForwardRule | "new">();
  const [draft, setDraft] = useState<ForwardDraft>();
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState<ForwardRule>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewId, setReviewId] = useState("");
  const visibleRules = rules.data?.filter((rule) => !hostId || rule.hostId === hostId);
  const removingRows = useRemovedRows(visibleRules ?? [], (rule) => rule.id);
  const localRuns = runs.data?.filter(({ source }) => source !== "external");
  const externalRuns =
    runs.data?.filter(
      ({ source, ruleId }) => source === "external" && (!hostId || visibleRules?.some(({ id }) => id === ruleId)),
    ) ?? [];
  const lastReview = useRetainedValue(reviewId || null);
  const selected = runs.data?.find(({ id }) => id === lastReview);
  const watching = runs.data?.some(({ state }) => state === "running");
  const refreshRuns = runs.refetch;
  const active = (id: string) =>
    localRuns?.some(
      (run) => run.ruleId === id && ["running", "starting", "waiting", "stopping", "stop-failed"].includes(run.state),
    ) ?? false;

  useForwardingTraffic(visible, Boolean(watching), refreshRuns);
  async function change(name: string, input: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await engine.call(name, input, { write: true });
      if (name === "ssh.forwarding.rules.save" && editor === "new") setDraft(undefined);
      if (name === "ssh.forwarding.rules.delete" && deleting) {
        removingRows.remove(deleting);
        setDeleting(undefined);
      }
      await Promise.all([rules.refetch(), refreshRuns()]);
      setEditor(undefined);
      setDeleting(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function startWithAutomaticPort(rule: ForwardRule) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { id, revision, boundTarget, ...options } = rule;
      if (!boundTarget) return;
      const next = await engine.call<ForwardRule>(
        "ssh.forwarding.rules.save",
        { ...options, listenPort: 0, previous: { id, expectedRevision: revision } },
        { write: true },
      );
      await engine.call("ssh.forwarding.runs.start", { id: next.id, expectedRevision: next.revision }, { write: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
      await Promise.all([rules.refetch(), refreshRuns()]);
    }
  }

  async function plan(rule: ForwardRule) {
    if (busy || !onPlan) return;
    setBusy(true);
    setError("");
    try {
      const result = await engine.call<{ planId: string }>(
        "ssh.forwarding.plan.configure",
        { id: rule.id, expectedRevision: rule.revision },
        { write: true },
      );
      onPlan(result.planId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ssh-panel-stack" aria-label="端口转发" data-testid="ssh-forwarding">
      <div className="ssh-tunnel-toolbar">
        <Button
          variant="primary"
          icon={Plus}
          disabled={!hosts.length}
          onClick={() => {
            setError("");
            setEditor("new");
          }}
        >
          新建规则
        </Button>
      </div>
      {rules.error && <p role="alert">{rules.error.message}</p>}
      {runs.error && <p role="alert">{runs.error.message}</p>}
      {error && !editor && !deleting && <p role="alert">{error}</p>}
      {visibleRules && removingRows.rows.length === 0 && <EmptyState title="尚未保存转发规则" />}
      <ul className="ssh-rows">
        {removingRows.rows.map((rule) => {
          const run = localRuns?.find(({ ruleId, revision }) => ruleId === rule.id && revision === rule.revision);
          const running = active(rule.id);
          const action = running ? "stop" : run?.state === "interrupted" ? "resume" : "start";
          const stopFailed = run?.state === "stop-failed";
          const menu: ActionMenuEntry[] = [
            ...(run?.prompt ? [{ label: "核对主机指纹…", run: () => setReviewId(run.id) }] : []),
            ...(!!rule.listenPort && run?.state === "failed" && /端口.*占用/.test(run.message ?? "")
              ? [{ label: "改用自动分配端口并启动", disabled: busy, run: () => void startWithAutomaticPort(rule) }]
              : []),
            ...(onPlan && rule.resume ? [{ label: "断线恢复计划…", disabled: busy, run: () => void plan(rule) }] : []),
            ...(run?.prompt || (onPlan && rule.resume) || (!!rule.listenPort && run?.state === "failed")
              ? (["separator"] as const)
              : []),
            {
              label: "编辑…",
              run: () => {
                setError("");
                setEditor(rule);
              },
            },
            {
              label: "删除…",
              danger: true,
              run: () => {
                setError("");
                setDeleting(rule);
              },
            },
          ];
          return (
            <li key={rule.id}>
              <SwipeActionRow
                label={rule.name}
                disabled={busy}
                collapsing={removingRows.isCollapsing(rule)}
                onCollapsed={() => removingRows.finish(rule)}
                onDelete={() => {
                  setError("");
                  setDeleting(rule);
                }}
              >
                <div className="ssh-rule" data-testid="ssh-forward-rule">
                  <div className="ssh-rule-name">
                    <strong>{rule.name}</strong>
                    <p className="muted">
                      {hosts.find(({ id }) => id === rule.hostId)?.name ?? rule.hostId} · {forwardLabels[rule.mode]}
                      {rule.relay === "shell" ? " · ViaShell" : ""}
                    </p>
                    <p className="muted">
                      {rule.mode === "remote" ? "远端申请监听" : "服务端监听"}{" "}
                      <code>
                        {FORWARD_BIND}
                        {rule.listenPort ? `:${rule.listenPort}` : "（自动分配）"}
                      </code>{" "}
                      →{" "}
                      {"target" in rule
                        ? `${rule.mode === "remote" ? "本机" : "远端"} ${hostEndpoint(rule.target)}`
                        : "SSH 出口 · 动态目的地"}
                    </p>
                    <RunningState run={run} />
                  </div>
                  <ChoiceSwitch
                    label={`${rule.name} 启用转发`}
                    checked={running}
                    disabled={busy || run?.state === "stopping"}
                    onChange={() =>
                      void change(`ssh.forwarding.runs.${action}`, { id: rule.id, expectedRevision: rule.revision })
                    }
                  />
                  <ActionMenuButton label={`操作 ${rule.name}`} entries={menu} />
                  {stopFailed && <span className="ssh-rule-note muted">尚未确认端口释放，再次切换会重查释放。</span>}
                </div>
              </SwipeActionRow>
            </li>
          );
        })}
      </ul>
      {externalRuns.length > 0 && (
        <section>
          <h2>外部工具转发</h2>
          <ul className="ssh-transfer-list">
            {externalRuns.map((run) => (
              <li key={run.id}>
                <strong>{rules.data?.find(({ id }) => id === run.ruleId)?.name ?? run.ruleId}</strong>
                <RunningState run={run} />
                {["starting", "running", "interrupted"].includes(run.state) && (
                  <Button
                    disabled={busy}
                    aria-label={`停止外部转发 ${run.id}`}
                    onClick={() => void change("ssh.forwarding.runs.stop", { runId: run.id })}
                  >
                    停止外部转发
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <DialogPresence>
        {(presentation) =>
          editor && (
            <ForwardRuleEditor
              presentation={presentation}
              {...(editor === "new" ? { draft } : { previous: editor })}
              hosts={hostId ? hosts.filter(({ id }) => id === hostId) : hosts}
              hostId={hostId}
              active={editor !== "new" && active(editor.id)}
              busy={busy}
              error={error}
              cancel={(draft) => {
                if (editor === "new") setDraft(draft);
                setError("");
                setEditor(undefined);
              }}
              save={(draft) => void change("ssh.forwarding.rules.save", draft)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          deleting && (
            <Dialog
              {...presentation}
              title="删除转发规则"
              initialFocusRef={cancelDelete}
              busy={busy}
              error={error}
              onClose={() => {
                if (!busy) setDeleting(undefined);
              }}
              actions={
                <>
                  <Button ref={cancelDelete} disabled={busy} onClick={() => setDeleting(undefined)}>
                    取消
                  </Button>
                  <Button
                    variant="danger"
                    loading={busy}
                    onClick={() =>
                      void change("ssh.forwarding.rules.delete", {
                        id: deleting.id,
                        expectedRevision: deleting.revision,
                      })
                    }
                  >
                    删除规则
                  </Button>
                </>
              }
            >
              <p>
                {deleting.name}
                {active(deleting.id) && "。将先停止运行并回收监听。"}
              </p>
            </Dialog>
          )
        }
      </DialogPresence>
      {selected?.prompt && !editor && !deleting && (
        <DialogPresence key={selected.prompt.promptId}>
          {(presentation) =>
            selected.prompt &&
            reviewId === selected.id && (
              <HostKeyDialog
                presentation={presentation}
                key={selected.prompt.promptId}
                prompt={selected.prompt}
                changed={selected.state !== "waiting"}
                onClose={() => setReviewId("")}
                onRefresh={refreshRuns}
                onReview={() => selected.prompt && onReview(selected.prompt)}
              />
            )
          }
        </DialogPresence>
      )}
    </section>
  );
}
