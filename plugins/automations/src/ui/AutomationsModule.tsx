import { ContentButton } from "@huhu/ui/controls";
import { PlanOccurrenceLinkSchema } from "@huhu/contracts";
import { BrowserNavigation, useWebSelection } from "@huhu/workbench/web-location";
import { Button, CrossfadeSwitch, Dialog, Segmented, SlideDrawer, useRetainedValue } from "@huhu/ui";
import { ArrowUpRight, CalendarClock, CirclePlay, History, List } from "lucide-react";
import {
  localExitRequest,
  type ExitParticipant,
  AUTOMATION_OCCURRENCE_NAVIGATION,
  readAutomationPlanLink,
  readAutomationOccurrenceLink,
  useEngine,
  writeAutomationOccurrenceLink,
  writeAutomationPlanLink,
  type ModuleProps,
} from "@huhu/workbench";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PlanDirectory } from "./PlanDirectory.js";
import { OccurrenceHistory } from "./OccurrenceHistory.js";
import { RunsPanel } from "./RunsPanel.js";
import { OccurrenceDetail } from "./OccurrenceDetail.js";
import { t } from "./i18n.js";

const views = { plans: "计划", activations: "触发记录", runs: "运行结果" } as const;
type View = keyof typeof views;
const viewIcons = { plans: CalendarClock, activations: History, runs: CirclePlay };

export function AutomationsModule({ active = true, onNavigate, registerLeaveGuard }: ModuleProps) {
  const engine = useEngine();
  return (
    <AutomationCenter
      key={engine.vaultId}
      hostActive={active}
      onNavigate={onNavigate}
      registerLeaveGuard={registerLeaveGuard}
    />
  );
}

