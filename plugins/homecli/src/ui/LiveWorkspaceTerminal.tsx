import { createRequestId, host, terminalToken, useEngine } from "@huhu/workbench";
import { Badge, Button, IconButton, MobileTerminalControls, TerminalView, type TerminalConnectionState, type TerminalControl, type TerminalInput } from "@huhu/ui";
import type { EngineEndpoint } from "@huhu/workbench";
import { ArrowLeft, Folder, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { agentActivity, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { SessionMarker } from "./SessionMarker.js";
import { AgentIcon } from "./AgentIcon.js";
import { ActiveResult, useViewedResult } from "./AgentResults.js";
import { WorkbenchMenu } from "./WorkbenchMenu.js";
import { terminalDisplay, useTerminalPreferences } from "./TerminalPreferences.js";

export type LiveTerminalSelection = {
  agent: WorkbenchAgent;
  owner: { id: string; name: string; root: string | null };
  derivedId?: string | undefined;
  request: string;
  coreId: string | null;
  connection: string;
  sessionId?: string | undefined;
  resolvingLayout?: boolean | undefined;
  fromSpace?: boolean | undefined;
  retainNavigationFocus?: boolean;
  error?: string | undefined;
};

/** Only the desktop may resolve an external process. The preview never selects a Space or edits its layout. */
export function AgentPreviewTerminal({ agent, coreId, acknowledge, onClose }: { agent: WorkbenchAgent; coreId: string; acknowledge(id: string, completedAt: number): void; onClose(): void }) {
  const engine = useEngine();
  const [request, retry] = useState(() => createRequestId());
  const [result, setResult] = useState<{ sessionId?: string; error?: string }>({});
  useEffect(() => {
    const controller = new AbortController();
    void engine.call<{ sessionId: string }>("homecli.sessions.attach", { agentId: agent.id }, { signal: controller.signal }).then(
      (value) => {
        if (!controller.signal.aborted) setResult(value);
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => controller.abort();
  }, [engine, agent.id, request]);
  return (
    <ActiveResult.Provider value={result.sessionId ? { agent, sessionId: result.sessionId, acknowledge } : null}>
      <div className="homecli-agent-preview" data-agent-id={agent.id}>
        <LiveWorkspaceTerminal
          key={request}
          selection={{ agent, owner: { id: agent.spaceId ?? agent.id, name: agent.title, root: agent.cwd ?? null }, request, coreId, connection: request, ...result }}
          visible
          endpoint={engine.endpoint}
          ended={false}
          showSpaceHeading={false}
          onClose={onClose}
          onReconnect={() => {
            setResult({});
            retry(createRequestId());
          }}
        />
      </div>
    </ActiveResult.Provider>
  );
}

export function LiveWorkspaceTerminal({
  selection,
  visible,
  showSpaceHeading = true,
  endpoint,
  ended,
  offline = false,
  invalid = false,
  currentAddress,
  activity,
  onSave,
  onAssign,
  onBack,
  onClose,
  onReconnect,
  onInterrupt,
  onTerminate,
}: {
  selection: LiveTerminalSelection;
  visible: boolean;
  showSpaceHeading?: boolean;
  endpoint: EngineEndpoint;
  ended: boolean;
  offline?: boolean;
  invalid?: boolean;
  currentAddress?: string | null | undefined;
  activity?: WorkbenchAgent["activity"] | undefined;
  onSave?: (() => void) | undefined;
  onAssign?: ((element: HTMLElement) => void) | undefined;
  onBack?: (() => void) | undefined;
  onClose(): void;
  onReconnect(): void;
  onInterrupt?: ((controlId: string) => void) | undefined;
  onTerminate?: ((controlId: string, trigger: HTMLElement) => void) | undefined;
}) {
  const [state, setState] = useState<TerminalConnectionState>("connecting");
  const [control, setControl] = useState<TerminalControl>();
  const [input, setInput] = useState<TerminalInput>();
  const onTerminalInput = useCallback((next: TerminalInput | undefined) => setInput(() => next), []);
  useEffect(() => {
    if (!offline && !invalid && !ended) return;
    setControl(undefined);
    setState("connecting");
  }, [offline, invalid, ended]);
  const heading = useRef<HTMLElement>(null);
  const preferences = useTerminalPreferences();
  const display = useMemo(() => terminalDisplay(preferences), [preferences]);
  const { agent, owner, sessionId, request, error } = selection;
  const terminalLabel = `${agent.address ?? agent.title} 终端`;
  const finished = ended || state === "ended";
  const disconnected = !finished && !invalid && (offline || state === "lost" || !!error);
  useViewedResult(sessionId, visible && state === "open" && !finished && !disconnected && !invalid);
  const label = invalid ? "原进程已失效" : finished ? "进程已退出" : disconnected ? "待核对" : state !== "open" ? "正在附着" : control?.canInput ? "已附着 · 可交互输入" : "已附着";
  return (
    <>
      <header className="homecli-live-heading">
        {showSpaceHeading && (
          <div>
            <h2>{owner.name}</h2>
            <div className="homecli-live-location">
              <Badge>{agent.machine ?? "本机"}</Badge>
              <code>{owner.root ?? "工作目录待确认"}</code>
            </div>
          </div>
        )}
        <div className="homecli-live-actions">
          <span role="status">
            <Badge tone={state === "open" && !finished && !disconnected && !invalid ? "success" : disconnected ? "warning" : "neutral"}>{label}</Badge>
          </span>
          {onBack && (
            <Button icon={ArrowLeft} onClick={onBack}>
              返回目录列表
            </Button>
          )}
          {onAssign && !finished && !disconnected && !invalid && (
            <Button icon={Folder} onClick={(event) => onAssign(event.currentTarget)}>
              归入 Space
            </Button>
          )}
          {onSave && (
            <Button disabled={offline || invalid} onClick={onSave}>
              保存为常用 Space
            </Button>
          )}
          <IconButton icon={X} label="关闭视图（仅断开附着）" onClick={onClose} />
        </div>
      </header>
      <section className="homecli-live-terminal" aria-label="当前终端" data-testid="homecli-live-terminal">
        <header ref={heading} className="homecli-live-terminal-heading">
          <AgentIcon id={agent.provider} name={agent.title} size={14} />
          <strong>{agent.title}</strong>
          <SessionMarker activity={finished || invalid ? "ended" : disconnected ? "unknown" : (activity ?? agentActivity(agent))} text />
          <span className="homecli-live-address">{currentAddress ?? agent.address}</span>
          {agent.external && <Badge>外部</Badge>}
          {state === "open" && !finished && !disconnected && !invalid && control?.canInput && onInterrupt && onTerminate && (
            <WorkbenchMenu label="分栏更多操作" testId="live-terminal-menu">
              {(close) => (
                <>
                  <Button role="menuitem" tabIndex={-1} variant="ghost" onClick={() => close(() => onInterrupt(control.id))}>
                    中断当前命令
                  </Button>
                  <Button
                    role="menuitem"
                    tabIndex={-1}
                    variant="ghost"
                    onClick={() => {
                      const anchor = heading.current?.querySelector<HTMLElement>('[data-testid="live-terminal-menu"]');
                      close(() => {
                        if (anchor) onTerminate(control.id, anchor);
                      });
                    }}
                  >
                    终止进程…
                  </Button>
                </>
              )}
            </WorkbenchMenu>
          )}
        </header>
        {finished || (disconnected && (!offline || !sessionId)) || invalid ? (
          <div className="homecli-live-notice hu-callout">
            <span>{invalid ? "原进程已失效。请从会话列表打开新的进程。" : finished ? `终端已结束，可关闭${selection.derivedId ? "或保存此目录为 Space" : ""}。` : (error ?? `与 ${agent.machine ?? "本机"} 的连接已中断。`)}</span>
            {disconnected && !offline && <Button onClick={onReconnect}>重新附着</Button>}
          </div>
        ) : null}
        {sessionId && input && control?.canInput && state === "open" && visible && !finished && !disconnected && !invalid && (
          <MobileTerminalControls key={sessionId} input={input} target={terminalLabel} host={new URL(endpoint.baseUrl, window.location.href).host} />
        )}
        {sessionId && !invalid && (
          <TerminalView
            writeClipboard={host()?.copyText}
            baseUrl={endpoint.baseUrl}
            token={terminalToken(endpoint)}
            sessionId={sessionId}
            visible={visible && !finished}
            paused={offline}
            ariaLabel={terminalLabel}
            displayOptions={display}
            {...(!selection.retainNavigationFocus && { focusRequest: request })}
            onConnectionStateChange={setState}
            onTerminalControl={setControl}
            onTerminalInput={onTerminalInput}
          />
        )}
      </section>
    </>
  );
}
