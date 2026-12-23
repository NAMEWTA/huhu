import { appearanceController } from "@huhu/ui";
import {
  BrowserLogoutContext,
  browserDraftEntries,
  browserSessionLifetime,
  checkpointBrowserDrafts,
  clearBrowserDrafts,
  installBrowserDraftGuard,
  switchBrowserDraftScope,
} from "@huhu/workbench";
import { WorkbenchApp } from "@huhu/workbench-app";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { PreviousDrafts, WebLogin, WebLogout, type LogoutDraftPolicy } from "./session-screen.js";
import {
  browserEndpoint,
  loginWithWebKey,
  logoutBrowserSession,
  takeWebKey,
  WebLoginError,
  type BrowserEndpoint,
} from "./web-host.js";
import { trackWebViewport } from "./viewport.js";
import "./session-screen.css";

export function BrowserRoot({ initial }: { initial: Promise<BrowserEndpoint | null> }) {
  useEffect(() => trackWebViewport(document.getElementById("root")!), []);
  const [loading, setLoading] = useState(true);
  const [endpoint, setEndpoint] = useState<BrowserEndpoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [keyRejected, setKeyRejected] = useState(0);
  const [logoutCount, setLogoutCount] = useState<number | null>(null);
  const [discardPrevious, setDiscardPrevious] = useState<(() => void) | undefined>();
  const active = useRef<BrowserEndpoint | null>(null);
  const pending = useRef<AbortController | null>(null);

  const authenticated = useCallback((current: BrowserEndpoint | null) => {
    active.current = current;
    const discard = switchBrowserDraftScope(current);
    setDiscardPrevious(() => discard);
    setEndpoint(current);
    setLoading(false);
    setMessage("");
    setRetryAt(0);
  }, []);
  const loginFailed = useCallback((error: unknown) => {
    setLoading(false);
    setMessage(error instanceof WebLoginError ? error.message : "无法连接工作台，请检查网络后重试。");
    setRetryAt(
      error instanceof WebLoginError && error.retryAfterSeconds ? Date.now() + error.retryAfterSeconds * 1000 : 0,
    );
    if (error instanceof WebLoginError && error.clearKey) setKeyRejected((value) => value + 1);
  }, []);
  const freeze = useCallback((current: BrowserEndpoint, reason: string, policy: LogoutDraftPolicy = "keep") => {
    if (current !== active.current) return;
    active.current = null;
    flushSync(() => {
      try {
        // Capture edits made while the logout request was in flight, before abort tears down editors.
        checkpointBrowserDrafts();
        if (policy === "export") {
          const url = URL.createObjectURL(
            new Blob([JSON.stringify(browserDraftEntries(current), null, 2)], { type: "application/json" }),
          );
          const link = document.createElement("a");
          link.href = url;
          link.download = "huhu-drafts.json";
          try {
            link.click();
          } finally {
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        }
        if (policy === "clear") clearBrowserDrafts(current);
      } catch {
        reason = "浏览器草稿处理失败，请检查本机存储。";
      } finally {
        switchBrowserDraftScope(null);
        setDiscardPrevious(undefined);
        setEndpoint(null);
        setLogoutCount(null);
        setMessage(reason);
        browserSessionLifetime(current)?.abort();
      }
    });
  }, []);

  const login = useCallback(
    async (key: string) => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      setMessage("");
      try {
        const current = await loginWithWebKey(key, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
        if (!controller.signal.aborted) authenticated(current);
      } catch (error) {
        if (!controller.signal.aborted) loginFailed(error);
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          setBusy(false);
        }
      }
    },
    [authenticated, loginFailed],
  );

  useEffect(() => {
    let current = true;
    void initial.then(
      (result) => {
        if (current) authenticated(result);
      },
      (error: unknown) => {
        if (current) loginFailed(error);
      },
    );
    const switchKey = () => {
      const key = takeWebKey();
      if (key === null) return;
      current = false;
      if (active.current) freeze(active.current, "");
      void login(key);
    };
    window.addEventListener("hashchange", switchKey);
    return () => {
      current = false;
      pending.current?.abort();
      window.removeEventListener("hashchange", switchKey);
    };
  }, [initial, authenticated, freeze, login, loginFailed]);

  const verify = useCallback(() => {
    const previous = active.current;
    if (!previous) return;
    void browserEndpoint().then(
      (current) => {
        if (
          !current ||
          current.host.generation !== previous.host.generation ||
          current.host.sessionId !== previous.host.sessionId ||
          current.vaultInstance !== previous.vaultInstance
        )
          freeze(previous, "浏览器会话已失效。未保存的草稿保留在此浏览器，请使用原网页访问密钥重新登录。");
      },
      () => {
        /* Keep this editor mounted while the network is unavailable. */
      },
    );
  }, [freeze]);
  const reconnect = useCallback(
    (state: "connected" | "reconnecting") => {
      if (state === "reconnecting") verify();
    },
    [verify],
  );
  useEffect(() => {
    if (!endpoint) return;
    const cleanup = installBrowserDraftGuard();
    const lifetime = browserSessionLifetime(endpoint)!;
    const ended = () => {
      freeze(endpoint, "浏览器会话已失效，请使用原网页访问密钥重新登录。");
    };
    const visible = () => {
      if (document.visibilityState === "visible") verify();
    };
    lifetime.signal.addEventListener("abort", ended);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", verify);
    return () => {
      cleanup();
      lifetime.signal.removeEventListener("abort", ended);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", verify);
    };
  }, [endpoint, freeze, verify]);

  function openLogout() {
    if (!endpoint) return;
    checkpointBrowserDrafts();
    setMessage("");
    setLogoutCount(browserDraftEntries(endpoint).length);
  }
  async function logout(policy: LogoutDraftPolicy) {
    if (!endpoint || busy) return;
    setBusy(true);
    try {
      checkpointBrowserDrafts();
      await logoutBrowserSession(AbortSignal.timeout(10_000));
      freeze(endpoint, "", policy);
    } catch {
      setMessage("未能确认退出，请检查网络后重试。");
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <div className="shell-workbench-loading" role="status">
        <span className="hu-skeleton" />
        正在连接工作台
      </div>
    );
  if (!endpoint)
    return <WebLogin busy={busy} message={message} retryAt={retryAt} keyRejected={keyRejected} login={login} />;
  return (
    <BrowserLogoutContext.Provider value={openLogout}>
      <WorkbenchApp key={endpoint.host.sessionId} endpoint={endpoint} state="ready" browser onConnection={reconnect} />
      <PreviousDrafts
        open={Boolean(discardPrevious)}
        keep={() => setDiscardPrevious(undefined)}
        discard={() => {
          discardPrevious?.();
          setDiscardPrevious(undefined);
        }}
      />
      <WebLogout count={logoutCount} busy={busy} error={message} close={() => setLogoutCount(null)} logout={logout} />
    </BrowserLogoutContext.Provider>
  );
}

function startWorkbench() {
  const key = takeWebKey();
  const signal = AbortSignal.timeout(10_000);
  const initial = key === null ? browserEndpoint(signal) : loginWithWebKey(key, signal);
  appearanceController().refresh();
  createRoot(document.getElementById("root")!).render(<BrowserRoot initial={initial} />);
}

if (document.getElementById("root")) startWorkbench();
