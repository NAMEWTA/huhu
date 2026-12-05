import type { EngineEndpoint } from "@huhu/workbench";

export type BrowserEndpoint = EngineEndpoint & { generation: string; browserSessionId: string; hostVersion?: string };

export async function browserEndpoint(signal = AbortSignal.timeout(5_000)): Promise<BrowserEndpoint | null> {
  // 绝对同源 URL 避开编辑器对供应商相对 /api 路由的拦截。
  const response = await fetch(new URL("/api/v1/bootstrap", location.origin), { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("无法连接工作台");
  const { vaultId, generation, sessionId, hostVersion } = (await response.json()) as { vaultId?: unknown; generation?: unknown; sessionId?: unknown; hostVersion?: unknown };
  if (typeof vaultId !== "string" || typeof generation !== "string" || typeof sessionId !== "string" || !sessionId) throw new Error("无法读取工作台会话");
  return { baseUrl: location.origin, vaultId, generation, browserSessionId: sessionId, ...(typeof hostVersion === "string" && hostVersion ? { hostVersion } : {}) };
}

export async function joinBrowserWorkbench(signal: AbortSignal): Promise<BrowserEndpoint | null> {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const invite = fragment.get("invite");
  if (invite !== null) {
    const response = await fetch(new URL("/api/v1/session", url.origin), { method: "POST", headers: { authorization: `Bearer ${invite}` }, signal });
    if (response.status === 401) return null;
    if (response.status !== 204) throw new Error("无法加入工作台");
    if (location.hash === url.hash) {
      const current = new URL(location.href);
      fragment.delete("invite");
      current.hash = fragment.toString();
      history.replaceState(history.state, "", current);
    }
  }
  return browserEndpoint(signal);
}
