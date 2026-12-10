import { Badge, Button, CrossfadeSwitch, DataTable, Dialog, EmptyState, IconButton, PageHead, SearchBox, showWorkbenchFeedback, useWorkbenchFeedback } from "@huhu/ui";
import { AlertTriangle, CheckCircle2, ChevronRight, Download, HeartPulse, RefreshCw, ShieldCheck, Square, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleProps } from "../contributions.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import type { OpenNotification } from "../notifications/NotificationBell.js";
import { NotificationList, workbenchSourceName, type WorkbenchNotice } from "../notifications/NotificationList.js";
import { host } from "../settings/host.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";
import { registerExitParticipant } from "../state/exit-participants.js";
import { registerFlusher } from "../state/flushers.js";
import { openSettings, type UiState } from "../state/ui-store.js";

interface Check {
  id: string;
  title: string;
  status: "ok" | "warning" | "error";
  detail: string;
  action?: { label: string; target: string; section?: string; capability?: string };
}
interface Run {
  overall: "ok" | "warning" | "error";
  checks: Check[];
}
interface EventRow {
  id: string;
  time: string;
  module: string;
  message: string;
  tone: "success" | "error" | "neutral";
}
const TITLE = { all: "健康中心", logs: "事件日志", notifications: "通知中心" } as Record<string, string>;
const STATE = { ok: "success", warning: "warning", error: "danger" } as const;
/** 没有故障时每项也给一个查看入口（原型：每行右侧的“备份与存储 >”之类）。 */
const DEFAULT_ACTION: Record<string, { label: string; target: string; section?: string; capability?: string }> = {
  plugins: { label: "插件中心", target: "plugins" },
  files: { label: "数据与存储", target: "settings", section: "data" },
  index: { label: "数据与存储", target: "settings", section: "data" },
  watcher: { label: "数据与存储", target: "settings", section: "data" },
  herdr: { label: "HomeCLI", target: "homecli" },
  safe: { label: "保险箱", target: "safe" },
};
const UNCHECKED = ["插件", "文件", "索引", "文件监听", "HomeCLI", "保险箱"];
const STATE_TEXT = { ok: "正常", warning: "需留意", error: "需处理" } as const;
const EVENT_STATE = { error: "故障", success: "成功", neutral: "记录" } as const;

