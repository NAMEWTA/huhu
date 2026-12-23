import type { IncomingMessage } from "node:http";
import { hasForwardingHeaders } from "./ingress.js";
import type { PublicHostStatus } from "./public-host-config.js";

export type PublicIngressMatch = { origin: string; via: "direct" | "proxy"; generation: string };
type PublicIngressVerdict = ({ ok: true } & PublicIngressMatch) | { ok: false; status: 403; reason: string };

/** HTTP and workbench upgrades use the same actual listener generation. */
export function checkPublicIngress(
  req: IncomingMessage,
  host: PublicHostStatus,
  requireOrigin: boolean,
  opaquePreview = false,
): PublicIngressVerdict {
  if (host.state !== "running") return { ok: false, status: 403, reason: "公开 Host 未运行" };
  const { headers, headersDistinct } = req;
  if (headersDistinct.host?.length !== 1) return { ok: false, status: 403, reason: "Host 不被允许" };
  const authority = headers.host?.toLowerCase();
  const proxy = host.publicOrigin && new URL(host.publicOrigin);
  const expected =
    proxy && proxy.host === authority
      ? proxy
      : host.addresses
          .map(({ url }) => new URL(url))
          .find((url) => url.host === authority || `${url.hostname}:${host.port}` === authority);
  if (!expected) return { ok: false, status: 403, reason: "Host 不被允许" };

  const via = expected === proxy ? "proxy" : "direct";
  if (via === "direct" && hasForwardingHeaders((name) => headers[name]))
    return { ok: false, status: 403, reason: "不接受代理转发的请求" };
  const fromOpaquePreview = opaquePreview && !requireOrigin && headers.origin === "null";
  if ((requireOrigin || headers.origin !== undefined) && headers.origin !== expected.origin && !fromOpaquePreview)
    return { ok: false, status: 403, reason: "Origin 不被允许" };
  return { ok: true, origin: expected.origin, via, generation: host.generation };
}
