import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, Disclosure, controlMotion, CopyFeedbackButton, IconButton } from "@huhu/ui";
import { useWorkbenchTimeZone, host, useEngine } from "@huhu/workbench";
import { ArrowLeft, Pin, PinOff } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { agentById } from "../../shared/catalog.js";
import { verifyLocal, readTranscript, type HistoryAction, type Row, type Transcript } from "./catalog.js";

export function HistoryDetail({
  row,
  machine,
  busy,
  canLaunch,
  canPin,
  close,
  pin,
  locate,
  launch,
}: {
  row: Row;
  machine: string;
  busy: boolean;
  canLaunch: boolean;
  canPin: boolean;
  close(): void;
  pin(): void;
  locate(): void;
  launch(action: HistoryAction): void;
}) {
  const engine = useEngine();
  const { zone } = useWorkbenchTimeZone();
  const [preview, setPreview] = useState<Transcript>();
  const [error, setError] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    const controller = new AbortController();
    const { signal } = controller;
    void verifyLocal(engine, row, signal)
      .then(() => readTranscript(engine, row, signal))
      .then((value) => {
        if (!signal.aborted) setPreview(value);
      })
      .catch((failure: unknown) => {
        if (!signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
      });
    return () => controller.abort();
  }, [engine, row.source]);
  const messages = preview?.messages ?? [];
  const first = messages.findIndex(({ role }) => role === "user");
  const { local } = row;
  const resumeReason = useId();
  const separateForkReason = useId();
  const forkReason = local?.forkBlocked === local?.resumeBlocked ? resumeReason : separateForkReason;
  const agent = agentById(row.provider);
  const resume = agent?.interactive.resume;
  const command =
    agent && resume && /^[a-z0-9][a-z0-9._-]{0,127}$/iu.test(row.nativeSessionId)
      ? [agent.launch.command, ...resume.argv.map((arg) => arg.replace("{id}", row.nativeSessionId))].join(" ")
      : undefined;
  const ready = preview && !preview.unavailable && !error;
  const disabled = busy || !ready || !canLaunch || !!local?.possiblyActive;
  return (
    <div
      className={`homecli-history-preview ${controlMotion.detailEnter}`}
      data-testid="history-transcript"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <header className="homecli-history-bar">
        <Button ref={back} icon={ArrowLeft} onClick={close}>
          返回历史
        </Button>
        <IconButton
          icon={row.pinned ? PinOff : Pin}
          label={row.pinned ? "取消固定记录" : "固定记录"}
          aria-pressed={row.pinned}
          disabled={!canPin || busy || !ready}
          onClick={pin}
        />
      </header>
      <strong>{row.title}</strong>
      <small>
        {machine} · {row.owner.space.name} · {row.owner.branch ?? "未提供分支"} · 模型未提供
      </small>
      <code>{row.cwd}</code>
      <div className="homecli-history-bar">
        <code>{row.nativeSessionId}</code>
        <CopyFeedbackButton
          rowAction="always"
          label="复制原生 ID"
          value={row.nativeSessionId}
          errorMessage="复制失败"
          writeText={host()?.copyText}
        />
      </div>
      {!preview && !error && <p role="status">正在核对来源…</p>}
      {command && ready && local?.canResume && (
        <div className="homecli-history-bar">
          <code>{command}</code>
          <CopyFeedbackButton
            rowAction="always"
            label="复制恢复命令"
            value={command}
            errorMessage="复制失败"
            writeText={host()?.copyText}
          />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {preview?.unavailable && (
        <p role="alert">{preview.unavailable === "missing" ? "来源文件缺失" : "来源已变化"}，请刷新历史。</p>
      )}
      {ready && (
        <small>
          可读消息 {messages.length} 条{preview.truncated || row.partial ? " · 仅有部分记录可读" : ""}
        </small>
      )}
      <div className="homecli-history-transcript">
        {messages.map(({ role, text, at }, index) =>
          expanded || index === first || index >= messages.length - 3 ? (
            <div key={index} data-testid="transcript-message" data-role={role}>
              <strong>
                {index === first ? "首条可读指令" : role === "user" ? "你" : role === "tool" ? "工具回执" : "助手"}
              </strong>
              {at && <time dateTime={at}>{formatVaultInstant(at, zone)}</time>}
              <div>{text}</div>
              <CopyFeedbackButton
                rowAction="always"
                label={index === first ? "复制首条指令" : "复制消息"}
                value={text}
                errorMessage="复制失败"
                writeText={host()?.copyText}
              />
            </div>
          ) : null,
        )}
      </div>
      {messages.length > 3 && (
        <Button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起对话" : "展开可读对话"}
        </Button>
      )}
      {ready && (
        <Disclosure label="查看原始记录">
          <pre>{JSON.stringify(preview, null, 2)}</pre>
        </Disclosure>
      )}
      {local?.possiblyActive && <p role="status">可能正在运行，请先核对全部会话。</p>}
      {!local && <p role="status">目标机未提供活动状态，请先核对全部会话。已运行的会话应定位到原终端。</p>}
      {row.provider === "pi" && <small>Pi 由宿主核对原生来源文件。</small>}
      <div className="homecli-history-actions">
        {local?.active ? (
          <Button data-testid="history-locate" disabled={busy || !ready} onClick={locate}>
            前往会话
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              data-testid="history-resume"
              aria-describedby={local?.resumeBlocked ? resumeReason : undefined}
              disabled={disabled || local?.canResume === false}
              onClick={() => launch("resume")}
            >
              在原目录恢复
            </Button>
            {row.provider !== "agy" && (
              <Button
                data-testid="history-fork"
                aria-describedby={local?.forkBlocked ? forkReason : undefined}
                disabled={disabled || local?.canFork === false}
                onClick={() => launch("fork")}
              >
                分支为新会话
              </Button>
            )}
          </>
        )}
      </div>
      {local?.resumeBlocked && <small id={resumeReason}>{local.resumeBlocked}</small>}
      {local?.forkBlocked && row.provider !== "agy" && local.forkBlocked !== local.resumeBlocked && (
        <small id={forkReason}>{local.forkBlocked}</small>
      )}
    </div>
  );
}
