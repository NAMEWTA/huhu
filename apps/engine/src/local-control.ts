import { createServer, type IncomingMessage } from "node:http";
import { AccessKeyCreateInputSchema, HuhuError, PublicHostConfigSchema, errors, webKeyLink } from "@huhu/contracts";
import type { GatewayTokens, PublicHostConfigService } from "@huhu/kernel";
import { timingSafeEqual } from "node:crypto";
import { rmSync } from "node:fs";
import { engineControlSocket, type EngineEndpointRecord } from "@huhu/vault";

interface LocalHostServices {
  host: Pick<PublicHostConfigService, "status" | "configure">;
  keys: Pick<GatewayTokens, "list" | "create" | "revoke">;
}

async function readInput(req: IncomingMessage): Promise<unknown> {
  if (req.headers["content-type"]?.split(";")[0]?.trim() !== "application/json")
    throw errors.invalidInput("本机管理请求需要 JSON");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    length += bytes.length;
    if (length > 8192) throw errors.invalidInput("本机管理请求过大");
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw errors.invalidInput("本机管理请求不是有效 JSON");
  }
}

async function manageHost(req: IncomingMessage, { host, keys }: LocalHostServices): Promise<unknown> {
  if (req.method === "GET" && req.url === "/host") return host.status();
  if (req.method === "POST" && req.url === "/host/configure") {
    const config = PublicHostConfigSchema.safeParse(await readInput(req));
    if (!config.success) throw errors.invalidInput("公开 Host 配置无效");
    return host.configure(config.data);
  }
  if (req.url === "/access/keys") {
    if (req.method === "GET") return keys.list();
    if (req.method === "POST") {
      const key = AccessKeyCreateInputSchema.safeParse(await readInput(req));
      if (!key.success) throw errors.invalidInput("创建访问 Key 需要名称和明确用途");
      const created = keys.create(key.data);
      const url = created.purpose === "web" && webKeyLink(host.status(), created.token);
      return { ...created, ...(url && { url }) };
    }
  }
  if (req.method === "DELETE") {
    const id = /^\/access\/keys\/(tok-[a-z0-9]+)$/.exec(req.url ?? "")?.[1];
    if (id) return { revoked: keys.revoke(id) };
  }
  return undefined;
}

export async function startLocalControl(
  endpoint: EngineEndpointRecord,
  rendererToken: string,
  stop: () => void,
  syncSkills: () => Promise<void>,
  management?: LocalHostServices,
): Promise<() => Promise<void>> {
  const socket = engineControlSocket(endpoint.rootBinding, true);
  // The Vault writer lock is already held. Remove a leftover socket from a dead writer.
  rmSync(socket, { force: true });
  const { cliToken, ...status } = endpoint;
  const authorized = Buffer.from(`Bearer ${cliToken}`);
  let stopping = false;
  const server = createServer(async (req, res) => {
    res.setHeader("cache-control", "no-store");
    const fail = (status: number, error: HuhuError) => {
      res
        .writeHead(status, { "content-type": "application/json", connection: "close" })
        .end(JSON.stringify({ ok: false, error: error.toJSON() }));
    };
    const supplied = Buffer.from(req.headers.authorization ?? "");
    if (authorized.length !== supplied.length || !timingSafeEqual(authorized, supplied)) {
      fail(403, errors.permissionDenied("本机管理"));
      return;
    }
    const attach = req.method === "POST" && req.url === "/attach";
    const shutdown = req.method === "POST" && req.url === "/stop";
    if (!attach && !shutdown && !(req.method === "GET" && req.url === "/status")) {
      if (!management) {
        fail(404, errors.notFound("本机管理入口"));
        return;
      }
      if (stopping || req.headers["x-huhu-engine-instance"] !== endpoint.instance) {
        if (stopping) fail(503, errors.engineClosing());
        else fail(403, errors.permissionDenied("本机管理"));
        return;
      }
      try {
        const result = await manageHost(req, management);
        if (result === undefined) fail(404, errors.notFound("本机管理入口"));
        else
          res
            .writeHead(200, { "content-type": "application/json", connection: "close" })
            .end(JSON.stringify({ status, result }));
      } catch (error) {
        const failure =
          error instanceof HuhuError
            ? error
            : new HuhuError("INTERNAL", "本机管理请求失败", { retryable: false, details: { outcome: "unknown" } });
        fail(failure.code === "INVALID_INPUT" ? 400 : 409, failure);
      }
      return;
    }
    if (attach && stopping) {
      fail(503, errors.engineClosing());
      return;
    }
    if (shutdown && !stopping) {
      stopping = true;
      res.once("finish", stop);
    }
    if (attach) {
      try {
        await syncSkills();
      } catch {
        fail(503, new HuhuError("INTERNAL", "同步技能失败"));
        return;
      }
      if (stopping || res.destroyed) {
        if (!res.destroyed) fail(503, errors.engineClosing());
        return;
      }
    }
    res.writeHead(200, { "content-type": "application/json", connection: "close" });
    res.end(JSON.stringify({ status, ...(attach && { rendererToken }) }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(socket, resolve);
  });
  return () =>
    new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
}
