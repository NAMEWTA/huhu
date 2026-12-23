import { WebBootstrapSchema, type BrowserWorkbenchEndpoint } from "@huhu/contracts";

export type BrowserEndpoint = BrowserWorkbenchEndpoint & {
  vaultInstance: string;
  hostVersion: string;
  webVersion: string;
  capabilities: { name: string }[];
};

export function takeWebKey(): string | null {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const key = fragment.get("key");
  if (key !== null) {
    fragment.delete("key");
    url.hash = fragment.toString();
    history.replaceState(history.state, "", url);
  }
  return key;
}

export async function browserEndpoint(signal = AbortSignal.timeout(5_000)): Promise<BrowserEndpoint | null> {
  const response = await fetch(new URL("/api/v1/bootstrap", location.origin), {
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal,
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("无法连接工作台");
  const { vaultId, vaultInstance, generation, sessionId, draftScopeId, hostVersion, webVersion, capabilities } =
    WebBootstrapSchema.parse(await response.json());
  return {
    baseUrl: location.origin,
    vaultId,
    host: { kind: "browser", sessionId, draftScopeId, generation },
    vaultInstance,
    hostVersion,
    webVersion,
    capabilities,
  };
}

export class WebLoginError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds = 0,
    readonly clearKey = false,
  ) {
    super(message);
  }
}

export async function loginWithWebKey(key: string, signal: AbortSignal): Promise<BrowserEndpoint> {
  const response = await fetch(new URL("/api/v1/session", location.origin), {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { authorization: `Bearer ${key}` },
    signal,
  });
  if (response.status === 429) {
    const after = Number(response.headers.get("retry-after"));
    throw new WebLoginError("登录尝试过于频繁。", Number.isSafeInteger(after) && after > 0 ? after : 1);
  }
  if (response.status === 401 || response.status === 403)
    throw new WebLoginError("网页访问密钥无效或已撤销，请向管理员核对。", 0, response.status === 401);
  if (response.status !== 204) throw new WebLoginError("当前无法建立会话，请稍后重试。");
  const endpoint = await browserEndpoint(signal);
  if (!endpoint) throw new WebLoginError("会话已失效，请重新登录。");
  return endpoint;
}

export async function logoutBrowserSession(signal: AbortSignal): Promise<void> {
  const response = await fetch(new URL("/api/v1/session", location.origin), {
    method: "DELETE",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (response.status !== 204 && response.status !== 401) throw new Error("未能确认退出，请重试。");
}
