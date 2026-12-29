import { Button } from "@huhu/ui";
import { X } from "lucide-react";
import { useId } from "react";
import type { useToolCredential } from "./use-tool-credential.js";

type Manager = ReturnType<typeof useToolCredential>;

function description({ status, typed, usable, loading, working, pending, changed, canConfigure }: Manager) {
  if (working) return "正在核对资料库密钥…";
  if (pending) return "尚未确认上次操作，请核对保存结果。仍可临时手动输入。";
  if (!status) return loading ? "正在读取密钥状态…" : "无法读取资料库密钥，可手动输入。";
  if (!status.writable) return "资料库只读，无法使用或更改已保存的密钥。可手动输入。";
  if (!canConfigure) return "无法读取密钥版本，暂不能保存。可手动输入。";
  if (changed) return "编辑期间资料库密钥有变动。请核对新版本后再决定是否替换。";
  if (typed) return "当前输入仅本页使用。保存后有权使用工具的人可发起计费请求，默认 Git 同步会携带密钥。";
  if (usable) return "当前资料库已保存密钥，两项工具共用。";
  if (status.state === "unconfigured") return "未保存密钥。两项工具共用，关闭工具页后清空输入。";
  if (status.state === "temporarily-unavailable") return "资料库密钥暂不可用，可手动输入。";
  return "已保存的密钥无法使用，请重新输入。";
}

export function ToolCredentialField({
  manager: m,
  busy,
  resetIssue,
}: {
  manager: Manager;
  busy: boolean;
  resetIssue: () => void;
}) {
  const id = useId();
  const locked = busy || m.working;
  const stored = m.status?.state !== "unconfigured" && m.status?.revision;
  return (
    <div className="tools-fields">
      <div className="tools-line">
        <label className="hu-field tools-grow">
          <span className="hu-field-label">DeepSeek API Key</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            ref={m.field}
            aria-describedby={id}
            placeholder={m.usable ? "留空使用已保存密钥" : "输入密钥"}
            disabled={locked}
            onChange={() => {
              m.edit();
              resetIssue();
            }}
          />
        </label>
        {m.typed && (
          <Button
            icon={X}
            disabled={locked}
            onClick={() => {
              m.clear();
              resetIssue();
              m.field.current?.focus();
            }}
          >
            清空输入
          </Button>
        )}
      </div>
      <div className="tools-line">
        <span className="tools-help small muted" id={id} role="status">
          {description(m)}
        </span>
        {m.pending ? (
          <Button disabled={locked} onClick={() => void m.update()}>
            核对保存结果
          </Button>
        ) : !m.canConfigure ? (
          !m.loading && (
            <Button disabled={locked} onClick={() => void m.retry()}>
              重新读取
            </Button>
          )
        ) : m.changed ? (
          <Button disabled={locked} onClick={m.confirmVersion}>
            确认使用新版本
          </Button>
        ) : m.typed ? (
          <Button disabled={locked} onClick={() => void m.update("replace")}>
            {stored ? "替换已保存密钥" : "保存到资料库"}
          </Button>
        ) : (
          stored &&
          (m.confirming ? (
            <>
              <span>移除后，两项工具都需要重新输入。</span>
              <Button disabled={locked} onClick={() => m.setRemoval(undefined)}>
                取消
              </Button>
              <Button disabled={locked} onClick={() => void m.update("clear")}>
                确认移除
              </Button>
            </>
          ) : (
            <Button disabled={locked} onClick={() => m.setRemoval(stored)}>
              移除已保存密钥
            </Button>
          ))
        )}
      </div>
      {m.notice && <span role="alert">{m.notice}</span>}
    </div>
  );
}
