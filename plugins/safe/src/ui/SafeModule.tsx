import { useControlErrorMotion } from "@huhu/ui/controls";
import type { ModuleProps } from "@huhu/workbench";
import { EVENT_PAYLOADS } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { controlMotion, Badge, Button, DataTable, Dialog, EmptyState, Field, PageHead, useCrossfadePaneActive } from "@huhu/ui";
import { useWorkbenchTimeZone, CapabilityError, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { History, Lock, Settings, Unlock as UnlockIcon } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { PersonalWorkspace } from "./PersonalWorkspace.js";
import { t } from "./i18n.js";

interface Status {
  initialized: boolean;
  locked: boolean;
  corrupt: boolean;
  cooldownSeconds: number;
  autoLockMinutes: number;
  lockOnLeave: boolean;
  instanceId: string;
  generation: number;
}
type Session = Pick<Status, "instanceId" | "generation">;

// Lock requests outlive the exit layer. Reopening must still reject the old status cache until the session changes.
type LeaveLock = { session: Session; result: Promise<string | null> };
const leaveLocks = new WeakMap<ReturnType<typeof useEngine>, LeaveLock>();

function invalidates(session: Session, locked: Session): boolean {
  return session.instanceId === locked.instanceId && session.generation <= locked.generation;
}
interface AuditRow {
  at: string;
  action: string;
  subject: string;
  result: string;
}

const ACTION_TEXT: Record<string, string> = {
  setup: "创建保险箱",
  unlock: "解锁成功",
  "unlock-failed": "解锁失败",
  lock: "锁定",
  reveal: "查看秘密值",
  "reveal-account": "显示账号密码",
  "create-entry": "新建条目",
  "update-entry": "编辑条目",
  "create-account": "新增账号",
  "update-account": "编辑账号",
  "delete-account": "删除账号",
  "delete-entry": "删除条目",
  "create-tag": "新建标签",
  "update-tag": "编辑标签",
  "delete-tag": "删除标签",
  copy: "复制",
  use: "引用",
  "use-denied": "引用被拒绝",
  update: "保存凭据",
  delete: "删除凭据",
  "change-password": "修改主密码",
};

/** 保险箱条目、账号和访问记录。锁定策略与主密码在设置页。 */
export function SafeModule(props: ModuleProps) {
  const engine = useEngine();
  return <SafeWorkspace key={`${engine.vaultId}:${engine.endpoint.baseUrl}`} {...props} />;
}

function SafeWorkspace({ section, onNavigate, registerLeaveGuard }: ModuleProps) {
  const engine = useEngine();
  const active = useCrossfadePaneActive();
  const qc = useQueryClient();
  const status = useCapability<Status>("safe.status", {});
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  const [error, setError] = useState<string | null>(null);
  const [lastLock, setLastLock] = useState<Session | null>(null);
  const [locking, setLocking] = useState(false);
  const [leaveFailure, setLeaveFailure] = useState<{ lock: LeaveLock; message: string }>();
  useEngineEvents((event) => {
    if (event.type !== "safe.locked" || event.vaultId !== engine.vaultId || !status.data) return;
    const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
    if (lock.success && invalidates(status.data, lock.data)) setLastLock(lock.data);
  });
  const locked = !status.data || status.data.locked || (lastLock !== null && invalidates(status.data, lastLock));
  const unlockedNow = !!status.data?.initialized && !locked;
  const leaveSession = unlockedNow && status.data?.lockOnLeave ? status.data : null;
  const priorLeaveLock = leaveLocks.get(engine);
  const leaveLock = unlockedNow && status.data && priorLeaveLock && invalidates(status.data, priorLeaveLock.session) ? priorLeaveLock : undefined;
  const leaving = !active && leaveSession !== null;
  const leaveError = leaveFailure && leaveFailure.lock === leaveLock ? leaveFailure.message : undefined;
  // 事件流断开时仍定期读取真实锁定状态。
  useEffect(() => {
    if (!unlockedNow) return;
    const id = setInterval(() => void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId && q.queryKey[1] === "safe.status" }), 5000);
    return () => clearInterval(id);
  }, [unlockedNow, qc, engine.vaultId]);
  const requestLeaveLock = useCallback(
    (session: Session) => {
      const lock: LeaveLock = {
        session,
        result: engine.call("safe.lock", { reason: "leave", session }, { write: true }).then(
          () => null,
          (cause: unknown) => (cause instanceof Error ? cause.message : "无法锁定保险箱"),
        ),
      };
      leaveLocks.set(engine, lock);
      void lock.result.then(() => qc.invalidateQueries({ queryKey: [engine.vaultId, "safe.status"] }));
    },
    [engine, qc],
  );

  // The active signal reaches the retained tree before paint. Unmount covers instant navigation and Vault changes.
  const leaveRef = useRef<Session | null>(null);
  useLayoutEffect(() => {
    leaveRef.current = !leaveLock && leaveSession ? { instanceId: leaveSession.instanceId, generation: leaveSession.generation } : null;
    if (leaving && leaveRef.current) {
      requestLeaveLock(leaveRef.current);
      leaveRef.current = null;
    }
  });
  useLayoutEffect(
    () => () => {
      if (leaveRef.current) requestLeaveLock(leaveRef.current);
      leaveRef.current = null;
    },
    [requestLeaveLock],
  );
  useEffect(() => {
    if (!leaveLock) return;
    let live = true;
    void leaveLock.result.then((message) => {
      if (live && message) setLeaveFailure({ lock: leaveLock, message });
    });
    return () => {
      live = false;
    };
  }, [leaveLock]);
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
  if (!status.data)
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
  const st = status.data;
  const session = { instanceId: st.instanceId, generation: st.generation };
  const usable = unlockedNow && !st.corrupt && !locking && !leaving && !leaveLock;
  async function lockNow() {
    setLocking(true);
    try {
      await act("safe.lock", { session });
    } finally {
      setLocking(false);
    }
  }
  const personal = usable && section !== "audit";
  const actions = (
    <>
      {onNavigate && (
        <Button icon={Settings} aria-label="设置" title="设置" data-testid="safe-open-settings" onClick={() => onNavigate("settings", "safe")}>
          <span className="safe-action-label">设置</span>
        </Button>
      )}
      {usable && (
        <Button icon={Lock} aria-label={t.lock} title={t.lock} onClick={() => void lockNow()}>
          <span className="safe-action-label">{t.lock}</span>
        </Button>
      )}
    </>
  );
  return (
    <div className="hu-module-layout" data-testid="safe-module">
      <div className="hu-view-content safe-content">
        {!personal && <PageHead title="保险箱" actions={actions} />}
        <div className={personal ? "safe-workspace" : "hu-scroll hu-page-gutter"}>
          {st.corrupt ? (
            <div role="alert" className="hu-callout danger">
              <p>保险箱数据损坏，暂时无法打开。</p>
            </div>
          ) : !st.initialized ? (
            <Setup onSetup={(password) => act("safe.setup", { password, session })} error={error} />
          ) : locking || leaving || leaveLock ? (
            leaveError ? (
              <>
                <p role="alert">{leaveError}</p>
                <Button
                  onClick={() => {
                    if (!leaveLock || leaveLocks.get(engine) !== leaveLock) return;
                    requestLeaveLock(leaveLock.session);
                    setLeaveFailure(undefined);
                  }}
                >
                  重试锁定
                </Button>
              </>
            ) : (
              <p role="status">正在锁定保险箱…</p>
            )
          ) : section === "audit" ? (
            <Audit />
          ) : locked ? (
            <UnlockScreen onUnlock={(password) => act("safe.unlock", { password, session })} error={error} cooldown={st.cooldownSeconds} statusTime={status.dataUpdatedAt} refreshStatus={status.refetch} />
          ) : (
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
          )}
        </div>
      </div>
    </div>
  );
}

