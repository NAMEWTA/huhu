import { contextBridge, ipcRenderer } from "electron";
import type { DesktopDraftAttachmentHost } from "@huhu/plugin-mail/desktop-attachments";
import type { AppMenuAction, AppMenuHost, WindowChromeHost, WindowChromeState } from "@huhu/workbench";
import type { PrepareExit, ReleaseExit } from "../exit-ipc.js";
import {
  WINDOW_CHROME_CHANGED,
  WINDOW_CHROME_COLORS,
  WINDOW_CHROME_HEIGHT,
  WINDOW_CHROME_STATE,
  windowChromeFallback,
} from "../window-chrome-ipc.js";

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  electron: string;
  chrome: string;
  node: string;
}

type EngineState = "starting" | "ready" | "stopped" | "crashed";

const huhuHost = {
  ...(process.isMainFrame && location.protocol !== "data:"
    ? {
        windowChrome: {
          platform: process.platform,
          height: WINDOW_CHROME_HEIGHT,
          fallback: windowChromeFallback(process.platform),
          state: () => ipcRenderer.invoke(WINDOW_CHROME_STATE),
          setColors: (colors) => ipcRenderer.invoke(WINDOW_CHROME_COLORS, colors),
          onChange(callback) {
            const listener = (_event: unknown, state: WindowChromeState) => callback(state);
            ipcRenderer.on(WINDOW_CHROME_CHANGED, listener);
            return () => ipcRenderer.off(WINDOW_CHROME_CHANGED, listener);
          },
        } satisfies WindowChromeHost,
      }
    : {}),
  appMenu: {
    button: process.platform !== "darwin",
    open: (x, y) => ipcRenderer.invoke("huhu:app-menu-open", x, y),
    update: (workspace, documentVisible, writable) =>
      ipcRenderer.invoke("huhu:app-menu-context", workspace, documentVisible, writable),
    document: (id) => ipcRenderer.invoke("huhu:app-menu-document", id),
    onAction(callback) {
      const listener = (_event: unknown, action: AppMenuAction) => callback(action);
      ipcRenderer.on("huhu:app-menu-action", listener);
      return () => ipcRenderer.off("huhu:app-menu-action", listener);
    },
  } satisfies AppMenuHost,
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke("huhu:appInfo"),
  engine: (): Promise<import("@huhu/contracts").DesktopWorkbenchEndpoint> => ipcRenderer.invoke("huhu:engine"),
  engineState: (): Promise<EngineState> => ipcRenderer.invoke("huhu:engineState"),
  revealVault: (): Promise<void> => ipcRenderer.invoke("huhu:revealVault"),
  openVaultFile: (
    rel: string,
    reveal?: boolean,
    vaultId?: string,
  ): Promise<"opened" | "revealed" | "denied" | "missing" | "failed"> =>
    ipcRenderer.invoke("huhu:openVaultFile", rel, reveal === true, vaultId),
  openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke("huhu:openExternal", url),
  openSshFileWindow: (target: import("@huhu/plugin-ssh/shared").SshFileWindowTarget): Promise<void> =>
    ipcRenderer.invoke("huhu:ssh-files:window", target),
  openSshToolWindow: (target: import("@huhu/plugin-ssh/shared").SshToolWindowTarget): Promise<void> =>
    ipcRenderer.invoke("huhu:ssh-tools:window", target),
  openSshTerminalWindow: (target: import("@huhu/plugin-ssh/shared").SshTerminalWindowTarget): Promise<void> =>
    ipcRenderer.invoke("huhu:ssh-terminal:window", target),
  readySshTerminalWindow: (handoffId: string): Promise<void> =>
    ipcRenderer.invoke("huhu:ssh-terminal:ready", handoffId),
  openSshWorkspaceWindow: (
    target: import("@huhu/plugin-ssh/shared").SshWorkspaceWindowTarget,
  ): Promise<string | undefined> => ipcRenderer.invoke("huhu:ssh-terminal:window", target),
  onSshWorkspaceDetached: (callback: (handoffId: string) => void): (() => void) => {
    const channel = "huhu:ssh-workspace:detached";
    const listener = (_event: Electron.IpcRendererEvent, id: string) => callback(id);
    ipcRenderer.on(channel, listener);
    return () => {
      ipcRenderer.removeListener(channel, listener);
    };
  },
  returnSshWorkspaceWindow: (handoffId: string, paneId: string): Promise<void> =>
    ipcRenderer.invoke("huhu:ssh-workspace:return", handoffId, paneId),
  sshExternalEditor: {
    open: (name, text) => ipcRenderer.invoke("huhu:ssh-external-editor:open", name, text),
    read: (id) => ipcRenderer.invoke("huhu:ssh-external-editor:read", id),
    release: (id) => ipcRenderer.invoke("huhu:ssh-external-editor:release", id),
  } satisfies import("@huhu/plugin-ssh/shared").SshExternalEditorHost,
  externalLinkPreview: (url: string): Promise<unknown> => ipcRenderer.invoke("huhu:externalLinkPreview", url),
  /** HTML 预览：为 Vault 内的文件签发一次一页的预览 URL（主进程校验路径）；标签关闭 / 换文件时撤销。 */
  previewGrant: (rel: string): Promise<{ ok: true; url: string; nonce: string } | { ok: false; reason: string }> =>
    ipcRenderer.invoke("huhu:previewGrant", rel),
  previewRevoke: (nonce: string): Promise<void> => ipcRenderer.invoke("huhu:previewRevoke", nonce),
  onPreviewBlocked: (cb: (e: { nonce: string; count: number }) => void): (() => void) => {
    const handler = (_e: unknown, p: { nonce: string; count: number }) => cb(p);
    ipcRenderer.on("huhu:previewBlocked", handler);
    return () => ipcRenderer.removeListener("huhu:previewBlocked", handler);
  },
  pickSavePath: (defaultName: string): Promise<string | null> => ipcRenderer.invoke("huhu:pickSavePath", defaultName),
  pickOpenPath: (kind: "zip" | "directory" | "file"): Promise<string | null> =>
    ipcRenderer.invoke("huhu:pickOpenPath", kind),
  mailDraftAttachments: {
    selectAndAdd: (input) => ipcRenderer.invoke("huhu:mail-draft-attachment:select", input),
    cancel: (operationId) => ipcRenderer.invoke("huhu:mail-draft-attachment:cancel", operationId),
  } satisfies DesktopDraftAttachmentHost,
  vault: {
    state: (): Promise<unknown> => ipcRenderer.invoke("huhu:vault:state"),
    open: (target: string, opts?: { kind?: "open" | "new"; readOnly?: boolean }): Promise<unknown> =>
      ipcRenderer.invoke("huhu:vault:open", target, opts),
    managedDemo: (expected: string, create: boolean): Promise<unknown> =>
      ipcRenderer.invoke("huhu:vault:managed-demo", expected, create),
    reserveDemo: (source: string, target: string): Promise<string> =>
      ipcRenderer.invoke("huhu:vault:reserve-demo", source, target),
    finishDemo: (archive: string, copyId?: string): Promise<unknown> =>
      ipcRenderer.invoke("huhu:vault:finish-demo", archive, copyId),
    openDemo: (target: string): Promise<unknown> => ipcRenderer.invoke("huhu:vault:demo", target),
    importPackage: (zip: string, target: string): Promise<unknown> =>
      ipcRenderer.invoke("huhu:vault:import", zip, target),
    close: (): Promise<void> => ipcRenderer.invoke("huhu:vault:close"),
  },
  saveTextFile: (name: string, content: string): Promise<boolean> =>
    ipcRenderer.invoke("huhu:saveTextFile", name, content),
  copyText: (value: string, opts?: { clearAfterMs?: number; vaultId?: string }): Promise<void> =>
    ipcRenderer.invoke("huhu:copyText", value, opts?.clearAfterMs, opts?.vaultId),
  cliStatus: (): Promise<unknown> => ipcRenderer.invoke("huhu:cliStatus"),
  cliInstall: (): Promise<unknown> => ipcRenderer.invoke("huhu:cliInstall"),
  cliUninstall: (): Promise<unknown> => ipcRenderer.invoke("huhu:cliUninstall"),
  notices: (): Promise<string> => ipcRenderer.invoke("huhu:notices"),
  restartEngine: (): Promise<void> => ipcRenderer.invoke("huhu:restartEngine"),
  readExitSave: (vaultPath: string): Promise<unknown> => ipcRenderer.invoke("huhu:vault:exit-save", vaultPath),
  acknowledgeExitSave: (vaultPath: string, id: string): Promise<void> =>
    ipcRenderer.invoke("huhu:vault:ack-exit-save", vaultPath, id),
  /** 只传本次退出的 ID 与状态，Electron 事件留在 preload。 */
  onExit: (prepare: PrepareExit, release: ReleaseExit): (() => void) => {
    const onRequest = (_event: unknown, requestId: number) => {
      void Promise.resolve()
        .then(() => prepare(requestId, (phase) => ipcRenderer.send("huhu:exit-progress", requestId, phase)))
        .then(
          (result) => ipcRenderer.send("huhu:flushed", requestId, result),
          () => ipcRenderer.send("huhu:flushed", requestId, false),
        );
    };
    const onRelease = (_event: unknown, requestId: number) => release(requestId);
    ipcRenderer.on("huhu:flush", onRequest);
    ipcRenderer.on("huhu:exit-release", onRelease);
    return () => {
      ipcRenderer.off("huhu:flush", onRequest);
      ipcRenderer.off("huhu:exit-release", onRelease);
    };
  },
  onEngineState: (cb: (s: EngineState) => void): (() => void) => {
    const handler = (_e: unknown, s: EngineState) => cb(s);
    ipcRenderer.on("huhu:engineState", handler);
    return () => ipcRenderer.removeListener("huhu:engineState", handler);
  },
  showAutomationNotification: (notice: unknown, vaultId: string) =>
    ipcRenderer.invoke("huhu:show-automation-notification", notice, vaultId),
  onAutomationNotification: (cb: (notice: unknown) => void) => {
    const listener = (_event: unknown, notice: unknown) => cb(notice);
    ipcRenderer.on("huhu:open-automation-notification", listener);
    return () => ipcRenderer.off("huhu:open-automation-notification", listener);
  },
};

// The independent data: recovery page must not have a callable desktop host
// at all, not merely an unavailable windowChrome member. Keep the ordinary
// document bridge unchanged; the recovery retry is a standard navigation.
if (location.protocol !== "data:") contextBridge.exposeInMainWorld("huhuHost", huhuHost);
