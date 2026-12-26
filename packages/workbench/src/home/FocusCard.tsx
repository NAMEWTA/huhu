import "./focus-card.css";
import { FOCUS_SECONDS, type FocusView } from "@huhu/contracts";
import { Button, Dialog, IconButton, useCrossfadePaneActive } from "@huhu/ui";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import { WidgetReadStatus } from "./WidgetReadStatus.js";
import { AutomationPlanLink } from "../AutomationPlanLink.js";
import type { ModuleProps } from "../contributions.js";

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** 专注计时：状态在引擎里（startedAt + 剩余秒数），界面只负责每秒显示，到期由自动化计划结算。 */
export function FocusCard({ children, onNavigate }: { children?: ReactNode; onNavigate?: ModuleProps["onNavigate"] }) {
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

  useEffect(() => {
    if (!active || !v?.running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [active, v?.running]);

  const remaining = v
    ? v.running && v.endsAt
      ? Math.max(0, Math.ceil((Date.parse(v.endsAt) - now) / 1000))
      : v.remainingSec
    : 0;

  if (!v || focus.isError)
    return (
      <section className="hu-panel-frame hu-focus-card" data-testid="card-focus">
        <div className="shell-card-head">
          <h2>
            <Timer size={16} aria-hidden /> {tHome.focusCard.title}
          </h2>
        </div>
        <WidgetReadStatus failed={focus.isError} retry={() => void focus.refetch()} />
      </section>
    );
  return (
    <section className="hu-panel-frame hu-focus-card" data-testid="card-focus" aria-label={tHome.focusCard.title}>
      <div className="shell-card-head">
        <h2>
          <Timer size={16} aria-hidden /> {tHome.focusCard.title}
        </h2>
        <span className="shell-focus-count" data-testid="focus-completed">
          {tHome.focus.completedToday(v.completedToday)}
        </span>
      </div>
      <div
        className="shell-timer-display"
        data-testid="focus-time"
        data-running={v.running || undefined}
        role="timer"
        aria-live="off"
      >
        {fmt(remaining).slice(0, 2)}
        <span className={v.running ? "hu-status-pulse" : undefined}>:</span>
        {fmt(remaining).slice(3)}
      </div>
      <div className="shell-home-focus-progress" aria-hidden>
        <span style={{ transform: `scaleX(${Math.max(0, 1 - remaining / FOCUS_SECONDS)})` }} />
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
