import { useControlErrorMotion } from "@huhu/ui/controls";
import type { ModuleProps } from "@huhu/workbench";
import { damagedSafeMessage, useSafeStatus, type Session } from "./useSafeStatus.js";
import { controlMotion, Button, Dialog, Field, PageHead, useCrossfadePaneActive } from "@huhu/ui";
import { CapabilityError, useEngine } from "@huhu/workbench";
import { Lock, Settings, Unlock as UnlockIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { PersonalWorkspace } from "./PersonalWorkspace.js";
import { t } from "./i18n.js";
import { useSafeLockMotion } from "./useSafeLockMotion.js";
import { SafeAudit } from "./SafeAudit.js";

/** 保险箱条目、账号和访问记录。锁定策略与主密码在设置页。 */
export function SafeModule(props: ModuleProps) {
  const engine = useEngine();
  return <SafeWorkspace key={engine.connectionGeneration} {...props} />;
}

function SafeWorkspace({ section, onNavigate, registerLeaveGuard }: ModuleProps) {
  const engine = useEngine();
  const active = useCrossfadePaneActive();
  const {
    status,
    refresh,
    reread,
    locked,
    unlocked,
    unlockGeneration,
    awaitingStatus,
    formHint,
    setLastLock,
    lock,
    lockSession,
  } = useSafeStatus();
  const [error, setError] = useState<string | null>(null);
  const content = useSafeLockMotion(
    active && section !== "audit",
    !lock && !awaitingStatus && !status.error && status.data?.initialized && !status.data.corrupt
      ? status.data
      : undefined,
  );
  const leaveSession = unlocked && status.data?.lockOnLeave ? status.data : null;

  // Only an active pane can arm leave. A skipped request must not re-arm its own exit layer.
  const leaveRef = useRef<Session | null>(null);
  useLayoutEffect(() => {
    if (active) {
      leaveRef.current = leaveSession
        ? { instanceId: leaveSession.instanceId, generation: leaveSession.generation }
        : null;
    } else if (leaveRef.current) {
      void lockSession(leaveRef.current, true);
      leaveRef.current = null;
    }
  });
  useLayoutEffect(
    () => () => {
      if (leaveRef.current) void lockSession(leaveRef.current, true);
      leaveRef.current = null;
    },
    [lockSession],
  );
  async function act<T>(capability: string, input: unknown): Promise<T | null> {
    setError(null);
    try {
      const r = await engine.call<T>(capability, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof CapabilityError ? e.message : String(e));
      await refresh();
      return null;
    }
  }
  if (!active) return null;
  const st = status.data;
  const identity = st ?? formHint?.session;
  if (!identity || (!st && section === "audit"))
    return (
      <div className="hu-module-layout" data-testid="safe-module">
        {status.error ? (
          <p role="alert">
            无法读取保险箱状态。<Button onClick={() => void status.refetch()}>重新读取</Button>
          </p>
        ) : (
          <p role="status">正在读取保险箱状态…</p>
        )}
      </div>
    );
  // The event hint may choose the disabled form's key, but cannot supply a write session.
  const session = st && { instanceId: st.instanceId, generation: st.generation };
  const formKey = `${identity.instanceId}:${unlockGeneration}`;
  const initialized = st?.initialized ?? formHint?.initialized;
  const personal = unlocked && section !== "audit";
  const actions = (
    <>
      {onNavigate && (
        <Button
          icon={Settings}
          aria-label="设置"
          title="设置"
          data-testid="safe-open-settings"
          onClick={() => onNavigate("settings", "safe")}
        >
          <span className="safe-action-label">设置</span>
        </Button>
      )}
      {unlocked && session && (
        <Button
          className="safe-lock-action"
          icon={Lock}
          aria-label={t.lock}
          title={t.lock}
          onClick={() => void lockSession(session)}
        >
          <span className="safe-action-label">{t.lock}</span>
        </Button>
      )}
    </>
  );
  return (
    <div className="hu-module-layout" data-testid="safe-module">
      <div ref={content} className="hu-view-content safe-content">
        {!personal && <PageHead title="保险箱" actions={actions} />}
        <div className={personal ? "safe-workspace" : "hu-scroll hu-page-gutter"}>
          {(lock?.phase === "read" || (awaitingStatus && !lock)) && (
            <div role={status.error ? "alert" : "status"}>
              {status.error ? "读取保险箱状态失败。" : (lock?.message ?? "正在核对保险箱状态…")}
              <Button onClick={() => void reread()}>重新读取状态</Button>
            </div>
          )}
          {st?.corrupt ? (
            <div role="alert" className="hu-callout danger">
              <p>{damagedSafeMessage(st)}</p>
            </div>
          ) : lock ? (
            lock.phase === "read" ? null : lock.phase === "rejected" ? (
              <>
                <p role="alert">{lock.message}</p>
                <Button onClick={() => void lockSession(lock.session, lock.leave)}>重试锁定</Button>
              </>
            ) : (
              <p role="status">正在锁定保险箱…</p>
            )
          ) : !initialized ? (
            <Setup
              key={formKey}
              awaitingStatus={awaitingStatus}
              onSetup={(password) =>
                session && !awaitingStatus ? act("safe.setup", { password, session }) : Promise.resolve(null)
              }
              error={st ? error : null}
            />
          ) : section === "audit" ? (
            <SafeAudit />
          ) : locked ? (
            <UnlockScreen
              key={formKey}
              awaitingStatus={awaitingStatus}
              onUnlock={(password) =>
                session && !awaitingStatus
                  ? act<{ ok: true }>("safe.unlock", { password, session })
                  : Promise.resolve(null)
              }
              error={st ? error : null}
              cooldown={st?.cooldownSeconds ?? 0}
              statusTime={status.dataUpdatedAt}
              refreshStatus={status.refetch}
            />
          ) : (
            st && (
              <>
                {error ? (
                  <p role="alert" className="hu-field-error">
                    {error}
                  </p>
                ) : null}
                <PersonalWorkspace
                  headerActions={actions}
                  key={`${st.instanceId}:${st.generation}`}
                  registerLeaveGuard={registerLeaveGuard}
                  instanceId={st.instanceId}
                  generation={st.generation}
                  onSessionEnded={() => {
                    setLastLock(st);
                    void status.refetch();
                  }}
                />
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function Setup({
  onSetup,
  error,
  awaitingStatus,
}: {
  onSetup(p: string): Promise<unknown>;
  error: string | null;
  awaitingStatus: boolean;
}) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [ok, setOk] = useState(false);
  const id = useId();
  const [seen, setSeen] = useState({ first: false, second: false });
  const [saving, setSaving] = useState(false);
  const [example, setExample] = useState(false);
  const short = [...pw].length < 10;
  const invalid = short && seen.first;
  const mismatch = seen.second && pw !== pw2;
  const valid = !awaitingStatus && !short && pw === pw2 && ok;
  return (
    <div className={`safe-auth ${controlMotion.fadeIn}`} data-testid="safe-setup">
      <div className="safe-lock-icon">
        <Lock size={23} aria-hidden />
      </div>
      <h2>{t.setupTitle}</h2>
      <p role="note" id={id + "-warning"}>
        {t.warning}。
      </p>
      <form
        className="safe-auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid || saving) return;
          setSaving(true);
          void onSetup(pw).finally(() => setSaving(false));
        }}
      >
        <Field label={t.password} htmlFor={id} error={invalid ? t.short : undefined}>
          <input
            id={id}
            autoFocus
            type="password"
            autoComplete="new-password"
            placeholder="至少 10 个字符"
            disabled={saving}
            aria-invalid={invalid}
            aria-describedby={invalid ? id + "-error" : undefined}
            value={pw}
            onBlur={() => setSeen((current) => ({ ...current, first: true }))}
            onChange={(event) => setPw(event.target.value)}
          />
        </Field>
        <Field label={t.confirm} htmlFor={id + "-confirm"} error={mismatch ? t.mismatch : undefined}>
          <input
            id={id + "-confirm"}
            type="password"
            autoComplete="new-password"
            disabled={saving}
            aria-invalid={mismatch}
            aria-describedby={mismatch ? id + "-confirm-error" : undefined}
            value={pw2}
            onBlur={() => setSeen((current) => ({ ...current, second: true }))}
            onChange={(event) => setPw2(event.target.value)}
          />
        </Field>
        <label className="safe-inline">
          <input
            type="checkbox"
            aria-label={t.understood}
            aria-describedby={id + "-warning"}
            disabled={saving}
            checked={ok}
            onChange={(e) => setOk(e.target.checked)}
          />{" "}
          {t.understood}
        </label>
        <Button type="submit" variant="primary" icon={UnlockIcon} disabled={!valid} loading={saving}>
          {t.create}
        </Button>
        {error ? (
          <p role="alert" className="hu-field-error">
            {error}
          </p>
        ) : null}
      </form>
      <Button variant="ghost" disabled={saving} onClick={() => setExample(true)}>
        打开多账号示例
      </Button>
      <Dialog
        open={example}
        title="多账号示例"
        onClose={() => setExample(false)}
        actions={<Button onClick={() => setExample(false)}>返回初设</Button>}
      >
        {example && <AccountExample />}
      </Dialog>
    </div>
  );
}

// No session, credential fields, storage or clipboard in the pre-setup example.
function AccountExample() {
  const examples = [
    { name: "陈舟 · 排版", email: "layout@example.test", note: "排版与打样" },
    { name: "林可 · 校对", email: "proof@example.test", note: "复核旧码头地图" },
    { name: "张三 · 交付", email: "delivery@example.test", note: "通过邮箱链接接收文件" },
  ];
  const [index, setIndex] = useState(0);
  const current = examples[index]!;
  return (
    <div className="hu-stack safe-example">
      <h3>地图印刷 · 3 个账号</h3>
      <p>虚构示例，仅供查看。切换账号不会创建保险箱或保存资料。</p>
      <div className="safe-panel-actions" role="group" aria-label="示例账号">
        {examples.map((item, i) => (
          <Button key={item.name} aria-pressed={index === i} onClick={() => setIndex(i)}>
            {item.name}
          </Button>
        ))}
      </div>
      <div role="status">
        <p>{current.email}</p>
        <p>{current.note}</p>
      </div>
    </div>
  );
}

function UnlockScreen({
  onUnlock,
  awaitingStatus,
  error,
  cooldown,
  statusTime,
  refreshStatus,
}: {
  onUnlock(p: string): Promise<{ ok: true } | null>;
  awaitingStatus: boolean;
  error: string | null;
  cooldown: number;
  statusTime: number;
  refreshStatus(): Promise<unknown>;
}) {
  const [pw, setPw] = useState("");
  const passwordId = useId();
  const [unlocking, setUnlocking] = useState(false);
  const [seconds, setSeconds] = useState(cooldown);
  const pending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const canSubmit = !awaitingStatus && !!pw && seconds === 0;
  useControlErrorMotion(input, unlocking ? null : error);
  useEffect(() => {
    if (!cooldown) {
      setSeconds(0);
      return;
    }
    const until = (statusTime || Date.now()) + cooldown * 1000;
    let timeout: ReturnType<typeof setTimeout>;
    function tick() {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining > 0) timeout = setTimeout(tick, Math.max(1, until - Date.now() - (remaining - 1) * 1000));
      else void refreshStatus();
    }
    tick();
    return () => clearTimeout(timeout);
  }, [cooldown, refreshStatus, statusTime]);
  useEffect(() => {
    if (!error || unlocking || !input.current) return;
    input.current.focus({ preventScroll: true });
  }, [error, unlocking]);
  return (
    <div className={`safe-auth ${controlMotion.fadeIn}`} data-testid="safe-locked">
      <div className="safe-lock-icon">
        <Lock size={23} aria-hidden />
      </div>
      <h2>{t.lockedTitle}</h2>
      <form
        className="safe-auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending.current || !canSubmit) return;
          pending.current = true;
          setUnlocking(true);
          void onUnlock(pw)
            .then((result) => {
              if (result?.ok) setPw("");
            })
            .finally(() => {
              pending.current = false;
              setUnlocking(false);
            });
        }}
      >
        <Field label={t.password} htmlFor={passwordId} error={error}>
          <input
            ref={input}
            id={passwordId}
            aria-invalid={!!error}
            aria-describedby={error ? passwordId + "-error" : undefined}
            autoFocus
            type="password"
            name="password"
            autoComplete="current-password"
            readOnly={unlocking}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
        </Field>
        {seconds > 0 ? (
          <p role="timer" className="hu-field-error safe-time" data-testid="safe-unlock-cooldown">
            {t.cooldown}（{seconds} 秒）
          </p>
        ) : null}
        <Button type="submit" variant="primary" icon={UnlockIcon} disabled={!canSubmit} loading={unlocking}>
          {t.unlock}
        </Button>
      </form>
    </div>
  );
}
