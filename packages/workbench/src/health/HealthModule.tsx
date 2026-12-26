import { OuterScrollRegion } from "../shell/OuterScrollRegion.js";
import { Button } from "@huhu/ui/controls";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  Badge,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  IconButton,
  PageHead,
  SearchBox,
  Select,
  showWorkbenchFeedback,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { useQuery } from "@tanstack/react-query";
import { Download, RefreshCw, Square, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import { useSettingsPages, type ModuleProps } from "../contributions.js";
import { queryKey } from "../engine-client/query.js";
import { useCapability, useEngine, useEngineEvents, useHasCapability, useQueryClient } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import type { OpenNotification } from "../notifications/NotificationBell.js";
import { NotificationList } from "../notifications/NotificationList.js";
import { workbenchSourceName, type WorkbenchNotice } from "../notifications/notice-source.js";
import { host } from "../settings/host.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";
import { registerExitParticipant } from "../state/exit-participants.js";
import { registerFlusher } from "../state/flushers.js";
import { openSettings, type UiState } from "../state/ui-store.js";
import { DiagnosticTree, type CheckAction, type Diagnosis, type Run } from "./DiagnosticTree.js";

interface EventRow {
  id: string;
  time: string;
  module: string;
  message: string;
  tone: "success" | "error" | "neutral";
}
const TITLE = { all: "健康中心", logs: "事件日志", notifications: "通知中心" } as Record<string, string>;
const EVENT_SETTINGS: Record<string, string> = {
  笔记: "editor",
  同步: "versioning",
  远程: "ssh",
  自动化: "automations",
  设置: "vault",
};
const EVENT_STATE = { error: "故障", success: "成功", neutral: "记录" } as const;

type Capacity = { limit: number | null; occupied: number | null };
type DispatchResources = {
  device: { active: Capacity; retained: Capacity };
  vault: {
    active: number;
    retained: number | null;
    pending: number;
    unknown: number;
    waitingNative: number;
    oldestPendingAt: string | null;
    oldestUnknownAt: string | null;
    oldestNativeWaitAt: string | null;
  };
};

export function DispatchCapacity() {
  const enabled = useHasCapability("tasks.dispatch.resources");
  const [disabled, setDisabled] = useState(false);
  useEngineEvents((event) => {
    if (event.type !== "plugin.stateChanged") return;
    const change = event.payload as { id: string; state: string };
    if (change.id === "tasks") setDisabled(change.state !== "active");
  });
  return enabled && !disabled ? <CapacityReadout /> : null;
}

function CapacityReadout() {
  const { lastKnownZone } = useWorkbenchTimeZone();
  const engine = useEngine();
  // Plugin shutdown invalidates tasks.* before discovery updates. This manual snapshot
  // must not start one last resource request when that invalidation arrives.
  const { data, dataUpdatedAt, isFetching, error, refetch } = useQuery({
    queryKey: queryKey(engine.vaultId, "dispatch-capacity", { connection: engine.connectionGeneration }),
    queryFn: ({ signal }) => engine.call<DispatchResources>("tasks.dispatch.resources", {}, { signal }),
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const instant = (at: string | null) =>
    at ? <time dateTime={at}>{formatVaultInstant(at, lastKnownZone, { seconds: true })}</time> : "无记录";
  const capacity = ({ limit, occupied }: Capacity) =>
    limit === null ? "未配置上限" : (occupied ?? "不可用") + " / " + limit;
  const refreshed = dataUpdatedAt ? new Date(dataUpdatedAt).toISOString() : null;
  const groups =
    data &&
    ([
      [
        ["本机活动名额", capacity(data.device.active)],
        ["本机保留名额", capacity(data.device.retained)],
        ["当前库活动运行", data.vault.active],
        ["当前库保留进程", data.vault.retained ?? "不可用"],
      ],
      [
        ["排队积压", data.vault.pending],
        ["最早排队", instant(data.vault.oldestPendingAt)],
        ["待核实积压", data.vault.unknown],
        ["最早待核实", instant(data.vault.oldestUnknownAt)],
        ["等待原生回答", data.vault.waitingNative],
        ["最早等待原生回答", instant(data.vault.oldestNativeWaitAt)],
      ],
    ] as const);
  return (
    <section className="shell-dispatch-capacity" aria-label="本机派遣资源">
      <header>
        <h2>本机派遣资源</h2>
        <Button
          controlSize="compact"
          icon={RefreshCw}
          aria-disabled={isFetching}
          onClick={() => {
            if (!isFetching) void refetch();
          }}
        >
          刷新资源
        </Button>
      </header>
      <p role="status">
        {refreshed ? <>上次刷新 {instant(refreshed)}</> : null}
        {isFetching ? " 正在读取…" : null}
      </p>
      {error ? (
        <p role="alert">{data ? "刷新失败，仍显示上次成功读取的数据。" : "派遣资源暂不可用，请重试。"}</p>
      ) : null}
      {groups?.map((rows, index) => (
        <dl key={index} aria-label={index ? "当前库等待情况" : "本机与当前库占用"}>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ))}
      {data ? <p>等待回答时释放活动名额，保留原会话以接收回答。待核实时继续保留相关占用。</p> : null}
    </section>
  );
}

/** 健康中心（原型 Health）：系统状态（诊断）/ 事件日志 / 通知中心。 */
export function HealthModule({
  section,
  ui,
  onNavigate,
  onOpenNotification,
}: ModuleProps & { ui: StoreApi<UiState>; onOpenNotification?: OpenNotification }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [diagnosis, setDiagnosis] = useState<Diagnosis>({ state: "idle" });
  const request = useRef<AbortController | null>(null);
  const settingsPages = useSettingsPages();
  const [source, setSource] = useState("");
  const [noticeQuery, setNoticeQuery] = useState("");
  const [readFilter, setReadFilter] = useState("");
  const noticeSearch = useRef<HTMLInputElement>(null);
  const overview = section !== "logs" && section !== "notifications";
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
  useLayoutEffect(() => () => request.current?.abort(), []);
  useLayoutEffect(() => {
    setConfirmAction(null);
    setFailedAction(null);
    setEventOpen(false);
    setEventDetail(null);
  }, [section]);
  const running = diagnosis.state === "running";
  const events = useCapability<{ events: EventRow[]; modules: string[] }>(
    "health.events",
    { limit: 500, ...(query.trim() && { query: query.trim() }), ...(source && { module: source }) },
    { enabled: section === "logs" },
  );
  const notices = useCapability<WorkbenchNotice[]>("notifications.list", {}, { enabled: section === "notifications" });
  const feedback = useWorkbenchFeedback(engine.vaultId);
  const refresh = (cap: string) =>
    qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === cap });
  const call = (cap: string, input: unknown) => engine.call(cap, input, { write: true });
  const { lastKnownZone } = useWorkbenchTimeZone();
  const fmt = (iso: string) => formatVaultInstant(iso, lastKnownZone, { seconds: true });
  const noticeRows = (notices.data ?? []).filter(({ id }) => !hidden.has(id));
  const failureText = (cause: unknown) =>
    (cause instanceof Error ? cause.message : String(cause)).replaceAll("Herdr Core", "HomeCLI");
  const destination =
    eventDetail && settingsPages.find((page) => page.id === (EVENT_SETTINGS[eventDetail.module] ?? eventDetail.module));
  const pluginEvent = eventDetail?.module === "插件";
  const needle = noticeQuery.trim().toLowerCase();
  const visibleNotices = noticeRows.filter(
    (notice) =>
      (!readFilter || notice.read === (readFilter === "read")) &&
      (!needle ||
        [notice.title, notice.body, workbenchSourceName(notice.module)].some((text) =>
          text?.toLowerCase().includes(needle),
        )),
  );

  const filtered = Boolean(needle || readFilter);
  const available = visibleNotices.filter(({ id }) => !leaving.has(id));
  const unread = available.filter((n) => !n.read).map(({ id }) => id);
  const read = available.filter((n) => n.read).map(({ id }) => id);

  // 取消请求并丢弃迟到的结果（包括不响应 AbortSignal 的宿主）。
  async function startDiagnostics() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setConfirmAction(null);
    setFailedAction(null);
    setError(null);
    setDiagnosis({ state: "running" });
    try {
      const result = await engine.call<Run>("health.run", {}, { signal: controller.signal });
      if (!controller.signal.aborted) setDiagnosis({ state: "done", result });
    } catch (cause) {
      if (controller.signal.aborted) return;
      const message =
        cause instanceof TypeError && /fetch|network|load failed/i.test(cause.message)
          ? "连接中断，无法取得检查结果。"
          : failureText(cause);
      setDiagnosis({ state: "failed", message });
    }
  }

  function runDiagnostics() {
    if (activeRecovery.current || savingExport.current) return;
    if (!running) return void startDiagnostics();
    request.current?.abort();
    setDiagnosis({ state: "cancelled" });
  }

  function locate(target: string, page?: string) {
    if (onNavigate) onNavigate(target, page);
    else if (target === "settings") openSettings(ui, page);
    else ui.getState().openModule(target);
  }

  async function runAction(a: CheckAction) {
    if (!a.capability) return locate(a.target, a.section);
    const capability = a.capability;
    if (activeRecovery.current || savingExport.current) return;
    if (confirmAction !== capability && failedAction !== capability) return setConfirmAction(capability);
    activeRecovery.current = true;
    setActionBusy(capability);
    setConfirmAction(null);
    setFailedAction(null);
    setError(null);
    try {
      await call(capability, {});
      if (!request.current?.signal.aborted) void startDiagnostics();
    } catch (cause) {
      setFailedAction(capability);
      setError(`${a.label === "重启 Core" ? "重启 HomeCLI" : a.label}失败。${failureText(cause)}`);
    } finally {
      activeRecovery.current = false;
      setActionBusy(null);
    }
  }

  async function exportDiagnostics() {
    if (savingExport.current || diagnosis.state !== "done" || activeRecovery.current) return;
    savingExport.current = true;
    setExporting(true);
    setError(null);
    try {
      const data = await engine.call("health.exportDiagnostics", {});
      const body = JSON.stringify(data, null, 2);
      const h = host();
      if (h?.saveTextFile) {
        if (!(await h.saveTextFile("HUHU-Diagnostics.json", body))) return;
      } else if (engine.endpoint.host.kind === "browser") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([body], { type: "application/json" }));
        a.download = "HUHU-Diagnostics.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 0);
        feedback("已请求浏览器下载诊断文件", "info");
        return;
      } else {
        setError("当前宿主不支持保存诊断文件。");
        return;
      }
      feedback("已导出诊断");
    } catch (cause) {
      setError(`无法导出诊断。${failureText(cause)}`);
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
    <div className="hu-module-layout shell-health-workspace" data-testid="health-module">
      <div className="hu-view-content shell-outer-scroll-frame" data-overview={overview || undefined}>
        <PageHead
          title={TITLE[section] ?? TITLE["all"]!}
          actions={
            overview && (
              <>
                <Button
                  icon={Download}
                  controlSize="compact"
                  data-testid="health-export"
                  disabled={diagnosis.state !== "done" || !!actionBusy}
                  loading={exporting}
                  onClick={() => void exportDiagnostics()}
                >
                  导出诊断
                </Button>
                <Button
                  variant="primary"
                  icon={running ? Square : RefreshCw}
                  controlSize="compact"
                  disabled={!!actionBusy || exporting}
                  onClick={runDiagnostics}
                  data-testid="health-run"
                >
                  {running ? "取消检查" : diagnosis.state === "idle" ? "运行诊断" : tHome.health.run}
                </Button>
              </>
            )
          }
        />
        <OuterScrollRegion label={`${TITLE[section] ?? "健康中心"}内容`}>
          <CrossfadeSwitch
            activeKey={section}
            paneClassName="hu-stack"
            panes={[
              {
                key: section,
                node:
                  section === "notifications" ? (
                    <section className="hu-card hu-stack shell-system-card shell-diagnostic-inbox">
                      <div className="shell-card-head">
                        <h2>通知 {notices.data && !notices.isError && <Badge>{unread.length} 未读</Badge>}</h2>
                        <div className="row">
                          <Button
                            disabled={!unread.length || notices.isError}
                            onClick={() => markRead(filtered ? unread : "all")}
                          >
                            {filtered ? "筛选结果标为已读" : "全部标为已读"}
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={notices.isError || !read.length}
                            onClick={() => removeNotices(read)}
                          >
                            {filtered ? "清除筛选内已读" : "清除已读"}
                          </Button>
                        </div>
                      </div>
                      <div className="shell-diagnostic-filter">
                        <SearchBox
                          inputRef={noticeSearch}
                          value={noticeQuery}
                          onChange={setNoticeQuery}
                          placeholder="搜索通知内容或来源…"
                        />
                        <Select
                          aria-label="通知状态"
                          value={readFilter}
                          onChange={(e) => setReadFilter(e.target.value)}
                        >
                          <option value="">全部通知</option>
                          <option value="unread">未读</option>
                          <option value="read">已读</option>
                        </Select>
                      </div>
                      <NotificationList
                        rows={visibleNotices}
                        pending={notices.isPending}
                        retry={notices.isError ? () => void notices.refetch() : undefined}
                        resetFilter={
                          filtered
                            ? () => {
                                setReadFilter("");
                                setNoticeQuery("");
                                noticeSearch.current?.focus();
                              }
                            : undefined
                        }
                        leaving={(id) => leaving.has(id)}
                        onExited={(id) => {
                          if (pendingRemoval.current.has(id)) setHidden((current) => new Set(current).add(id));
                        }}
                        onOpen={(notice) => {
                          if (!notice.read) markRead([notice.id]);
                          if (onOpenNotification) onOpenNotification(notice, engine.endpoint);
                          else ui.getState().openModule(notice.module || "home");
                        }}
                        actions={(notice) => (
                          <IconButton
                            icon={Trash2}
                            controlSize="compact"
                            label="删除通知"
                            disabled={leaving.has(notice.id)}
                            onClick={() => removeNotices([notice.id])}
                          />
                        )}
                      />
                    </section>
                  ) : section === "logs" ? (
                    <>
                      <div className="shell-diagnostic-filter">
                        <SearchBox
                          inputRef={eventSearch}
                          value={query}
                          onChange={setQuery}
                          placeholder="搜索事件内容或来源…"
                        />
                        <Select aria-label="事件来源" value={source} onChange={(e) => setSource(e.target.value)}>
                          <option value="">全部来源</option>
                          {[...new Set([...(events.data?.modules ?? []), source])].filter(Boolean).map((name) => (
                            <option key={name} value={name}>
                              {workbenchSourceName(name)}
                            </option>
                          ))}
                        </Select>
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
                                title={query.trim() || source ? "没有匹配的事件" : "还没有事件记录"}
                                action={
                                  query.trim() || source ? (
                                    <Button
                                      variant="ghost"
                                      controlSize="compact"
                                      onClick={() => {
                                        setSource("");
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
                            {
                              id: "time",
                              header: "时间",
                              width: 170,
                              format: "mono",
                              cell: (e) => <time dateTime={e.time}>{fmt(e.time)}</time>,
                            },
                            { id: "module", header: "来源", width: 140, cell: (e) => workbenchSourceName(e.module) },
                            { id: "message", header: "事件", width: 420, cell: (e) => e.message },
                            {
                              id: "tone",
                              header: "状态",
                              width: 90,
                              cell: (e) => (
                                <Badge tone={e.tone === "error" ? "danger" : e.tone}>{EVENT_STATE[e.tone]}</Badge>
                              ),
                            },
                          ]}
                        />
                      </section>
                      <Dialog
                        open={eventOpen}
                        title="事件详情"
                        onClose={() => setEventOpen(false)}
                        onClosed={() => setEventDetail(null)}
                        actions={<Button onClick={() => setEventOpen(false)}>完成</Button>}
                      >
                        {eventDetail ? (
                          <div className="hu-stack shell-diagnostic-event">
                            <p>{eventDetail.message}</p>
                            <p>
                              {workbenchSourceName(eventDetail.module)} ·{" "}
                              <time dateTime={eventDetail.time}>{fmt(eventDetail.time)}</time> ·{" "}
                              {EVENT_STATE[eventDetail.tone]}
                            </p>
                            {(destination || pluginEvent) && (
                              <Button
                                onClick={() => {
                                  setEventOpen(false);
                                  if (destination) locate("settings", destination.id);
                                  else locate("plugins");
                                }}
                              >
                                {destination ? `前往设置 · ${destination.title}` : "前往插件中心"}
                              </Button>
                            )}
                          </div>
                        ) : null}
                      </Dialog>
                    </>
                  ) : (
                    <>
                      <DispatchCapacity key={engine.vaultId} />
                      <DiagnosticTree
                        diagnosis={diagnosis}
                        confirming={confirmAction}
                        failed={failedAction}
                        busy={actionBusy ?? (exporting ? "export" : null)}
                        onAction={(action) => void runAction(action)}
                        onCancel={() => setConfirmAction(null)}
                      />
                      {error && (
                        <div role="alert" className="hu-callout danger">
                          {error}
                        </div>
                      )}
                    </>
                  ),
              },
            ]}
          />
        </OuterScrollRegion>
      </div>
    </div>
  );
}
