import { errors } from "@huhu/contracts";
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";

function ranges(subnets: string[]) {
  const list = new BlockList();
  for (const subnet of subnets) {
    const [ip, prefix] = subnet.split("/");
    list.addSubnet(ip!, Number(prefix), isIP(ip!) === 6 ? "ipv6" : "ipv4");
  }
  return list;
}
const loopback = ranges(["127.0.0.0/8", "::1/128"]);
const privateNetwork = ranges(["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "fc00::/7"]);
const mapped = ranges(["::ffff:0:0/96"]);
const forbidden = ranges([
  "0.0.0.0/8",
  "169.254.0.0/16",
  "192.0.0.0/24",
  "198.18.0.0/15",
  "224.0.0.0/3",
  "::/96",
  "64:ff9b::/96",
  "64:ff9b:1::/48",
  "fe80::/10",
  "fec0::/10",
  "ff00::/8",
  "2002::/16",
  "2001::/32",
]);
const host = (url: URL) => url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");

function zone(ip: string) {
  const family = isIP(ip) === 6 ? "ipv6" : "ipv4";
  if (ip === "localhost" || loopback.check(ip, family)) return "loopback";
  if (privateNetwork.check(ip, family)) return "private";
  if (forbidden.check(ip, family)) return "blocked";
  return "public";
}

export type EngineEndpoint = () => string | null | undefined;

type Purpose = "streamable-http" | "sse" | "oauth";
const denied = () => errors.permissionDenied("MCP 网络目标超出来源许可范围");

export function assertTarget(source: URL, target: URL, purpose: Purpose, endpoint?: string | null) {
  if (target.username || target.password || target.hash || !["http:", "https:"].includes(target.protocol))
    throw denied();
  const expected = zone(host(source));
  if (expected === "blocked" || zone(host(target)) !== expected) throw denied();
  // Only public OAuth discovery can name a separate HTTPS issuer. MCP and SSE
  // (including the server-supplied POST endpoint) stay on the configured origin.
  if (
    target.origin !== source.origin &&
    !(purpose === "oauth" && expected === "public" && target.protocol === "https:")
  )
    throw denied();
  if (purpose === "oauth" && target.protocol !== "https:" && expected !== "loopback") throw denied();
  if (endpoint) {
    const own = new URL(endpoint);
    if (
      target.port === own.port &&
      (target.origin === own.origin || expected === "loopback") &&
      target.pathname.replace(/\/+$/, "") === own.pathname.replace(/\/+$/, "")
    ) {
      throw errors.invalidInput("MCP 来源不能指回当前 Engine 入口");
    }
  }
}

// Validate every DNS answer and dial that resolution, keeping Host and TLS
// verification on the logical name. A second OS lookup could change the zone.
async function issue(url: URL, request: Request, recheck: () => void): Promise<Response> {
  const name = host(url);
  const addresses = isIP(name)
    ? [{ address: name, family: isIP(name) }]
    : await lookup(name, { all: true, order: "ipv4first" });
  const pinned = addresses[0];
  if (
    !pinned ||
    addresses.some(
      ({ address, family }) =>
        zone(address) !== zone(name) || (!isIP(name) && family === 6 && mapped.check(address, "ipv6")),
    )
  )
    throw denied();
  const body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined;
  request.signal.throwIfAborted();
  recheck();
  const headers = Object.fromEntries(request.headers);
  headers["accept-encoding"] = "identity";
  delete headers["host"];
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const client = send(
      url,
      {
        agent: false,
        method: request.method,
        headers,
        signal: request.signal,
        lookup: (_hostname, options, callback) => {
          if (options.all) callback(null, addresses);
          else callback(null, pinned.address, pinned.family);
        },
      },
      (incoming) => {
        try {
          const status = incoming.statusCode ?? 502;
          const headers = new Headers();
          for (let i = 0; i < incoming.rawHeaders.length; i += 2)
            headers.append(incoming.rawHeaders[i]!, incoming.rawHeaders[i + 1]!);
          const empty = request.method === "HEAD" || [204, 205, 304].includes(status);
          if (empty) incoming.resume();
          resolve(
            new Response(empty ? null : (Readable.toWeb(incoming) as ReadableStream<Uint8Array>), { status, headers }),
          );
        } catch {
          incoming.destroy();
          reject(errors.invalidInput("MCP 来源返回无效的 HTTP 响应"));
        }
      },
    );
    client.on("error", reject);
    client.on("upgrade", (_response, socket) => {
      socket.destroy();
      reject(denied());
    });
    client.end(body);
  });
}

export async function sourceFetch(
  source: URL,
  purpose: Purpose,
  input: string | URL | Request,
  init?: RequestInit,
  endpoint?: EngineEndpoint,
) {
  const request = new Request(input, init);
  let target = new URL(request.url);
  for (let hop = 0; ; hop++) {
    request.signal.throwIfAborted();
    const check = () => assertTarget(source, target, purpose, endpoint?.());
    check();
    const response = await issue(target, request, check);
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    await response.body?.cancel();
    const location = response.headers.get("location");
    const next = location && URL.parse(location, target.href);
    // Never replay tool submissions, credentials or code exchanges on redirects.
    if (!next || hop >= 4 || next.origin !== target.origin || !["GET", "HEAD"].includes(request.method)) throw denied();
    target = next;
  }
}
