import { app, type BrowserWindow, dialog, ipcMain } from "electron";
import {
  exitSaveMessage,
  isExitSaveOutcome,
  type ExitPhase,
  type ExitSaveOutcome,
  type ExitSaveSummary,
} from "../exit-ipc.js";
import type { installWindowChrome } from "./window-chrome.js";
import { windowErrorPage } from "./window-error-page.js";

export const APP_ORIGIN = "huhu-app://workbench";
const recoveryPages = new WeakMap<BrowserWindow, string>();
const workbenchAddresses = new WeakMap<BrowserWindow, string>();
const retryingRecovery = new WeakSet<BrowserWindow>();
const showingRecovery = (win: BrowserWindow) =>
  !win.isDestroyed() && recoveryPages.get(win) === win.webContents.getURL();
// Keep the close guard during the transition to/from the independent document.
// Only a successful, trusted workbench navigation releases this marker.
export const recoveringWindow = (win: BrowserWindow) => !win.isDestroyed() && recoveryPages.has(win);
/** 完整来源匹配：`huhu-app://workbench` 本身或其路径，开发服务器同理（不接受仅前缀相同的其他主机/端口）。 */
export function isTrustedUrl(url: string | undefined): boolean {
  if (!url) return false;
  const origins = [APP_ORIGIN, process.env["ELECTRON_RENDERER_URL"]?.replace(/\/$/, "")].filter((o): o is string =>
    Boolean(o),
  );
  return origins.some(
    (o) => url === o || url.startsWith(`${o}/`) || url.startsWith(`${o}?`) || url.startsWith(`${o}#`),
  );
}

export function assertTrusted(url: string | undefined): void {
  if (!isTrustedUrl(url)) throw new Error("untrusted sender");
}

type FlushResult = ExitSaveOutcome | "failed" | "timeout" | "stay" | "unavailable";
let flushRequestId = 0;

interface WindowExit {
  decision: Promise<boolean>;
  signal: AbortSignal;
  readonly saved: ExitSaveSummary | undefined;
  release(): void;
}

/** 检查与许可均绑定当前主文档，直到关窗或整轮取消。 */
function requestWindowExit(win: BrowserWindow) {
  const sender = win.webContents;
  const frame = sender.mainFrame;
  const controller = new AbortController();
  const requestId = ++flushRequestId;
  let release!: () => void;
  const result = new Promise<FlushResult>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let phase: ExitPhase = "checking";
    let receivedProgress = false;
    const finish = (result: FlushResult) => {
      clearTimeout(timer);
      ipcMain.off("huhu:exit-progress", onProgress);
      ipcMain.off("huhu:flushed", onReply);
      resolve(result);
    };
    const matches = (event: Electron.IpcMainEvent, replyId: unknown) =>
      event.sender === sender &&
      !sender.isDestroyed() &&
      event.senderFrame === frame &&
      replyId === requestId &&
      isTrustedUrl(event.senderFrame?.url);
    const setDeadline = () => {
      clearTimeout(timer);
      if (phase !== "waiting")
        timer = setTimeout(
          () => finish(phase === "flushing" ? "timeout" : receivedProgress ? "stay" : "unavailable"),
          3000,
        );
    };
    const onProgress = (event: Electron.IpcMainEvent, replyId: unknown, next: unknown) => {
      if (!matches(event, replyId) || phase === "flushing") return;
      if (next !== "checking" && next !== "waiting" && next !== "flushing") return;
      receivedProgress = true;
      phase = next;
      setDeadline();
    };
    const onReply = (event: Electron.IpcMainEvent, replyId: unknown, reply: unknown) => {
      if (!matches(event, replyId)) return;
      if (reply === "stay") finish("stay");
      if (reply === false) finish(phase === "flushing" ? "failed" : "stay");
      if (phase === "flushing" && isExitSaveOutcome(reply)) finish(reply);
    };
    const onNavigation = ({ isMainFrame, isSameDocument }: Electron.WebContentsDidStartNavigationEventParams) => {
      if (isMainFrame && !isSameDocument) release();
    };
    const invalidate = (result: FlushResult) => {
      if (controller.signal.aborted) return;
      controller.abort();
      finish(result);
      sender.off("did-start-navigation", onNavigation);
      sender.off("render-process-gone", onRendererGone);
      sender.off("destroyed", release);
      if (!sender.isDestroyed() && sender.mainFrame === frame && isTrustedUrl(frame.url)) {
        try {
          sender.send("huhu:exit-release", requestId);
        } catch {
          // 文档可能在发送前退出。
        }
      }
    };
    release = () => invalidate("stay");
    const onRendererGone = () => invalidate("unavailable");
    setDeadline();
    ipcMain.on("huhu:exit-progress", onProgress);
    ipcMain.on("huhu:flushed", onReply);
    sender.on("did-start-navigation", onNavigation);
    sender.once("render-process-gone", onRendererGone);
    sender.once("destroyed", release);
    try {
      if (showingRecovery(win)) finish("unavailable");
      else sender.send("huhu:flush", requestId);
    } catch {
      onRendererGone();
    }
  });
  return { result, signal: controller.signal, release };
}

export function rendererAddress(): string {
  const devOrigin = process.env["ELECTRON_RENDERER_URL"];
  return devOrigin ? new URL("/desktop.html", devOrigin).href : `${APP_ORIGIN}/desktop.html`;
}

