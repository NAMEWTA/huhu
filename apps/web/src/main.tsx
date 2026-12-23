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

function BrowserRoot({ initial }: { initial: Promise<BrowserEndpoint | null> }) {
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
  const exiting = useRef<{ endpoint: BrowserEndpoint; policy: LogoutDraftPolicy } | null>(null);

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
  const freeze = useCallback((current: BrowserEndpoint, reason: string) => {
    if (current !== active.current) return;
    active.current = null;
    browserSessionLifetime(current)?.abort();
    try {
      checkpointBrowserDrafts();
    } finally {
      switchBrowserDraftScope(null);
      setDiscardPrevious(undefined);
      setEndpoint(null);
      setLogoutCount(null);
      setMessage(reason);
    }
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
    if (!previous || exiting.current?.endpoint === previous) return;
    void browserEndpoint().then(
      (current) => {
        if (
          exiting.current?.endpoint !== previous &&
          (!current ||
            current.host.generation !== previous.host.generation ||
            current.host.sessionId !== previous.host.sessionId ||
            current.vaultInstance !== previous.vaultInstance)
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
      if (exiting.current?.endpoint !== endpoint) freeze(endpoint, "浏览器会话已失效，请使用原网页访问密钥重新登录。");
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
      if (policy === "export") {
        const entries = browserDraftEntries(endpoint);
        const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "huhu-drafts.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      await logoutBrowserSession(AbortSignal.timeout(10_000));
      if (policy === "clear") clearBrowserDrafts(endpoint);
      if (active.current !== endpoint) return;
      exiting.current = { endpoint, policy };
      setLogoutCount(null);
    } catch {
      setMessage("未能确认退出，请检查网络后重试。");
    } finally {
      setBusy(false);
    }
  }

  function finishLogout() {
    const result = exiting.current;
    exiting.current = null;
    if (!result || result.endpoint !== active.current) return;
    freeze(result.endpoint, "");
    if (result.policy === "clear") clearBrowserDrafts();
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
      <WebLogout
        count={logoutCount}
        busy={busy}
        error={message}
        close={() => setLogoutCount(null)}
        onClosed={finishLogout}
        logout={logout}
      />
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

startWorkbench();
