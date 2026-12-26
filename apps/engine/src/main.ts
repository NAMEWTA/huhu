import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { ENGINE_PORT_CONFLICT_EXIT } from "@huhu/contracts";
import type { PrivateMailAttachmentRequest, SelectDraftAttachmentResult } from "@huhu/plugin-mail/desktop-attachments";
import { createMailOAuth } from "@huhu/plugin-mail/engine";
import { EngineModeSchema, type SystemTrashPort } from "@huhu/vault";
import { runEngine } from "./run-engine.js";
import { ensureServerState } from "./server-state.js";

const mailGoogleClientSecret = process.env["HUHU_MAIL_GOOGLE_CLIENT_SECRET"];
delete process.env["HUHU_MAIL_GOOGLE_CLIENT_SECRET"];

interface AttachmentReplyPort {
  on(event: "close", cb: () => void): void;
  start(): void;
  close(): void;
  postMessage(result: SelectDraftAttachmentResult): void;
}

interface ParentPort {
  postMessage(m: unknown): void;
  on(
    event: "message",
    cb: (e: { data?: { type?: string } | PrivateMailAttachmentRequest; ports?: AttachmentReplyPort[] }) => void,
  ): void;
}

function mailOAuthWithBrowser(port: ParentPort) {
  const googleId = process.env["HUHU_MAIL_GOOGLE_CLIENT_ID"]?.trim();
  const microsoftId = process.env["HUHU_MAIL_MICROSOFT_CLIENT_ID"]?.trim();
  if (!googleId && !microsoftId) return {};
  const pending = new Map<string, (opened: boolean) => void>();
  port.on("message", ({ data }) => {
    if (data?.type !== "mail-oauth:opened") return;
    const { id, opened } = data as { id?: unknown; opened?: unknown };
    if (typeof id === "string" && typeof opened === "boolean") pending.get(id)?.(opened);
  });
  return {
    mailOAuth: createMailOAuth(
      {
        ...(googleId && {
          google: { clientId: googleId, ...(mailGoogleClientSecret && { clientSecret: mailGoogleClientSecret }) },
        }),
        ...(microsoftId && { microsoft: { clientId: microsoftId } }),
      },
      {
        hostLabel: hostname(),
        openBrowser: (url) =>
          new Promise<void | "unconfirmed">((resolve, reject) => {
            const id = randomUUID();
            const finish = (opened: boolean | null) => {
              clearTimeout(deadline);
              pending.delete(id);
              if (opened === null) resolve("unconfirmed");
              else if (opened) resolve();
              else reject(new Error("System browser unavailable"));
            };
            const deadline = setTimeout(() => finish(null), 5_000);
            pending.set(id, finish);
            try {
              port.postMessage({ type: "mail-oauth:open", id, url });
            } catch {
              finish(null);
            }
          }),
      },
    ),
  };
}

function systemTrashWithDesktop(port: ParentPort): SystemTrashPort {
  const pending = new Map<string, (accepted: boolean) => void>();
  port.on("message", ({ data }) => {
    if (data?.type !== "system-trash:result") return;
    const { id, accepted } = data as { id?: unknown; accepted?: unknown };
    if (typeof id === "string" && typeof accepted === "boolean") pending.get(id)?.(accepted);
  });
  return (request) =>
    new Promise<boolean>((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("无法确定系统回收站的处理结果，请重新读取文件状态"));
      }, 45_000);
      pending.set(id, (accepted) => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(accepted);
      });
      try {
        port.postMessage({ type: "system-trash:move", id, ...request });
      } catch (error) {
        clearTimeout(timer);
        pending.delete(id);
        reject(error);
      }
    });
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Engine 入口：`--vault <path> [--create] [--mode temporary|resident] [--idle-exit-ms N]`。 */
async function main(): Promise<void> {
  const vaultPath = arg("--vault");
  if (!vaultPath) {
    console.error("缺少 --vault");
    process.exit(2);
  }
  const earlyPort = (process as unknown as { parentPort?: ParentPort }).parentPort;
  const idleArg = arg("--idle-exit-ms");
  const managed = !!earlyPort || !!process.send;
  const mode = EngineModeSchema.parse(arg("--mode") ?? (managed || idleArg !== undefined ? "temporary" : "resident"));
  const idle = Number(idleArg ?? (managed || mode === "resident" ? 0 : 60_000));
  if (!Number.isSafeInteger(idle) || idle < 0 || (idle > 0 && mode === "resident") || (managed && mode === "resident"))
    throw new Error("Engine 模式与宿主或空闲退出设置冲突");
  const webAssetsDir = process.env["HUHU_WEB_ASSETS_DIR"];
  const stateRoot = !earlyPort && process.env["HUHU_SERVER_RUNTIME"] === "1" ? ensureServerState(vaultPath) : undefined;
  const desktopUserData = stateRoot ? undefined : process.env["HUHU_DESKTOP_USER_DATA"];
  const controller = new AbortController();
  const parent = (message: unknown) => {
    if ((message as { type?: string } | null)?.type === "shutdown") controller.abort();
  };
  process.on("message", parent);
  earlyPort?.on("message", ({ data }) => parent(data));
  try {
    await runEngine({
      vaultPath,
      mode,
      idleExitMs: idle,
      signal: controller.signal,
      create: process.argv.includes("--create"),
      ...(earlyPort &&
        process.platform === "win32" &&
        !process.argv.includes("--read-only") && {
          initialIndexReader: new URL("index-reader.js", import.meta.url),
        }),
      readOnly: process.argv.includes("--read-only"),
      ...(webAssetsDir && { webAssetsDir }),
      ...(desktopUserData && { desktopUserData }),
      ...(stateRoot && { moduleCredentialRoot: stateRoot }),
      ...(earlyPort && { ...mailOAuthWithBrowser(earlyPort), moveToSystemTrash: systemTrashWithDesktop(earlyPort) }),
      onReady(engine) {
        earlyPort?.on("message", ({ data, ports }) => {
          if (data?.type !== "mail-attachment:add" || ports?.length !== 1) return;
          const port = ports[0]!;
          const transfer = new AbortController();
          port.on("close", () => transfer.abort());
          port.start();
          void Promise.resolve()
            .then(() => engine.addMailDraftAttachment(data as PrivateMailAttachmentRequest, transfer.signal))
            .catch((): SelectDraftAttachmentResult => ({ status: "failed", reason: "failed" }))
            .then((result) => {
              if (!transfer.signal.aborted) port.postMessage(result);
              port.close();
            });
        });
        const status = { type: "ready", port: engine.port, vaultId: engine.vault.id };
        if (earlyPort) earlyPort.postMessage({ ...status, rendererToken: engine.rendererToken });
        else if (process.send) process.send({ ...status, rendererToken: engine.rendererToken });
        else process.stdout.write(JSON.stringify(status) + "\n");
      },
    });
  } finally {
    process.off("message", parent);
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    const err = e as { code?: string; message?: string };
    process.stderr.write(
      JSON.stringify({ type: "error", code: err.code ?? "INTERNAL", message: err.message ?? String(e) }) + "\n",
    );
    process.exit(err.code === "EADDRINUSE" ? ENGINE_PORT_CONFLICT_EXIT : 1);
  });