function AutomationCenter({
  hostActive,
  onNavigate,
  registerLeaveGuard,
}: {
  hostActive: boolean;
  onNavigate: ModuleProps["onNavigate"];
  registerLeaveGuard: ModuleProps["registerLeaveGuard"];
}) {
  const { vaultId } = useEngine();
  const browser = useContext(BrowserNavigation);
  const [view, setView] = useState<View>("plans");
  const [historyPlan, setHistoryPlan] = useState<string | null>(null);
  const [occurrence, setOccurrence] = useState(() => readAutomationOccurrenceLink(vaultId));
  const shownOccurrence = useRetainedValue(occurrence);
  const [requestedPlan, setRequestedPlan] = useState<{ id: string | null } | null>(null);
  const [plan, setPlan] = useState(() => readAutomationPlanLink(vaultId));
  const target = occurrence
    ? ["occurrence", vaultId, occurrence.planId, occurrence.occurrenceId].join("/")
    : view === "plans"
      ? plan
        ? ["plans", vaultId, plan].join("/")
        : null
      : view === "activations" && historyPlan
        ? ["activations", vaultId, historyPlan].join("/")
        : view;
  useWebSelection("automations", target, (path) => {
    const [page, vault, planId, occurrenceId] = (path ?? "").split("/");
    const scoped = vault === vaultId && planId;
    const link = page === "occurrence" && scoped ? PlanOccurrenceLinkSchema.safeParse({ planId, occurrenceId }) : null;
    setOccurrence(link?.success ? link.data : !path ? readAutomationOccurrenceLink(vaultId) : null);
    setPlan(page === "plans" && scoped ? planId : !path ? readAutomationPlanLink(vaultId) : null);
    setHistoryPlan(page === "activations" && scoped ? planId : null);
    setView(page === "activations" || page === "runs" ? page : "plans");
  });
  const returnToHistory = useRef(false);
  const pendingPlan = useRef<string | null>(null);
  const openPlan = (id: string) => {
    setPlan(id);
    setRequestedPlan({ id });
    setView("plans");
  };
  const clearPlanRequest = useCallback(() => setRequestedPlan(null), []);
  const wasActive = useRef(hostActive);
  useLayoutEffect(() => {
    const entering = hostActive && !wasActive.current;
    wasActive.current = hostActive;
    if (browser || !hostActive) return;
    const incoming = readAutomationPlanLink(vaultId);
    if (entering && !readAutomationOccurrenceLink(vaultId)) {
      // 来源模块先写链接再激活页签。新目标优先于保留在旧页签里的选择。
      if (incoming && (incoming !== plan || view !== "plans" || occurrence)) {
        setOccurrence(null);
        setPlan(incoming);
        setView("plans");
        return;
      }
      if (occurrence) writeAutomationOccurrenceLink(vaultId, occurrence);
    }
    const shown = view === "plans" && !occurrence ? plan : null;
    if (incoming !== shown) writeAutomationPlanLink(vaultId, shown);
  }, [browser, hostActive, occurrence, plan, vaultId, view]);

  useEffect(() => {
    const sync = () => setOccurrence(readAutomationOccurrenceLink(vaultId));
    window.addEventListener(AUTOMATION_OCCURRENCE_NAVIGATION, sync);
    if (!browser) window.addEventListener("popstate", sync);

    return () => {
      window.removeEventListener(AUTOMATION_OCCURRENCE_NAVIGATION, sync);
      window.removeEventListener("popstate", sync);
    };
  }, [browser, vaultId]);
  const closeOccurrence = () => writeAutomationOccurrenceLink(vaultId, null);

  const participants = useRef(new Set<ExitParticipant>());
  const register = useCallback((guard: ExitParticipant) => {
    participants.current.add(guard);
    return () => {
      participants.current.delete(guard);
    };
  }, []);
  const checkParticipants = useCallback<ExitParticipant>(async (request) => {
    for (const check of participants.current) {
      if (request.signal.aborted || !(await check(request))) return false;
    }
    return !request.signal.aborted;
  }, []);
  useLayoutEffect(() => registerLeaveGuard?.(checkParticipants), [registerLeaveGuard, checkParticipants]);
  async function beforeLeave() {
    return checkParticipants(localExitRequest("navigation"));
  }
  const [drawer, setDrawer] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigation = (
    <nav className="automations-navigation" aria-label="自动化导航">
      {(Object.keys(views) as View[]).map((id) => {
        const Icon = viewIcons[id];
        return (
          <ContentButton
            key={id}
            variant="navigation"
            aria-current={view === id ? "page" : undefined}
            onClick={async () => {
              if (id !== view && !(await beforeLeave())) return;
              setView(id);
              setDrawer(false);
            }}
          >
            <Icon size={16} aria-hidden />
            {views[id]}
          </ContentButton>
        );
      })}
    </nav>
  );
  return (
    <div className="automations-center-host">
      <div className="hu-module-layout automations-workbench" data-testid="automations-module">
        <div className="automations-narrow-nav" data-control-toolbar>
          <Button ref={trigger} aria-haspopup="dialog" aria-expanded={drawer} onClick={() => setDrawer(true)}>
            自动化导航 · {views[view]}
          </Button>
        </div>
        <SlideDrawer
          open={drawer}
          onClose={() => setDrawer(false)}
          variant="navigation"
          side="left"
          title="自动化导航"
          returnFocusRef={trigger}
        >
          {navigation}
        </SlideDrawer>
        <aside className="hu-tw-navigation" aria-label={t.title}>
          <div className="hu-tw-nav-title">
            <strong>{t.title}</strong>
          </div>
          {navigation}
          {onNavigate ? (
            <div className="hu-tw-nav-bottom">
              <Button
                variant="ghost"
                icon={List}
                data-testid="automations-open-tasks"
                onClick={() => onNavigate("tasks")}
              >
                打开任务 <ArrowUpRight size={13} aria-hidden />
              </Button>
            </div>
          ) : null}
        </aside>
        <main className="automations-automation-main">
          <CrossfadeSwitch
            className="automations-view-switch"
            activeKey={view}
            panes={[
              {
                key: "plans",
                node: (
                  <PlanDirectory
                    active={view === "plans" && !occurrence}
                    hostActive={hostActive}
                    selection={{ id: plan, set: setPlan }}
                    onNavigate={onNavigate}
                    registerLeaveGuard={register}
                    beforeLeave={beforeLeave}
                    requestedPlan={requestedPlan}
                    onPlanRequestHandled={clearPlanRequest}
                    onPlanClosed={() => {
                      if (returnToHistory.current) setView("activations");
                      returnToHistory.current = false;
                    }}
                    onOpenRuns={(id) => {
                      returnToHistory.current = false;
                      setHistoryPlan(id);
                      setView("activations");
                    }}
                  />
                ),
              },
              {
                key: "activations",
                node: (
                  <OccurrenceHistory
                    key={historyPlan ?? "all-plans"}
                    active={view === "activations"}
                    hostActive={hostActive}
                    planId={historyPlan}
                    showAll={() => setHistoryPlan(null)}
                    openPlan={(id) => {
                      returnToHistory.current = true;
                      openPlan(id);
                    }}
                    back={() => (historyPlan ? openPlan(historyPlan) : setView("plans"))}
                    onNavigate={onNavigate}
                  />
                ),
              },
              {
                key: "runs",
                node: (
                  <AutomationRuns
                    active={view === "runs"}
                    hostActive={hostActive}
                    openPlan={openPlan}
                    onNavigate={onNavigate}
                    create={() => {
                      setRequestedPlan({ id: null });
                      setView("plans");
                    }}
                  />
                ),
              },
            ]}
          />
        </main>
        {shownOccurrence ? (
          <Dialog
            open={occurrence !== null}
            title="通知的原触发记录"
            wide
            onClose={closeOccurrence}
            onClosed={() => {
              const id = pendingPlan.current;
              pendingPlan.current = null;
              if (id) openPlan(id);
            }}
            testId="notification-occurrence"
          >
            <OccurrenceDetail
              key={shownOccurrence.occurrenceId}
              id={shownOccurrence.occurrenceId}
              expectedPlanId={shownOccurrence.planId}
              onNavigate={onNavigate}
              onOpenPlan={() => {
                pendingPlan.current = shownOccurrence.planId;
                closeOccurrence();
              }}
            />
          </Dialog>
        ) : null}
      </div>
    </div>
  );
}

