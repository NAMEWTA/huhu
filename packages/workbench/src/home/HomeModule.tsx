import { ContentButton } from "@huhu/ui/controls";
import { hasPluginContributions, homeWidgetType, type PluginStatus, kernelHomeWidgets, type DashboardBoard, type HomeWidgetDefinition, type Settings } from "@huhu/contracts";
import { Button, IconButton, MOTION_TOKENS, PageHead, Select, useCrossfadePaneActive, useMotionPolicy } from "@huhu/ui";
import { Activity, CheckCircle2, ChevronRight, FileText, Inbox, LayoutGrid, ListTodo, Plus, RefreshCw, SquareTerminal, X } from "lucide-react";
import { createContext, memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { useStore } from "zustand";
import { HomeQuickActions } from "./HomeQuickActions.js";
import type { StoreApi } from "zustand/vanilla";
import type { ContributionRegistry, HomeWidgetContribution } from "../contributions.js";
import { useCapability, useDiscoveredCapabilities, useEngine } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import { workbenchSourceName } from "../notifications/NotificationList.js";
import { BrandMark } from "../shell/BrandMark.js";
import type { UiState } from "../state/ui-store.js";
import { FocusCard } from "./FocusCard.js";
import { HabitsCard } from "./HabitsCard.js";
import { Dashboard } from "./Dashboard.js";
import { WidgetReadStatus } from "./WidgetReadStatus.js";
import { useDashboard } from "./useDashboard.js";

export { WidgetReadStatus } from "./WidgetReadStatus.js";

type Instance = DashboardBoard["instances"][number];
// Each task card has its own filter. Only the unfiltered count feeds the overview.
export const HomeTaskCardContext = createContext<{
  title: Instance["title"];
  reportCount: (count: number) => () => void;
} | null>(null);

type Navigate = (id: string) => void;
type HomeProps = { ui: StoreApi<UiState>; registry: ContributionRegistry };

export function HomeModule(props: HomeProps) {
  const { vaultId } = useEngine();
  return <HomeVisit key={vaultId} {...props} />;
}

function HomeVisit(props: HomeProps) {
  const active = useCrossfadePaneActive();
  const restoreQuick = useRef(false);
  const [visit, setVisit] = useState({ active, generation: 0, editingSession: false });
  const markEditingSession = useCallback(() => setVisit((current) => (current.editingSession ? current : { ...current, editingSession: true })), []);
  if (active !== visit.active) {
    // Keep the approved outgoing view for the fade. Visits that used the editor reopen with fresh controls.
    setVisit(active && visit.editingSession ? { active, generation: visit.generation + 1, editingSession: false } : { ...visit, active });
  }
  return <HomeDashboard key={visit.generation} {...props} restoreQuick={restoreQuick} onEditingSession={markEditingSession} />;
}

const HomeDashboard = memo(function HomeDashboard({ ui, registry, onEditingSession, restoreQuick }: HomeProps & { restoreQuick: RefObject<boolean>; onEditingSession(): void }) {
  const { homeWidgets: contributed, modules, pluginsPending } = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const dashboard = useDashboard(ui, onEditingSession);
  const focusMode = useStore(ui, (state) => state.focusMode);
  const editing = Boolean(dashboard.draft);
  const customize = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);
  useLayoutEffect(() => {
    if (wasEditing.current && !editing && !document.querySelector("dialog[open]")) customize.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [editing]);
  const [taskCounts, setTaskCounts] = useState(new Map<symbol, number>());
  const reportCount = useCallback((count: number) => {
    const card = Symbol();
    setTaskCounts((current) => new Map(current).set(card, count));
    return () =>
      setTaskCounts((current) => {
        const next = new Map(current);
        next.delete(card);
        return next;
      });
  }, []);
  const available = useDiscoveredCapabilities();
  const { vaultId } = useEngine();
  const welcomeKey = `huhu.home.welcome:${vaultId}`;
  const [welcome, setWelcome] = useState(() => {
    try {
      return localStorage.getItem(welcomeKey) !== "dismissed";
    } catch {
      return true;
    }
  });
  const vault = useCapability<{ name: string }>("vault.info");
  const hasWorkspace = modules.some(({ id }) => id === "homecli");
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const previousPlugins = useRef(plugins.data);
  const { refetch: refreshCapabilities } = available;
  useEffect(() => {
    const previous = previousPlugins.current;
    previousPlugins.current = plugins.data;
    if (plugins.data && previous && plugins.data.some((plugin) => hasPluginContributions(plugin) && !previous.some((prior) => prior.id === plugin.id && hasPluginContributions(prior)))) {
      // A discovery request can finish before the plugin list observes activation.
      void refreshCapabilities();
    }
  }, [plugins.data, refreshCapabilities]);
  const capabilities = new Set(available.data?.map(({ name }) => name));
  const statuses = new Map(plugins.data?.map((plugin) => [plugin.id, plugin]));
  const pluginTitles = new Map(plugins.data?.map(({ id, title }) => [id, title]));
  const widgets = new Map<string, HomeWidgetContribution>(contributed.map((widget) => [homeWidgetType(widget.plugin, widget.id), widget]));
  const allDefinitions = [...Object.values(kernelHomeWidgets), ...registry.getHomeWidgetCatalog(capabilities).map(({ definition }) => definition)];
  const definitions = new Map<string, HomeWidgetDefinition>(allDefinitions.map((widget) => [homeWidgetType(widget.owner, widget.id), widget]));
  const allowed = (type: string) => {
    const definition = definitions.get(type);
    if (!definition) return false;
    if (definition.owner !== "kernel" && (!widgets.has(type) || statuses.get(definition.owner)?.runtimeState !== "active")) return false;
    return definition.capabilities.every(({ name, required }) => !required || (available.isSuccess && capabilities.has(name)));
  };
  const unavailableReason = (type: string) => {
    const owner = type.split(":")[1];
    if (owner && owner !== "kernel" && pluginsPending) return plugins.isError && !plugins.data ? "暂时无法读取插件状态" : "正在读取卡片目录…";
    const plugin = owner ? statuses.get(owner) : undefined;
    if (plugin?.reasonCode === "awaiting-activation") return "卡片所需的插件等待按需启动";
    if (plugin?.runtimeState === "failed") return "卡片所需的插件启动失败";
    if (plugin && !hasPluginContributions(plugin)) return plugin.desiredEnabled ? "卡片所需的插件暂不可用" : "卡片所需的插件已停用";
    if (!definitions.has(type)) return "缺少此卡片的定义";
    if (available.isPending) return "正在检查卡片权限…";
    if (available.isError) return "暂时无法读取可用能力";
    return "当前连接没有卡片所需的读取权限";
  };
  const navigate: Navigate = (id) => {
    void ui.getState().openModule(id);
  };

  function renderWidget(instance: Instance) {
    if (!allowed(instance.widgetType)) return null;
    switch (instance.widgetType) {
      case "widget:kernel:metrics":
        return <MetricsCard tasksOpen={taskCounts.values().next().value} title={instance.title} onNavigate={navigate} />;
      case "widget:kernel:focus":
        return <FocusCard onNavigate={navigate} />;
      case "widget:kernel:habits":
        return (
          <section className="hu-panel-frame">
            <HabitsCard />
          </section>
        );
      case "widget:kernel:activity":
        return <ActivityCard title={instance.title} />;
    }
    const widget = widgets.get(instance.widgetType);
    if (!widget) return null;
    const Widget = widget.component;
    return (
      <section className="hu-panel-frame shell-home-widget" data-testid={`card-${widget.plugin}-${widget.id}`}>
        {instance.widgetType === "widget:tasks:tasks" ? (
          <HomeTaskCardContext.Provider value={{ title: instance.title, reportCount }}>
            <Widget onNavigate={navigate} config={instance.config} />
          </HomeTaskCardContext.Provider>
        ) : (
          <>
            <div className="shell-card-head">
              <h2>{instance.title || widget.title}</h2>
            </div>
            <Widget onNavigate={navigate} config={instance.config} />
          </>
        )}
      </section>
    );
  }

  return (
    <div className="hu-module-layout shell-home-layout" data-testid="home-module">
      <div className="hu-view-content hu-home-content">
        <PageHead
          title={editing ? tHome.customize.title : tHome.headline.overview}
          actions={
            !editing && (
              <>
                <Button ref={customize} icon={LayoutGrid} disabled={!dashboard.snapshot.data?.writable || !available.isSuccess || pluginsPending} data-testid="home-customize" onClick={dashboard.start}>
                  {tHome.customize.open}
                </Button>
                <Button variant="primary" icon={Plus} disabled={!modules.some(({ id }) => id === "notes")} onClick={() => navigate("notes")}>
                  {tHome.newItem}
                </Button>
              </>
            )
          }
        />
        <div className="shell-home-scroll hu-scroll">
          {welcome && !editing ? (
            <section className="shell-home-welcome hu-card" aria-labelledby="home-welcome-title">
              <BrandMark className="shell-brand-mark shell-home-welcome-mark" />
              <div className="hu-flex-fill" data-control-toolbar="">
                <h2 id="home-welcome-title">欢迎使用 huhu</h2>
                <p>
                  继续整理{vault.data?.name ? `「${vault.data.name}」` : "当前资料库"}
                  {hasWorkspace ? "，或打开一个工作空间。" : "。"}
                </p>
                {hasWorkspace ? (
                  <div className="shell-home-welcome-action">
                    <Button icon={SquareTerminal} controlSize="compact" onClick={() => navigate("homecli")}>
                      打开 HomeCLI
                    </Button>
                  </div>
                ) : null}
              </div>
              <IconButton
                icon={X}
                label="关闭欢迎卡片"
                onClick={() => {
                  setWelcome(false);
                  try {
                    localStorage.setItem(welcomeKey, "dismissed");
                  } catch {
                    /* 当前浏览器可能不允许持久化偏好。 */
                  }
                }}
              />
            </section>
          ) : null}
          <Dashboard
            state={dashboard}
            onEditingSession={onEditingSession}
            definitions={definitions}
            definitionsReady={available.isSuccess && !pluginsPending}
            allowed={allowed}
            unavailableReason={unavailableReason}
            sourceName={(owner) => (owner === "kernel" ? "工作台" : (pluginTitles.get(owner) ?? owner))}
            renderWidget={renderWidget}
            configureWidget={(instance, onChange, disabled) => {
              if (!allowed(instance.widgetType)) return null;
              const Configure = widgets.get(instance.widgetType)?.configure;
              return Configure ? <Configure config={instance.config} onChange={onChange} disabled={disabled} /> : null;
            }}
          />
        </div>
        <HomeQuickActions ui={ui} restore={restoreQuick} hidden={editing || focusMode} />
      </div>
    </div>
  );
});

interface Summary {
  tasksOpen: number;
  inboxPending: number;
  notes: number;
  plansEnabled: number;
  enabled: { tasks: boolean; inbox: boolean; notes: boolean; automations: boolean };
}

function MetricValue({ value, unit }: { value: number; unit: string }) {
  const node = useRef<HTMLElement>(null);
  const previous = useRef(value);
  const { reduced } = useMotionPolicy();
  useLayoutEffect(() => {
    const changed = previous.current !== value;
    previous.current = value;
    if (!changed || reduced || !node.current?.animate) return;
    const animation = node.current.animate(
      [
        { transform: "translateY(6px)", opacity: 0.5 },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: MOTION_TOKENS.enter,
        easing: MOTION_TOKENS.easeOut,
      },
    );
    return () => animation.cancel();
  }, [value, reduced]);
  return (
    <strong ref={node}>
      {value}
      <small>{unit}</small>
    </strong>
  );
}

function MetricsCard({ title, onNavigate, tasksOpen }: { tasksOpen: number | undefined; title: Instance["title"]; onNavigate: Navigate }) {
  const summary = useCapability<Summary>("home.summary");
  const data = summary.data;
  if (!data || summary.isError) return <WidgetReadStatus title={title || kernelHomeWidgets.metrics.title} failed={summary.isError} retry={() => void summary.refetch()} />;
  if (!Object.values(data.enabled).some(Boolean)) return <div className="hu-card hu-mini-empty">暂无可用的概览指标。</div>;
  const metric = (testId: string, icon: ReactNode, [label, unit]: readonly [string, string], value: number, target: string) => (
    <div className="hu-dashboard-cell">
      <ContentButton variant="property" data-testid={testId} onClick={() => onNavigate(target)}>
        {icon}
        <span className="hu-dashboard-metric-value">
          <span>{label}</span>
          <MetricValue value={value} unit={unit} />
        </span>
        <ChevronRight size={14} aria-hidden />
      </ContentButton>
    </div>
  );
  return (
    <div className="hu-dashboard-metrics" aria-label={title || kernelHomeWidgets.metrics.title}>
      {data.enabled.tasks ? metric("card-open", <ListTodo size={19} aria-hidden />, tHome.metrics.tasks, tasksOpen ?? data.tasksOpen, "tasks") : null}
      {data.enabled.notes ? metric("card-notes", <FileText size={19} aria-hidden />, tHome.metrics.notes, data.notes, "notes") : null}
      {data.enabled.inbox ? metric("card-inbox", <Inbox size={19} aria-hidden />, tHome.metrics.inbox, data.inboxPending, "inbox") : null}
      {data.enabled.automations ? metric("card-plans", <RefreshCw size={19} aria-hidden />, tHome.metrics.plans, data.plansEnabled, "automations") : null}
    </div>
  );
}

interface EventRow {
  id: string;
  time: string;
  module: string;
  message: string;
  tone: "success" | "error" | "neutral";
}

function ActivityCard({ title }: { title: Instance["title"] }) {
  const [module, setModule] = useState("");
  const settings = useCapability<Pick<Settings, "dateTime">>("settings.get");
  const events = useCapability<{ events: EventRow[]; modules: string[] }>("health.events", { limit: 100, ...(module ? { module } : {}) });
  const data = events.data;
  return (
    <section className="hu-panel-frame" data-testid="card-activity">
      <div className="shell-card-head">
        <h2>
          <Activity size={17} aria-hidden /> {title || tHome.activityCard.title}
        </h2>
        <Select aria-label={tHome.activityCard.module} value={module} onChange={(event) => setModule(event.target.value)}>
          <option value="">{tHome.activityCard.allModules}</option>
          {(data?.modules ?? (module ? [module] : [])).map((name) => (
            <option key={name} value={name}>
              {workbenchSourceName(name)}
            </option>
          ))}
        </Select>
      </div>
      {events.isError || !data ? (
        <WidgetReadStatus failed={events.isError} retry={() => void events.refetch()} />
      ) : (
        <div className="shell-activity-feed compact">
          {data.events.map((event) => (
            <div className="shell-activity-row" key={event.id}>
              <div className="shell-activity-marker">
                <span />
              </div>
              <div className="hu-flex-fill">
                <strong>{event.message}</strong>
                <div>
                  {workbenchSourceName(event.module)} <span>·</span> {new Date(event.time).toLocaleString("zh-CN", { timeZone: settings.data?.dateTime.zone })}
                </div>
              </div>
              {event.tone === "success" ? <CheckCircle2 size={14} className="shell-success-text" aria-hidden /> : null}
            </div>
          ))}
          {data.events.length === 0 ? <div className="hu-mini-empty">{tHome.activityCard.empty}</div> : null}
        </div>
      )}
    </section>
  );
}
