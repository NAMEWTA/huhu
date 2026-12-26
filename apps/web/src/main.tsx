import { appearanceController } from "@huhu/ui";
import { deferredUi } from "@huhu/ui/deferred";
import { AccessSkinRetry, startAfterAccessSkin } from "@huhu/workbench-app/access-skin";
import { Button } from "@huhu/ui/controls";
import {
  BrowserLogoutContext,
  browserSessionLifetime,
  checkpointBrowserDrafts,
  sealBrowserDrafts,
  bindBrowserVerifier,
  installBrowserDraftGuard,
  switchBrowserDraftScope,
} from "@huhu/workbench";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { PreviousDrafts, WebConnectionNotice, WebLogin, WebLogout, type LogoutDraftPolicy } from "./session-screen.js";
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

const WorkbenchApp = deferredUi(
  "工作台",
  async () => {
    const [view] = await Promise.all([
      import("@huhu/workbench-app/workbench-surface"),
      import("@huhu/workbench-app/workspace-skin").then((m) => m.installWorkspaceSkin()),
    ]);
    return view.WorkbenchApp;
  },
  <div className="shell-workbench-loading" role="status">
    <span className="hu-skeleton" />
    正在加载工作台…
  </div>,
).component;

type Logout = {
  owner: BrowserEndpoint;
  policy: LogoutDraftPolicy;
  sealed?: ReturnType<typeof sealBrowserDrafts>;
  failedCapture?: boolean;
  confirmed: boolean;
  sending: boolean;
};
function sameSession(a: BrowserEndpoint, b: BrowserEndpoint) {
  return (
    a.baseUrl === b.baseUrl &&
    a.vaultId === b.vaultId &&
    a.vaultInstance === b.vaultInstance &&
    a.host.generation === b.host.generation &&
    a.host.sessionId === b.host.sessionId &&
    a.host.draftScopeId === b.host.draftScopeId
  );
}
function download(entries: ReturnType<typeof sealBrowserDrafts>["entries"]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = "huhu-drafts.json";
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function BrowserRoot({ initial }: { initial: Promise<BrowserEndpoint | null> }) {
  useEffect(() => trackWebViewport(document.getElementById("root")!), []);
  const [loading, setLoading] = useState(true);
  const [endpoint, setEndpoint] = useState<BrowserEndpoint | null>(null);
  const [busy, setBusy] = useState(false);
  const [outage, setOutage] = useState<{ owner: BrowserEndpoint; retry: () => void } | null>(null);
  const [message, setMessage] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [keyRejected, setKeyRejected] = useState(0);
  const [logoutCount, setLogoutCount] = useState<number | "unknown" | null>(null);
  const [discardPrevious, setDiscardPrevious] = useState<(() => void) | undefined>();
  const active = useRef<BrowserEndpoint | null>(null);
  const pending = useRef<AbortController | null>(null);

  const intent = useRef<Logout | null>(null);
  const queuedKey = useRef<string | null>(null);
  const detach = useRef<(() => void) | undefined>(undefined);
  const isolate = useCallback((owner: BrowserEndpoint, reason: string, manual = false) => {
    if (active.current !== owner) return;
    const op = intent.current;
    const exiting = op?.owner === owner;
    let saved = true;
    try {
      const capture = sealBrowserDrafts(owner, checkpointBrowserDrafts);
      if (exiting && op.policy !== "keep") op.sealed = capture;
    } catch {
      // A voluntary sign-in change may be cancelled. Expiry must always isolate the old identity.
      if (manual) return false;
      saved = false;
      if (exiting) op.failedCapture = true;
    }
    if (active.current !== owner) return;
    active.current = null;
    detach.current?.();
    detach.current = undefined;
    switchBrowserDraftScope(null);
    flushSync(() => {
      setOutage(null);
      setDiscardPrevious(undefined);
      setEndpoint(null);
      setLogoutCount(null);
      setMessage(saved ? reason : "未能确认最后输入已保留，请检查本机存储。");
      browserSessionLifetime(owner)?.abort();
    });
    return true;
  }, []);
  const verifyOwner = useCallback(
    async (owner: BrowserEndpoint) => {
      if (active.current !== owner) return "changed" as const;
      try {
        const current = await browserEndpoint();
        if (active.current !== owner) return "changed" as const;
        if (current && sameSession(current, owner)) return "same" as const;
        isolate(owner, "浏览器会话已失效，请使用原网页访问密钥重新登录。");
        return "changed" as const;
      } catch {
        return "offline" as const;
      }
    },
    [isolate],
  );
  const authenticated = useCallback(
    (current: BrowserEndpoint | null) => {
      if (intent.current) return;
      active.current = current;
      const discard = switchBrowserDraftScope(current);
      if (current) {
        // Register before child lifetime listeners can tear down the editor bridge.
        const signal = browserSessionLifetime(current)!.signal;
        const ended = () => isolate(current, "浏览器会话已失效，请使用原网页访问密钥重新登录。");
        signal.addEventListener("abort", ended, { once: true });
        const unbind = bindBrowserVerifier(current, () => verifyOwner(current));
        detach.current = () => {
          signal.removeEventListener("abort", ended);
          unbind();
        };
        if (signal.aborted) {
          setLoading(false);
          ended();
          return;
        }
      }
      setDiscardPrevious(() => discard);
      setEndpoint(current);
      setLoading(false);
      setMessage("");
      setRetryAt(0);
    },
    [isolate, verifyOwner],
  );
  const loginFailed = useCallback((error: unknown) => {
    setLoading(false);
    setMessage(error instanceof WebLoginError ? error.message : "无法连接工作台，请检查网络后重试。");
    setRetryAt(
      error instanceof WebLoginError && error.retryAfterSeconds ? Date.now() + error.retryAfterSeconds * 1000 : 0,
    );
    if (error instanceof WebLoginError && error.clearKey) setKeyRejected((value) => value + 1);
  }, []);
  const login = useCallback(
    async (key: string) => {
      if (intent.current) {
        queuedKey.current = key;
        return;
      }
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
      if (active.current) isolate(active.current, "");
      void login(key);
    };
    window.addEventListener("hashchange", switchKey);
    return () => {
      current = false;
      pending.current?.abort();
      detach.current?.();
      detach.current = undefined;
      if (active.current) switchBrowserDraftScope(null);
      active.current = null;
      intent.current = null;
      queuedKey.current = null;
      window.removeEventListener("hashchange", switchKey);
    };
  }, [initial, authenticated, isolate, login, loginFailed]);

  const verify = useCallback(() => {
    if (active.current) void verifyOwner(active.current);
  }, [verifyOwner]);
  const reconnect = useCallback(
    (state: "connected" | "reconnecting", retry?: () => void) => {
      if (!endpoint || active.current !== endpoint) return;
      if (state === "connected") setOutage(null);
      else {
        if (retry) setOutage({ owner: endpoint, retry });
        verify();
      }
    },
    [endpoint, verify],
  );
  useEffect(() => {
    if (!endpoint) return;
    const cleanup = installBrowserDraftGuard();
    const visible = () => {
      if (document.visibilityState === "visible") verify();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", verify);
    return () => {
      cleanup();
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", verify);
    };
  }, [endpoint, verify]);

  function openLogout() {
    if (!endpoint || endpoint !== active.current || intent.current) return;
    try {
      setLogoutCount(sealBrowserDrafts(endpoint, checkpointBrowserDrafts).entries.length);
      setMessage("");
    } catch {
      setLogoutCount("unknown");
      setMessage("无法读取草稿，请检查本机存储。");
    }
  }
  function finish(op: Logout, notice = "") {
    if (intent.current !== op) return;
    intent.current = null;
    setBusy(false);
    setMessage(notice);
    const key = queuedKey.current;
    queuedKey.current = null;
    if (key !== null) void login(key);
  }
  async function send(op: Logout, retry = false) {
    if (intent.current !== op || op.sending) return;
    op.sending = true;
    setBusy(true);
    setMessage("");
    try {
      if (!op.confirmed) {
        if (retry) {
          const session = await browserEndpoint();
          if (intent.current !== op) return;
          if (session && !sameSession(session, op.owner)) {
            finish(op, "登录身份已变更，已保留此前草稿。");
            return;
          }
        }
        await logoutBrowserSession(AbortSignal.timeout(10_000));
        if (intent.current !== op) return;
        op.confirmed = true;
        isolate(op.owner, "");
      }
      if (op.failedCapture) {
        finish(op, "已退出，无法确认最后输入已保留。未执行清除或导出。");
        return;
      }
      if (op.policy === "export") download(op.sealed!.entries);
      if (op.policy === "clear") op.sealed!.clearUnchanged();
      finish(op);
    } catch {
      if (intent.current !== op) return;
      op.sending = false;
      if (active.current === op.owner) {
        finish(op, "未能确认退出，请检查网络后重试。");
      } else {
        setBusy(false);
        setMessage(op.confirmed ? "已退出，本机草稿处理失败。" : "未能确认退出，草稿仍保留在此浏览器。");
      }
    }
  }
  function logout(policy: LogoutDraftPolicy) {
    if (!endpoint || endpoint !== active.current || intent.current || busy) return;
    const op: Logout = { owner: endpoint, policy, confirmed: false, sending: false };
    intent.current = op;
    try {
      sealBrowserDrafts(endpoint, checkpointBrowserDrafts);
    } catch {
      finish(op, "无法保留当前草稿，请检查本机存储后重试。");
      return;
    }
    void send(op);
  }
  const isolated = !endpoint && intent.current;
  if (isolated)
    return (
      <main className="shell-web-access">
        <section className="shell-web-access-card">
          <p role="status">{busy ? "正在确认退出…" : message}</p>
          {!busy && (
            <>
              <Button type="button" variant="primary" onClick={() => void send(isolated, true)}>
                重试
              </Button>
              <Button type="button" variant="secondary" onClick={() => finish(isolated, "已保留未处理的草稿。")}>
                保留草稿并结束
              </Button>
            </>
          )}
        </section>
      </main>
    );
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
      {outage?.owner === endpoint && (
        <WebConnectionNotice
          retry={async () => {
            if (active.current !== endpoint || intent.current) return;
            const result = await verifyOwner(endpoint);
            if (result === "same" && active.current === endpoint && !intent.current) outage.retry();
            return result;
          }}
          signIn={() => {
            if (active.current !== endpoint || intent.current) return;
            return isolate(endpoint, "请重新输入网页访问密钥。草稿保留在此浏览器中。", true);
          }}
        />
      )}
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

function startWorkbench(root: Root) {
  const key = takeWebKey();
  const signal = AbortSignal.timeout(10_000);
  const initial = key === null ? browserEndpoint(signal) : loginWithWebKey(key, signal);
  appearanceController().refresh();
  root.render(<BrowserRoot initial={initial} />);
}

const outlet = document.getElementById("root");
if (outlet) {
  const root = createRoot(outlet);
  startAfterAccessSkin(
    () => startWorkbench(root),
    (retry) => root.render(<AccessSkinRetry retry={retry} />),
  );
}