type RunResultView = "execution" | "occurrences";

function AutomationRuns({
  hostActive,
  active,
  onNavigate,
  create,
  openPlan,
}: {
  active: boolean;
  openPlan(id: string): void;
  hostActive: boolean;
  onNavigate: ModuleProps["onNavigate"];
  create(): void;
}) {
  const [tab, setTab] = useState<RunResultView>("execution");
  return (
    <section className="automations-run-results">
      <header className="automations-plan-heading" data-control-toolbar>
        <h1>运行结果</h1>
        <Segmented<RunResultView>
          label="运行结果来源"
          value={tab}
          onChange={setTab}
          options={[
            { value: "execution", label: "任务与终端执行" },
            { value: "occurrences", label: "计划运行回执" },
          ]}
        />
      </header>
      <CrossfadeSwitch
        className="automations-view-switch"
        activeKey={tab}
        panes={[
          {
            key: "execution",
            node: (
              <section className="automations-run-list" aria-label="任务与终端执行">
                <RunsPanel
                  active={active && tab === "execution"}
                  onNavigate={onNavigate}
                  onCreatePlan={create}
                  openPlan={openPlan}
                />
              </section>
            ),
          },
          {
            key: "occurrences",
            node: (
              <OccurrenceHistory
                active={active && tab === "occurrences"}
                hostActive={hostActive}
                runs
                planId={null}
                openPlan={openPlan}
                back={() => setTab("execution")}
                onNavigate={onNavigate}
              />
            ),
          },
        ]}
      />
    </section>
  );
}