/** 健康中心（原型 Health）：系统状态（诊断）/ 事件日志 / 通知中心。 */
export function HealthModule({ section, ui, onOpenNotification }: ModuleProps & { ui: StoreApi<UiState>; onOpenNotification?: OpenNotification }) {
  const engine = useEngine();
  const qc = useQueryClient();
  // 诊断只在用户点“运行诊断”时执行：打开页面时是“尚未检查”，不显示“正常”（ACC-SY-01）
  const [result, setResult] = useState<Run | null>(null);
  const [state, setState] = useState<"idle" | "running" | "done" | "cancelled" | "failed">("idle");
  const [confirmAction, setConfirmAction] = useState<string | null>(null);
  const [failedAction, setFailedAction] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const savingExport = useRef(false);
  const activeRecovery = useRef(false);
  const pendingRemoval = useRef(new Set<string>());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const [eventDetail, setEventDetail] = useState<EventRow | null>(null);
  const [eventOpen, setEventOpen] = useState(false);
  const eventSearch = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const token = useRef(0);
  const running = state === "running";
  const events = useCapability<{ events: EventRow[]; modules: string[] }>("health.events", { limit: 500, ...(query ? { query } : {}) });
  const notices = useCapability<WorkbenchNotice[]>("notifications.list", {});
  const feedback = useWorkbenchFeedback(engine.vaultId);
  const refresh = (cap: string) => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === cap });
  const call = (cap: string, input: unknown) => engine.call(cap, input, { write: true });
  const { lastKnownZone } = useWorkbenchTimeZone();
  const fmt = (iso: string) => (lastKnownZone ? new Date(iso).toLocaleString("zh-CN", { timeZone: lastKnownZone }) : "—");
  const noticeRows = (notices.data ?? []).filter(({ id }) => !hidden.has(id));
  const unread = noticeRows.filter((n) => !n.read && !leaving.has(n.id)).length;
  const failureText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
  const sourceLabel = (module: string) => (/\p{Script=Han}/u.test(module) ? module : workbenchSourceName(module));
  const overall = result?.overall;

  /** 开始一次新的诊断（会让在途的那次失效）。 */
  function startDiagnostics() {
    const mine = ++token.current;
    setResult(null);
    setState("running");
    void engine
      .call<Run>("health.run", {})
      .then((r) => {
        if (token.current !== mine) return;
        setResult(r);
        setState("done");
      })
      .catch(() => {
        if (token.current !== mine) return;
        setResult(null);
        setState("failed"); // 诊断本身没能运行：不保留任何旧结果
      });
  }
  function runDiagnostics() {
    if (running) {
      // 取消：在途结果丢弃，之前的结果也不再标为当前（ACC-SY-03）
      token.current += 1;
      setResult(null);
      setState("cancelled");
      return;
    }
    startDiagnostics();
  }
  async function runAction(a: { label: string; target: string; section?: string; capability?: string }) {
    if (!a.capability) return a.target === "settings" ? openSettings(ui, a.section) : ui.getState().openModule(a.target);
    const capability = a.capability;
    if (activeRecovery.current) return;
    if (confirmAction !== capability && failedAction !== capability) return setConfirmAction(capability);
    activeRecovery.current = true;
    setActionBusy(capability);
    setConfirmAction(null);
    setFailedAction(null);
    setError(null);
    try {
      await call(capability, {});
      startDiagnostics();
    } catch (cause) {
      setFailedAction(capability);
      setError(`${a.label === "重启 Core" ? "重启 HomeCLI" : a.label}失败。${failureText(cause)}`);
    } finally {
      activeRecovery.current = false;
      setActionBusy(null);
    }
  }

  async function exportDiagnostics() {
    if (savingExport.current) return;
    savingExport.current = true;
    setExporting(true);
    setError(null);
    try {
      const data = await engine.call("health.exportDiagnostics", {});
      const body = JSON.stringify(data, null, 2);
      const h = host();
      if (h?.saveTextFile) {
        if (!(await h.saveTextFile("HUHU-Diagnostics.json", body))) return;
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }));
        a.download = "HUHU-Diagnostics.json";
        a.click();
        URL.revokeObjectURL(a.href);
      }
      feedback("已导出诊断");
    } catch (cause) {
      setError(failureText(cause));
    } finally {
      savingExport.current = false;
      setExporting(false);
    }
  }

  function markRead(ids: string[] | "all") {
    void call("notifications.markRead", { ids })
      .then(() => refresh("notifications.list"))
      .catch((cause: unknown) => {
        showWorkbenchFeedback(`无法标为已读。${failureText(cause)}`, "error");
      });
  }

  function removeNotices(requested: readonly string[]) {
    const ids = requested.filter((id) => !pendingRemoval.current.has(id));
    if (!ids.length) return;
    for (const id of ids) pendingRemoval.current.add(id);
    setLeaving((current) => new Set([...current, ...ids]));
    let writing: Promise<void> | undefined;
    const complete = () => {
      for (const id of ids) pendingRemoval.current.delete(id);
      unregister();
      unregisterVaultSwitch();
      const remaining = (current: ReadonlySet<string>) => new Set([...current].filter((id) => !ids.includes(id)));
      setLeaving(remaining);
      setHidden(remaining);
    };
    const fail = (cause: unknown) => showWorkbenchFeedback(`无法删除通知。${failureText(cause)}`, "error");
    const commit = () => {
      clearTimeout(timer);
      writing ??= call("notifications.delete", { ids })
        .then(() => refresh("notifications.list"))
        .finally(complete);
      return writing;
    };
    const timer = setTimeout(() => void commit().catch(fail), 5000);
    const unregister = registerFlusher(commit);
    const unregisterVaultSwitch = registerExitParticipant(async ({ reason }) => {
      if (reason !== "vault") return true;
      try {
        await commit();
        return true;
      } catch (cause) {
        fail(cause);
        return false;
      }
    });
    showWorkbenchFeedback(ids.length === 1 ? "已移除通知" : `已移除 ${ids.length} 条通知`, "info", {
      action: {
        label: "撤销",
        onClick: () => {
          if (writing) return;
          clearTimeout(timer);
          complete();
        },
      },
    });
  }

  return (
    <div className="hu-module-layout" data-testid="health-module">
      <div className="hu-view-content">
        {error ? (
          <div role="alert" className="hu-callout danger">
            <p>{error}</p>
          </div>
        ) : null}
        <PageHead
          title={TITLE[section] ?? TITLE["all"]!}
          actions={
            <>
              <Button icon={Download} controlSize="compact" data-testid="health-export" loading={exporting} onClick={() => void exportDiagnostics()}>
                导出诊断
              </Button>
              <Button variant="primary" icon={running ? Square : RefreshCw} controlSize="compact" onClick={runDiagnostics} data-testid="health-run">
                {running ? "取消检查" : result || state === "cancelled" ? tHome.health.run : "运行诊断"}
              </Button>
            </>
          }
        />
        <div className="shell-system-scroll hu-scroll" tabIndex={0} role="region" aria-label="健康中心内容">
          <CrossfadeSwitch
            activeKey={section}
            paneClassName="hu-stack"
            panes={[
              {
                key: section,
                node:
                  section === "notifications" ? (
                    <section className="hu-panel-frame">
                      <div className="shell-card-head">
                        <h2>
                          通知 <Badge>{unread} 未读</Badge>
                        </h2>
                        <div className="row">
                          <Button disabled={!unread} onClick={() => markRead("all")}>
                            全部标为已读
                          </Button>
                          <Button variant="ghost" disabled={!noticeRows.some(({ id, read }) => read && !leaving.has(id))} onClick={() => removeNotices(noticeRows.filter(({ read }) => read).map(({ id }) => id))}>
                            清除已读
                          </Button>
                        </div>
                      </div>
                      <NotificationList
                        rows={noticeRows}
                        leaving={(id) => leaving.has(id)}
                        onExited={(id) => {
                          if (pendingRemoval.current.has(id)) setHidden((current) => new Set(current).add(id));
                        }}
                        onOpen={(notice) => {
                          if (!notice.read) markRead([notice.id]);
                          if (onOpenNotification) onOpenNotification(notice, engine.endpoint);
                          else ui.getState().openModule(notice.module || "home");
                        }}
                        actions={(notice) => <IconButton icon={Trash2} controlSize="compact" label="删除通知" disabled={leaving.has(notice.id)} onClick={() => removeNotices([notice.id])} />}
                      />
                    </section>
                  ) : section === "logs" ? (
                    <>
                      <div data-control-toolbar="">
                        <SearchBox inputRef={eventSearch} value={query} onChange={setQuery} placeholder="搜索事件内容或来源…" />
                      </div>
                      <section className="hu-panel-frame shell-system-section">
                        <DataTable
                          label="事件日志"
                          rows={events.isError ? [] : (events.data?.events ?? [])}
                          loading={events.isPending}
                          rowKey={(e) => String(e.id)}
                          rowTestId="event-row"
                          empty={
                            events.isError ? (
                              <div role="alert">
                                <EmptyState
                                  title="无法读取事件日志"
                                  action={
                                    <Button controlSize="compact" onClick={() => void events.refetch()}>
                                      重试读取
                                    </Button>
                                  }
                                />
                              </div>
                            ) : (
                              <EmptyState
                                title={query ? "没有匹配的事件" : "还没有事件记录"}
                                action={
                                  query ? (
                                    <Button
                                      variant="ghost"
                                      controlSize="compact"
                                      onClick={() => {
                                        setQuery("");
                                        eventSearch.current?.focus();
                                      }}
                                    >
                                      清除筛选
                                    </Button>
                                  ) : null
                                }
                              />
                            )
                          }
                          rowActionsWidth={104}
                          rowActions={(event) => (
                            <Button
                              variant="ghost"
                              controlSize="compact"
                              onClick={() => {
                                setEventDetail(event);
                                setEventOpen(true);
                              }}
                            >
                              查看详情
                            </Button>
                          )}
                          columns={[
                            { id: "time", header: "时间", width: 170, className: "mono", cell: (e) => fmt(e.time) },
                            { id: "module", header: "来源", width: 140, cell: (e) => sourceLabel(e.module) },
                            { id: "message", header: "事件", width: 420, cell: (e) => e.message },
                            {
                              id: "tone",
                              header: "状态",
                              width: 90,
                              cell: (e) => <Badge tone={e.tone === "error" ? "danger" : e.tone}>{EVENT_STATE[e.tone]}</Badge>,
                            },
                          ]}
                        />
                      </section>
                      <Dialog open={eventOpen} title="事件详情" onClose={() => setEventOpen(false)} onClosed={() => setEventDetail(null)} actions={<Button onClick={() => setEventOpen(false)}>完成</Button>}>
                        {eventDetail ? (
                          <div className="hu-stack">
                            <p>{eventDetail.message}</p>
                            <p>
                              {sourceLabel(eventDetail.module)} · <time dateTime={eventDetail.time}>{fmt(eventDetail.time)}</time> · {EVENT_STATE[eventDetail.tone]}
                            </p>
                          </div>
                        ) : null}
                      </Dialog>
                    </>
                  ) : (
                    <>
                      <div className="hu-health-hero hu-card">
                        <div className={running ? "shell-health-orb hu-status-pulse" : "shell-health-orb"} data-running={running || undefined}>
                          <HeartPulse size={36} aria-hidden />
                        </div>
                        <div>
                          <h1 data-testid="health-overall">
                            {running ? "正在检查资料库…" : state === "cancelled" ? "已取消" : state === "failed" ? "诊断没有运行成功" : overall ? (overall === "ok" ? "资料库状态良好" : tHome.health.overall[overall]) : "尚未检查"}
                          </h1>
                          <p role="status">
                            {state === "done"
                              ? "检查已完成。"
                              : state === "cancelled"
                                ? "检查已取消，之前的结果不再有效。"
                                : state === "failed"
                                  ? "请重试运行诊断。"
                                  : running
                                    ? "正在读取诊断结果…"
                                    : "还没有运行过诊断，运行后这里显示每一项的状态。"}
                          </p>
                        </div>
                        <Badge tone={running ? "warning" : overall ? STATE[overall] : state === "failed" ? "danger" : "neutral"}>
                          {running ? "检查中" : overall ? STATE_TEXT[overall] : state === "failed" ? "检查失败" : state === "cancelled" ? "已取消" : "未检查"}
                        </Badge>
                      </div>
                      <section className="hu-panel-frame shell-system-section">
                        {result === null
                          ? UNCHECKED.map((title) => (
                              <div className="hu-health-check" key={title} data-testid="health-check" data-status="unchecked">
                                <span className="shell-health-check-icon">
                                  <HeartPulse size={20} aria-hidden />
                                </span>
                                <div className="hu-flex-fill">
                                  <h3>{title}</h3>
                                  <p>尚未检查</p>
                                </div>
                                <Badge>未检查</Badge>
                              </div>
                            ))
                          : null}
                        {(result?.checks ?? []).map((c) => (
                          <div className="hu-health-check" key={c.id} data-testid="health-check" data-status={c.status}>
                            <span className={`shell-health-check-icon ${c.status === "ok" ? "success" : STATE[c.status]}`}>{c.status === "ok" ? <CheckCircle2 size={20} aria-hidden /> : <AlertTriangle size={20} aria-hidden />}</span>
                            <div className="hu-flex-fill">
                              <h3>{c.id === "herdr" ? "HomeCLI" : c.title}</h3>
                              <p>{c.detail.replaceAll("Herdr Core", "HomeCLI")}</p>
                            </div>
                            <Badge tone={STATE[c.status]}>{STATE_TEXT[c.status]}</Badge>
                            {(c.action ?? DEFAULT_ACTION[c.id]) ? (
                              <Button
                                variant="ghost"
                                controlSize="compact"
                                loading={Boolean(actionBusy && actionBusy === c.action?.capability)}
                                disabled={Boolean(actionBusy)}
                                onClick={() => void runAction((c.action ?? DEFAULT_ACTION[c.id])!)}
                              >
                                {confirmAction && confirmAction === c.action?.capability
                                  ? "确认重启（会中断运行中的终端）"
                                  : failedAction && failedAction === c.action?.capability
                                    ? "重试恢复"
                                    : (c.action ?? DEFAULT_ACTION[c.id])?.label.replaceAll("Herdr Core", "HomeCLI").replace("重启 Core", "重启 HomeCLI")}
                                <ChevronRight size={14} aria-hidden />
                              </Button>
                            ) : null}
                          </div>
                        ))}
                      </section>
                      <div className="hu-callout shell-system-note">
                        <ShieldCheck size={17} aria-hidden />
                        <p>诊断导出包含版本、模块状态与事件记录，不包含凭据值或笔记正文。</p>
                      </div>
                    </>
                  ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
