import { Button, IconButton, PageHead } from "@huhu/ui";
import { type PrepareTerminalHandoff, type TerminalInput, type TerminalViewProps } from "@huhu/ui/terminal";
import { terminalToken, host, randomUuidV4, useEngine } from "@huhu/workbench";
import { ExternalLink } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { SshTerminalWindowHost, SshTerminalWindowTarget } from "../shared/terminal-window.js";
import { SshTerminal } from "./SshTerminal.js";

export const terminalHost = () => host() as (SshTerminalWindowHost & ReturnType<typeof host>) | undefined;

export function MovableSshTerminal({
  name,
  visible = true,
  disabled = false,
  toolbar,
  ...props
}: TerminalViewProps & {
  name: string;
  visible?: boolean;
  disabled?: boolean;
  toolbar?: (move: ReactNode, input: TerminalInput | undefined) => ReactNode;
}) {
  const engine = useEngine();
  const open = terminalHost()?.openSshTerminalWindow;
  const [prepare, setPrepare] = useState<PrepareTerminalHandoff>();
  const [input, setInput] = useState<TerminalInput>();
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");

  async function move() {
    if (!prepare || !open || moving || !visible) return;
    setMoving(true);
    setError("");
    try {
      const handoffId = randomUuidV4();
      if (!(await prepare(handoffId))) throw new Error("原终端未能授权输入交接，请重试。");
      await open({ vaultId: engine.vaultId, shellId: props.sessionId, name, handoffId });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法打开新的 SSH 终端窗口。");
    } finally {
      setMoving(false);
    }
  }

  const moveLabel = "将终端移至新窗口";
  const moveIcon = visible ? (
    open ? (
      <IconButton
        icon={ExternalLink}
        label={moveLabel}
        disabled={!prepare || moving || props.observe || disabled}
        onClick={() => void move()}
      />
    ) : (
      <IconButton icon={ExternalLink} label="Web 端暂不支持将终端移至新窗口。" disabled />
    )
  ) : null;
  return (
    <div className="ssh-movable-terminal">
      {toolbar?.(moveIcon, input)}
      {!toolbar && visible && (
        <div className="ssh-workspace-controls">
          {open ? (
            <Button
              type="button"
              disabled={!prepare || moving || props.observe || disabled}
              onClick={() => void move()}
            >
              {moveLabel}
            </Button>
          ) : (
            <small>Web 端暂不支持将终端移至新窗口。</small>
          )}
        </div>
      )}
      {error && visible && <p role="alert">{error}</p>}
      <SshTerminal
        {...props}
        visible={visible}
        {...(toolbar && {
          onTerminalInput: (next: TerminalInput | undefined) => {
            setInput(() => next);
            props.onTerminalInput?.(next);
          },
        })}
        {...(open && {
          onTerminalHandoff: (next) => {
            setPrepare(() => next);
            props.onTerminalHandoff?.(next);
          },
        })}
      />
    </div>
  );
}

export function SshTerminalWindow({ target }: { target: SshTerminalWindowTarget }) {
  const { endpoint } = useEngine();
  const [ready, setReady] = useState(false);
  return (
    <main
      className="ssh-movable-terminal ssh-terminal-native-window"
      data-testid="ssh-terminal-window"
      data-shell-id={target.shellId}
    >
      <PageHead title={target.name} />
      <SshTerminal
        sessionId={target.shellId}
        baseUrl={endpoint.baseUrl}
        token={terminalToken(endpoint)}
        ariaLabel={`${target.name} 终端`}
        attachWhenHidden
        visible={ready}
        focusRequest={target.handoffId}
        handoffId={target.handoffId}
        onHandoffControl={() =>
          void terminalHost()
            ?.readySshTerminalWindow(target.handoffId)
            .then(() => setReady(true))
            .catch(() => undefined)
        }
      />
    </main>
  );
}
