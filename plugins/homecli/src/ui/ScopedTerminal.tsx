import { Button, ContextMenu, readClipboardText, useTextCopy } from "@huhu/ui";
import {
  MobileTerminalControls,
  TerminalView,
  type TerminalControl,
  type TerminalInput,
  type TerminalViewProps,
} from "@huhu/ui/terminal";
import { host, useEngine } from "@huhu/workbench";
import { terminalDisplay, useTerminalPreferences } from "./TerminalPreferences.js";
import { useViewedResult } from "./AgentResults.js";
import { useCallback, useMemo, useRef, useState } from "react";

export type TerminalWorkspace = { id: string; revision: number };

export function quoteTerminalPath(path: string, shell: "posix" | "powershell") {
  if (!path || /\p{Cc}/u.test(path)) return undefined;
  return "'" + path.replaceAll("'", shell === "powershell" ? "''" : "'\\''") + "' ";
}

function encoded(bytes: Uint8Array) {
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8192)
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  return btoa(chunks.join(""));
}

export function ScopedTerminal({
  workspace,
  mobileControls = true,
  onConnectionStateChange,
  ...props
}: TerminalViewProps & { workspace?: TerminalWorkspace | undefined; mobileControls?: boolean }) {
  const writeClipboard = host()?.copyText;
  const [connected, setConnected] = useState<string>();
  useViewedResult(props.sessionId, connected === props.sessionId && props.visible !== false && !props.paused);
  const connectionChanged: TerminalViewProps["onConnectionStateChange"] = (state) => {
    setConnected(state === "open" ? props.sessionId : undefined);
    onConnectionStateChange?.(state);
  };
  const view = { ...props, writeClipboard, onConnectionStateChange: connectionChanged };
  return workspace ? (
    <ControlledScopedTerminal key={props.sessionId} workspace={workspace} mobileControls={mobileControls} {...view} />
  ) : (
    <TerminalView {...view} />
  );
}

