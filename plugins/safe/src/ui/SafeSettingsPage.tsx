import { SettingsGroup, SettingsRow, Button, ChoiceSwitch, Field, Select } from "@huhu/ui";
import { CapabilityError, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import type { ModuleProps } from "@huhu/workbench";
import { Info, Lock, Unlock } from "lucide-react";
import { useState } from "react";

interface Status {
  instanceId: string;
  generation: number;
  initialized: boolean;
  locked: boolean;
  corrupt: boolean;
  autoLockMinutes: number;
  lockOnLeave: boolean;
}

/** 保险箱设置页（safe 插件）：锁定策略与主密码。 */
export function SafeSettingsPage({ onNavigate }: Pick<ModuleProps, "onNavigate">) {
  const engine = useEngine();
  const qc = useQueryClient();
  const status = useCapability<Status>("safe.status", {});
  const [error, setError] = useState<string | null>(null);
  async function act<T>(capability: string, input: Record<string, unknown>): Promise<T | null> {
    if (!status.data) return null;
    const { instanceId, generation } = status.data;
    setError(null);
    try {
      const r = await engine.call<T>(capability, { ...input, session: { instanceId, generation } }, { write: true });
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
      return r;
    } catch (e) {
      setError(e instanceof CapabilityError ? e.message : String(e));
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
      return null;
    }
  }
  const st = status.data;
  if (!st) return <div data-testid="safe-settings" />;
  if (st.corrupt || !st.initialized || st.locked)
    return (
      <div data-testid="safe-settings">
        <div className="hu-callout shell-system-note">
          <Info size={17} aria-hidden />
          <p>{st.corrupt ? "保险箱数据损坏，暂时无法打开。" : !st.initialized ? "请先在保险箱中设置主密码。" : "解锁保险箱后可以修改设置。"}</p>
          {!st.corrupt && onNavigate ? (
            <Button icon={Unlock} onClick={() => onNavigate("safe", "all")}>
              {st.initialized ? "前往解锁" : "前往设置主密码"}
            </Button>
          ) : null}
        </div>
      </div>
    );
  return <LockSettings key={`${st.instanceId}:${st.generation}`} st={st} act={act} error={error} />;
}

function LockSettings({ st, act, error }: { st: Status; act<T>(c: string, i: Record<string, unknown>): Promise<T | null>; error: string | null }) {
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="hu-settings-stack" data-testid="safe-settings">
      <SettingsGroup title="锁定策略">
        <SettingsRow title="自动锁定" description="在此保险箱页面没有交互达到指定时间后锁定。">
          <Select aria-label="自动锁定" value={String(st.autoLockMinutes)} onChange={(e) => void act("safe.settings.update", { autoLockMinutes: Number(e.target.value) })}>
            {[1, 5, 15, 30].map((m) => (
              <option key={m} value={m}>
                {m} 分钟
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title="离开页面时锁定" description="离开保险箱后，临时解锁状态立即销毁。">
          <ChoiceSwitch checked={st.lockOnLeave} onChange={(v) => void act("safe.settings.update", { lockOnLeave: v })} label="离开页面时锁定" />
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title="修改主密码">
        <p>需要先解锁；新主密码至少 10 个字符。忘记主密码无法恢复已保存的秘密。</p>
        <form
          className="hu-form-body"
          onSubmit={(e) => {
            e.preventDefault();
            setNote(null);
            void act("safe.changePassword", { oldPassword: oldPw, newPassword: newPw }).then((r) => {
              if (r) {
                setOldPw("");
                setNewPw("");
                setNote("主密码已修改");
              }
            });
          }}
        >
          <Field label="当前主密码">
            <input type="password" aria-label="当前主密码" autoComplete="current-password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
          </Field>
          <Field label="新主密码">
            <input type="password" aria-label="新主密码" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
          </Field>
          <div className="row">
            <Button type="submit" variant="primary" disabled={!oldPw || [...newPw].length < 10}>
              修改主密码
            </Button>
            <Button icon={Lock} variant="ghost" onClick={() => void act("safe.lock", {})}>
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
      <div className="hu-callout shell-system-note">
        <Info size={17} aria-hidden />
        <p>访问记录只记录动作、凭据引用与主体，不记录秘密内容。</p>
      </div>
    </div>
  );
}
