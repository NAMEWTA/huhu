import "./focus-card.css";
import { FOCUS_SECONDS, type FocusView } from "@huhu/contracts";
import { Button, Dialog, IconButton, useCrossfadePaneActive } from "@huhu/ui";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import { WidgetReadStatus } from "./WidgetReadStatus.js";
import { AutomationPlanLink } from "../AutomationPlanLink.js";
import type { ModuleProps } from "../contributions.js";

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** 专注计时：状态在引擎里（startedAt + 剩余秒数），界面只负责每秒显示，到期由自动化计划结算。 */
export function FocusCard({
  title,
  children,
  onNavigate,
}: {
  title?: string | undefined;
  children?: ReactNode;
  onNavigate?: ModuleProps["onNavigate"];
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const focus = useCapability<FocusView>("home.focus.get", {});
  const active = useCrossfadePaneActive();
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pending, setPending] = useState<"start" | "pause" | "reset" | null>(null);
  const busy = useRef(false);
  const v = focus.data;
  const heading = title || tHome.focusCard.title;

  async function act(action: "start" | "pause" | "reset") {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError(null);
    try {
      await engine.call("home.focus.update", { action }, { write: true });
      await qc.invalidateQueries({ queryKey: [engine.vaultId, "home.focus.get"] });
      if (action === "reset") setConfirmReset(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  // The engine owns completion and the vault's business day. Only repaint the
  // visible countdown, sampling the absolute deadline again on each wake.
  const deadline = v?.running && v.endsAt ? Date.parse(v.endsAt) : NaN;
  useLayoutEffect(() => {
    if (!active || focus.isError || !Number.isFinite(deadline)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      const left = deadline - current;
      if (left > 0) timer = setTimeout(tick, left % 1000 || 1000);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
      window.removeEventListener("focus", tick);
    };
  }, [active, deadline, focus.isError]);

  if (!v || focus.isError)
    return (
      <section className="hu-panel-frame hu-focus-card" data-testid="card-focus">
        <div className="shell-card-head">
          <h2>
            <Timer size={16} aria-hidden /> {heading}
          </h2>
        </div>
        <WidgetReadStatus failed={focus.isError} retry={() => void focus.refetch()} />
      </section>
    );
  const seconds = Number.isFinite(deadline) ? Math.ceil((deadline - now) / 1000) : v.remainingSec;
  const remaining = Math.max(0, Math.min(FOCUS_SECONDS, seconds));
  return (
    <section className="hu-panel-frame hu-focus-card" data-testid="card-focus" aria-label={heading}>
      <div className="shell-card-head">
        <h2>
          <Timer size={16} aria-hidden /> {heading}
        </h2>
        <span className="shell-focus-count" data-testid="focus-completed">
          {tHome.focus.completedToday(v.completedToday)}
        </span>
      </div>
      <div className="shell-focus-controls">
        <div
          className="shell-timer-display"
          data-testid="focus-time"
          data-running={v.running || undefined}
          role="timer"
          aria-live="off"
        >
          <svg width="84" height="84" viewBox="0 0 84 84" fill="none" strokeWidth={6} aria-hidden>
            <circle cx={42} cy={42} r={36} stroke="var(--line)" />
            <circle
              cx={42}
              cy={42}
              r={36}
              stroke="var(--accent)"
              strokeLinecap={remaining === FOCUS_SECONDS ? "butt" : "round"}
              pathLength={100}
              strokeDasharray={100}
              strokeDashoffset={(100 * remaining) / FOCUS_SECONDS}
              transform="rotate(-90 42 42)"
            />
          </svg>
          <span>{fmt(remaining)}</span>
        </div>
        <div className="hu-timer-buttons">
          {v.running ? (
            <Button
              variant="primary"
              icon={Pause}
              loading={pending === "pause"}
              disabled={pending !== null}
              onClick={() => void act("pause")}
              data-testid="focus-pause"
            >
              {tHome.focusCard.pause}
            </Button>
          ) : (
            <Button
              variant="primary"
              icon={Play}
              loading={pending === "start"}
              disabled={pending !== null}
              onClick={() => void act("start")}
              data-testid="focus-start"
            >
              {tHome.focusCard.start}
            </Button>
          )}
          {v.running || v.remainingSec < FOCUS_SECONDS ? (
            <IconButton
              icon={RotateCcw}
              label={tHome.focusCard.reset}
              disabled={pending !== null}
              onClick={() => setConfirmReset(true)}
              data-testid="focus-reset"
            />
          ) : null}
        </div>
      </div>
      <Dialog
        open={confirmReset}
        title="重置专注计时？"
        busy={pending === "reset"}
        error={confirmReset ? error : null}
        onClose={() => setConfirmReset(false)}
        actions={
          <>
            <Button disabled={pending === "reset"} onClick={() => setConfirmReset(false)}>
              取消
            </Button>
            <Button variant="primary" loading={pending === "reset"} onClick={() => void act("reset")}>
              重置计时
            </Button>
          </>
        }
      >
        <p>本次计时会结束，剩余时间将恢复到 25 分钟。</p>
      </Dialog>
      {error && !confirmReset ? (
        <div role="alert" className="hu-field-error">
          {error}
        </div>
      ) : null}
      {v.plan && <AutomationPlanLink planId={v.plan.planId} onNavigate={onNavigate} />}
      {children}
    </section>
  );
}