function Setup({ onSetup, error }: { onSetup(p: string): Promise<unknown>; error: string | null }) {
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
  const valid = !short && pw === pw2 && ok;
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
        <label className="row">
          <input type="checkbox" aria-label={t.understood} aria-describedby={id + "-warning"} disabled={saving} checked={ok} onChange={(e) => setOk(e.target.checked)} /> {t.understood}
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
      <Dialog open={example} title="多账号示例" onClose={() => setExample(false)} actions={<Button onClick={() => setExample(false)}>返回初设</Button>}>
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

function UnlockScreen({ onUnlock, error, cooldown, statusTime, refreshStatus }: { onUnlock(p: string): Promise<unknown>; error: string | null; cooldown: number; statusTime: number; refreshStatus(): Promise<unknown> }) {
  const [pw, setPw] = useState("");
  const passwordId = useId();
  const [unlocking, setUnlocking] = useState(false);
  const [seconds, setSeconds] = useState(cooldown);
  const pending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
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
          if (pending.current || !pw || seconds > 0) return;
          pending.current = true;
          setUnlocking(true);
          void onUnlock(pw).finally(() => {
            pending.current = false;
            setUnlocking(false);
          });
          setPw("");
        }}
      >
        <Field label={t.password} htmlFor={passwordId} error={error}>
          <input ref={input} id={passwordId} aria-invalid={!!error} aria-describedby={error ? passwordId + "-error" : undefined} autoFocus type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        {seconds > 0 ? (
          <p role="timer" className="hu-field-error safe-time" data-testid="safe-unlock-cooldown">
            {t.cooldown}（{seconds} 秒）
          </p>
        ) : null}
        <Button type="submit" variant="primary" icon={UnlockIcon} disabled={!pw || seconds > 0} loading={unlocking}>
          {t.unlock}
        </Button>
      </form>
    </div>
  );
}

function Audit() {
  const { zone } = useWorkbenchTimeZone();
  const rows = useCapability<AuditRow[]>("safe.audit.list", { limit: 200 });
  return (
    <section className="hu-panel-frame" data-testid="safe-audit">
      <div className="shell-card-head">
        <h2>凭据访问记录</h2>
      </div>
      {rows.error ? (
        <p role="alert">
          无法读取访问记录。<Button onClick={() => void rows.refetch()}>重试</Button>
        </p>
      ) : rows.isPending ? (
        <p role="status">正在读取访问记录…</p>
      ) : (rows.data ?? []).length ? (
        <DataTable
          label="凭据访问记录"
          rows={(rows.data ?? []).map((a, i) => ({ ...a, key: `${a.at}-${i}` }))}
          rowKey={(a) => a.key}
          rowTestId="safe-audit-row"
          columns={[
            {
              id: "at",
              header: "时间",
              width: 170,
              format: "mono",
              cell: (a) => (
                <time className="safe-time" dateTime={a.at}>
                  {formatVaultInstant(a.at, zone, { seconds: true })}
                </time>
              ),
            },
            { id: "action", header: "动作", width: 140, cell: (a) => ACTION_TEXT[a.action] ?? a.action },
            { id: "subject", header: "主体", width: 160, cell: (a) => a.subject },
            { id: "result", header: "结果", width: 100, cell: (a) => <Badge tone={a.result === "ok" ? "success" : "danger"}>{a.result === "ok" ? "成功" : a.result === "denied" ? "被拒绝" : "失败"}</Badge> },
          ]}
        />
      ) : (
        <EmptyState icon={History} title="暂无访问记录" hint="解锁、查看、复制等操作都会记录，不记录秘密内容。" />
      )}
    </section>
  );
}