function ControlledScopedTerminal({
  workspace,
  mobileControls,
  onTerminalControl,
  onTerminalInput,
  ...props
}: TerminalViewProps & { workspace: TerminalWorkspace; mobileControls: boolean }) {
  const engine = useEngine();
  const preferences = useTerminalPreferences();
  const display = useMemo(
    () => ({ ...terminalDisplay(preferences), ...props.displayOptions }),
    [preferences, props.displayOptions],
  );
  const input = useRef<TerminalInput | undefined>(undefined);
  const [mobileInput, setMobileInput] = useState<TerminalInput>();
  const originalInput = useRef(onTerminalInput);
  originalInput.current = onTerminalInput;
  const control = useRef<TerminalControl | undefined>(undefined);
  const [feedback, setFeedback] = useState<string>();
  const [pasteFocus, setPasteFocus] = useState(0);
  const clipboard = useTextCopy(props.writeClipboard);
  const busy = useRef(false);
  const surface = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; point: { x: number; y: number }; selection: string }>();
  const [menuOpen, setMenuOpen] = useState(false);
  const setInput = useCallback((next: TerminalInput | undefined) => {
    input.current = next;
    setMobileInput(() => next);
    originalInput.current?.(next);
  }, []);

  async function receive(files: File[]) {
    if (busy.current) return;
    const authority = control.current;
    const send = input.current;
    if (!authority?.canInput || !send) {
      setFeedback("当前终端处于观察模式。");
      return;
    }
    busy.current = true;
    const paths: string[] = [];
    const failures: string[] = [];
    for (const file of files.slice(0, 8)) {
      if (control.current?.id !== authority.id || input.current !== send) break;
      try {
        if (file.size > 3 * 1024 * 1024) throw new Error("文件超过 3 MiB");
        const result = await engine.call<{ path: string; shell: "posix" | "powershell" }>(
          "homecli.workspaces.local.terminalFile",
          {
            spaceId: workspace.id,
            spaceRevision: workspace.revision,
            sessionId: props.sessionId,
            controlId: authority.id,
            name: file.name || "clipboard.png",
            data: encoded(new Uint8Array(await file.arrayBuffer())),
          },
          { write: true },
        );
        const path = quoteTerminalPath(result.path, result.shell);
        if (!path) throw new Error("目标路径包含控制字符");
        paths.push(path);
      } catch (cause) {
        failures.push(`${file.name || "剪贴板"} · ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }
    busy.current = false;
    const sent =
      paths.length > 0 &&
      control.current?.id === authority.id &&
      input.current === send &&
      send(paths.join(""), false) === "sent";
    setFeedback(
      [
        sent ? `已插入 ${paths.length} 个目标路径` : paths.length ? "文件已送达，原终端当前无法输入。" : "",
        ...failures,
        ...(files.length > 8 ? ["每次最多处理 8 个文件。"] : []),
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }

  return (
    <div
      className="homecli-scoped-terminal"
      ref={surface}
      tabIndex={-1}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        const directory = [...event.dataTransfer.items].some((item) => item.webkitGetAsEntry?.()?.isDirectory);
        if (directory) setFeedback("请拖入文件。暂不支持复制目录。");
        else void receive([...event.dataTransfer.files]);
      }}
      onPasteCapture={(event) => {
        if (!event.clipboardData.files.length || event.clipboardData.getData("text/plain")) return;
        event.preventDefault();
        event.stopPropagation();
        void receive([...event.clipboardData.files]);
      }}
    >
      {mobileControls &&
        mobileInput &&
        control.current?.canInput &&
        props.visible !== false &&
        !props.paused &&
        !props.observe && (
          <MobileTerminalControls
            key={props.sessionId}
            input={mobileInput}
            target={props.ariaLabel}
            host={new URL(props.baseUrl, window.location.href).host}
          />
        )}
      <TerminalView
        {...props}
        {...(pasteFocus > 0 && { focusRequest: JSON.stringify([props.focusRequest, pasteFocus]) })}
        displayOptions={display}
        {...(preferences.bell && { onBell: () => setFeedback("终端响铃") })}
        referenceLinks
        onContextRequest={({ x, y, selection }) => {
          const anchor =
            surface.current?.querySelector<HTMLTextAreaElement>("textarea.xterm-helper-textarea") ?? surface.current;
          if (!anchor) return;
          setMenu({ anchor, point: { x, y }, selection });
          setMenuOpen(true);
        }}
        onTerminalInput={setInput}
        onTerminalControl={(next) => {
          control.current = next;
          if (!next?.canInput) setMobileInput(undefined);
          onTerminalControl?.(next);
        }}
      />
      {menu && (
        <ContextMenu
          anchor={menu.anchor}
          point={menu.point}
          open={menuOpen && props.visible !== false && !props.paused}
          onOpenChange={setMenuOpen}
          onClosed={() => setMenu(undefined)}
          aria-label="终端操作"
        >
          <Button
            variant="ghost"
            role="menuitem"
            tabIndex={-1}
            disabled={!menu.selection}
            onClick={() => {
              void clipboard
                .copy(menu.selection)
                .then((result) => setFeedback(result === "copied" ? "已复制选区。" : undefined));
              setMenuOpen(false);
            }}
          >
            复制选区
          </Button>
          <Button
            variant="ghost"
            role="menuitem"
            tabIndex={-1}
            disabled={!control.current?.canInput}
            onClick={() => {
              const original = input.current;
              setMenuOpen(false);
              void readClipboardText().then((result) => {
                if (result.status !== "read") {
                  setFeedback(
                    result.status === "denied"
                      ? "剪贴板访问被拒绝，请使用终端的系统粘贴快捷键。"
                      : "当前页面无法读取剪贴板，请使用终端的系统粘贴快捷键。",
                  );
                  setPasteFocus((value) => value + 1);
                } else if (original !== input.current || original?.(result.text, false) !== "sent")
                  setFeedback("粘贴未送达。");
              });
            }}
          >
            粘贴文本
          </Button>
        </ContextMenu>
      )}
      {feedback && (
        <p className="homecli-terminal-transfer-status" role="status">
          {feedback}
        </p>
      )}
      {clipboard.dialog}
    </div>
  );
}