async function recoverUnresponsiveWindow(win: BrowserWindow, signal: AbortSignal): Promise<boolean> {
  if (win.isDestroyed()) return false;
  const recovery = showingRecovery(win);
  const document = win.webContents.getURL();
  // A renderer may have already crashed before the close check finished. A
  // still-live attempt must remain cancellable (including app-wide quit).
  const cancellable = !signal.aborted;
  const answer = await dialog.showMessageBox(win, {
    type: "warning",
    title: "无法确认退出",
    message: "工作台没有响应关闭请求",
    detail: recovery
      ? "可重新加载以检查可恢复内容，或在无法确认保存结果的情况下关闭。"
      : "可以保留窗口，或重新加载工作台后再检查未处理的内容。",
    buttons: recovery ? ["保留窗口", "重新加载工作台", "未确认保存，仍关闭"] : ["保留窗口", "重新加载工作台"],
    defaultId: 0,
    cancelId: 0,
    ...(cancellable && { signal }),
  });
  if (win.isDestroyed() || (cancellable && signal.aborted) || win.webContents.getURL() !== document) return false;
  if (answer.response === 1) {
    // Reload means stay, never permission to discard. Even while quitting, a
    // failed explicit reload must recreate the independent recovery document.
    retryingRecovery.add(win);
    try {
      await win.loadURL(workbenchAddresses.get(win) ?? rendererAddress());
    } catch {
      // did-fail-load owns the actual failure page. Keep the window retryable.
    } finally {
      retryingRecovery.delete(win);
    }
    return false;
  }
  return recovery && answer.response === 2 && showingRecovery(win);
}

const exitDecisions = new WeakMap<BrowserWindow, WindowExit>();
export function canCloseWindow(win: BrowserWindow): WindowExit {
  const pending = exitDecisions.get(win);
  if (pending) return pending;
  const request = requestWindowExit(win);
  let saved: ExitSaveSummary | undefined;
  const decision = (async () => {
    const result = await request.result;
    if (result === "unavailable") {
      return recoverUnresponsiveWindow(win, request.signal);
    }
    if (request.signal.aborted || result === "stay") return false;
    if (result === "timeout") console.warn("退出前保存未在 3 秒内回执");
    if (typeof result === "object" && !result.failed) {
      saved = result;
      return true;
    }
    const unconfirmed = result === "timeout";
    const completed = typeof result === "object" ? exitSaveMessage(result) : "";
    const answer = await dialog.showMessageBox(win, {
      type: "warning",
      title: unconfirmed ? "无法确认退出前的保存结果" : "退出前保存失败",
      message: unconfirmed ? "保存请求没有回执" : "仍有未保存内容",
      detail: unconfirmed
        ? "可以保留窗口，核对文档后重试保存。"
        : `${completed}${completed ? "\n" : ""}可以保留窗口并重试保存，或放弃未保存内容并退出。`,
      buttons: ["保留窗口", unconfirmed ? "未确认保存，仍退出" : "放弃并退出"],
      defaultId: 0,
      cancelId: 0,
      signal: request.signal,
    });
    return !request.signal.aborted && answer.response === 1;
  })().catch((error: unknown) => {
    console.error("退出前确认失败", error);
    return false;
  });
  const exit: WindowExit = {
    decision,
    signal: request.signal,
    get saved() {
      return saved;
    },
    release: () => {
      if (exitDecisions.get(win) === exit) exitDecisions.delete(win);
      request.release();
    },
  };
  exitDecisions.set(win, exit);
  return exit;
}

export function installWindowRecovery(
  win: BrowserWindow,
  address: string,
  chrome: ReturnType<typeof installWindowChrome>,
  exitState: () => { flushedForQuit: boolean; quitting: boolean },
) {
  workbenchAddresses.set(win, address);
  let workbenchDocument = false;
  const rememberWorkbenchAddress = (url: string) => {
    if (!chrome.trustedDocument(url)) return false;
    workbenchAddresses.set(win, url);
    return true;
  };
  win.webContents.on("did-navigate", (_event, url) => {
    workbenchDocument = rememberWorkbenchAddress(url);
    if (workbenchDocument) recoveryPages.delete(win);
  });
  // Desktop deep links are replaced by the real workbench navigation. Read
  // only the current main-document URL; a subframe cannot set the retry target.
  win.webContents.on("did-navigate-in-page", () => rememberWorkbenchAddress(win.webContents.getURL()));
  const showRecovery = (detail: string) => {
    const { flushedForQuit, quitting } = exitState();
    if (win.isDestroyed() || flushedForQuit || (quitting && !retryingRecovery.has(win))) return;
    const recovery = windowErrorPage(
      detail,
      app.getPath("logs"),
      workbenchAddresses.get(win) ?? address,
      chrome.colors(win),
    );
    recoveryPages.set(win, recovery);
    void win.loadURL(recovery).catch(() => undefined);
  };
  // 只为工作台主框架的实际失败显示错误页。新导航取消旧加载时会报告 ERR_ABORTED。
  win.webContents.on("did-fail-load", (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 || !isTrustedUrl(url)) return;
    // For an actual new failed workbench load, remember its trusted target. A
    // repeated recovery retry keeps the exact previously captured target.
    if (!recoveringWindow(win)) rememberWorkbenchAddress(url);
    showRecovery(`${desc} (${code})`);
  });
  win.webContents.on("render-process-gone", (_event, { reason }) => {
    if (reason === "clean-exit" || !workbenchDocument) return;
    rememberWorkbenchAddress(win.webContents.getURL());
    setImmediate(() => {
      if (workbenchDocument && !win.isDestroyed() && win.webContents.isCrashed())
        showRecovery(`工作台进程已退出（${reason}）`);
    });
  });
}
