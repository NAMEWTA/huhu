import { SettingsGroup, SettingsRow, Button, ChoiceSwitch, Field, Select, useCrossfadePaneActive } from "@huhu/ui";
import { CapabilityError, useEngine } from "@huhu/workbench";
import type { ModuleProps } from "@huhu/workbench";
import { Info, Lock, Unlock } from "lucide-react";
import { useId, useState } from "react";
import { damagedSafeMessage, useSafeStatus, type SafeStatus } from "./useSafeStatus.js";

/** 保险箱设置页（safe 插件）：锁定策略与主密码。 */
export function SafeSettingsPage({ onNavigate }: Pick<ModuleProps, "onNavigate">) {
  const active = useCrossfadePaneActive();
  return active ? <SafeSettingsSession {...(onNavigate && { onNavigate })} /> : null;
}

function SafeSettingsSession({ onNavigate }: Pick<ModuleProps, "onNavigate">) {
  const engine = useEngine();
  const { status, refresh, reread, locked, lock, lockSession } = useSafeStatus();
  const [error, setError] = useState<string | null>(null);
  async function act<T>(capability: string, input: Record<string, unknown>): Promise<T | null> {
    if (!status.data) return null;
    const { instanceId, generation } = status.data;
    setError(null);
    try {
      return await engine.call<T>(capability, { ...input, session: { instanceId, generation } }, { write: true });
    } catch (e) {
      setError(e instanceof CapabilityError ? e.message : String(e));
      return null;
    } finally {
      void refresh();
    }
  }
  const st = status.data;
  if (!st) return <div data-testid="safe-settings" />;
  if (lock)
    return (
      <div data-testid="safe-settings">
        {lock.phase === "read" ? (
          <div role={status.error ? "alert" : "status"}>
            {status.error ? "读取保险箱状态失败。" : lock.message}
            <Button onClick={() => void reread()}>重新读取状态</Button>
          </div>
        ) : lock.phase === "rejected" ? (
          <>
            <p role="alert">{lock.message}</p>
            <Button onClick={() => void lockSession(lock.session, lock.leave)}>重试锁定</Button>
          </>
        ) : (
          <p role="status">正在锁定保险箱…</p>
        )}
      </div>
    );
  if (st.corrupt || !st.initialized || locked)
    return (
      <div data-testid="safe-settings">
        <div className="hu-callout safe-settings-note">
          <Info size={17} aria-hidden />
          <p>
            {st.corrupt
              ? damagedSafeMessage(st)
              : !st.initialized
                ? "请先在保险箱中设置主密码。"
                : "解锁保险箱后可以修改设置。"}
          </p>
          {!st.corrupt && onNavigate ? (
            <Button icon={Unlock} onClick={() => onNavigate("safe", "all")}>
              {st.initialized ? "前往解锁" : "前往设置主密码"}
            </Button>
          ) : null}
        </div>
      </div>
    );
  return (
    <LockSettings
      key={`${st.instanceId}:${st.generation}`}
      st={st}
      act={act}
      error={error}
      onLock={() => void lockSession(st)}
    />
  );
}

function LockSettings({
  st,
  act,
  error,
  onLock,
}: {
  st: SafeStatus;
  act<T>(c: string, i: Record<string, unknown>): Promise<T | null>;
  error: string | null;
  onLock(): void;
}) {
  const id = useId();
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const strong = [...newPw].length >= 10 && /[A-Z]/.test(newPw) && /[a-z]/.test(newPw) && /[0-9]/.test(newPw);
  const weak = !!newPw && !strong;
  const mismatch = !!confirm && newPw !== confirm;
  const valid = !!oldPw && strong && newPw === confirm;
  return (
    <div className="hu-settings-stack" data-testid="safe-settings">
      <SettingsGroup title="锁定策略">
        <SettingsRow title="自动锁定" description="在此保险箱页面没有交互达到指定时间后锁定。">
          <Select
            aria-label="自动锁定"
            value={String(st.autoLockMinutes)}
            onChange={(e) => void act("safe.settings.update", { autoLockMinutes: Number(e.target.value) })}
          >
            {[1, 5, 15, 30].map((m) => (
              <option key={m} value={m}>
                {m} 分钟
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title="离开页面时锁定" description="离开保险箱后，临时解锁状态立即销毁。">
          <ChoiceSwitch
            checked={st.lockOnLeave}
            onChange={(v) => void act("safe.settings.update", { lockOnLeave: v })}
            label="离开页面时锁定"
          />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title="修改主密码">
        <p id={id + "-hint"}>
          新主密码至少 10 个字符，需同时包含大写字母、小写字母和数字。忘记主密码无法恢复已保存的秘密。
        </p>
        <form
          className="hu-form-body"
          onChange={() => setNote(null)}
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid || saving) return;
            setSaving(true);
            setNote(null);
            void act<{ ok: true }>("safe.changePassword", { oldPassword: oldPw, newPassword: newPw })
              .then((r) => {
                if (r?.ok) {
                  setOldPw("");
                  setNewPw("");
                  setConfirm("");
                  setNote("主密码已修改");
                }
              })
              .finally(() => setSaving(false));
          }}
        >
          <Field label="当前主密码" htmlFor={id}>
            <input
              id={id}
              type="password"
              name="current-password"
              autoComplete="current-password"
              required
              readOnly={saving}
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
            />
          </Field>
          <Field
            label="新主密码"
            htmlFor={id + "-new"}
            error={weak ? "新主密码强度不足，请检查长度、大小写字母和数字。" : undefined}
          >
            <input
              id={id + "-new"}
              type="password"
              name="new-password"
              autoComplete="new-password"
              required
              readOnly={saving}
              aria-invalid={weak}
              aria-describedby={weak ? id + "-new-error " + id + "-hint" : id + "-hint"}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
            />
          </Field>
          <Field
            label="确认新主密码"
            htmlFor={id + "-confirm"}
            error={mismatch ? "两次输入的新主密码不一致" : undefined}
          >
            <input
              id={id + "-confirm"}
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              required
              readOnly={saving}
              aria-invalid={mismatch}
              aria-describedby={mismatch ? id + "-confirm-error" : undefined}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <div className="safe-inline">
            <Button type="submit" variant="primary" disabled={!valid} loading={saving}>
              修改主密码
            </Button>
            <Button icon={Lock} variant="ghost" onClick={onLock}>
              立即锁定
            </Button>
          </div>
        </form>
        {note ? <p role="status">{note}</p> : null}
        {error ? (
          <p role="alert" className="hu-field-error">
            {error}
          </p>
        ) : null}
      </SettingsGroup>
      <div className="hu-callout safe-settings-note">
        <Info size={17} aria-hidden />
        <p>访问记录只记录动作、凭据引用与主体，不记录秘密内容。</p>
      </div>
    </div>
  );
}
