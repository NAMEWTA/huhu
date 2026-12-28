import { app, ipcMain } from "electron";
import { existsSync, mkdtempSync, readdirSync, rmdirSync, statSync } from "node:fs";
import path from "node:path";
import { assertTrusted } from "./window-recovery.js";
import type { ManagedDemos } from "./managed-demos.js";
import { checkEmptyTarget, checkOpenable, copyDemoVault, type OpenResult } from "./vault-session.js";

function preparationError(cause: unknown): OpenResult {
  return { ok: false, code: "INVALID_INPUT", message: cause instanceof Error ? cause.message : String(cause) };
}

async function prepareVaultTarget(
  target: string,
  prepare: (destination: string) => Promise<OpenResult>,
): Promise<OpenResult> {
  let created: string | undefined;
  try {
    if (path.isAbsolute(target) && existsSync(target) && statSync(target).isDirectory() && readdirSync(target).length) {
      created = mkdtempSync(path.join(target, "资料库-"));
    }
    const destination = created ?? target;
    const issue = checkEmptyTarget(destination);
    const result = issue ?? (await prepare(destination));
    if (result.ok) created = undefined;
    return result;
  } catch (cause) {
    return preparationError(cause);
  } finally {
    if (created) {
      try {
        rmdirSync(created);
      } catch {
        /* Keep a directory that already contains data. */
      }
    }
  }
}

type Mode = { create: boolean; readOnly: boolean };
interface VaultActions {
  managedDemos: ManagedDemos;
  session(): { path: string; readOnly: boolean } | null;
  activeId(): string | undefined;
  openVault(path: string, flags: Mode): Promise<OpenResult>;
  openVaultNow(path: string, flags: Mode, rememberChoice: boolean, expectedId?: string): Promise<OpenResult>;
  enqueue(operation: () => Promise<OpenResult>): Promise<OpenResult>;
}

export function registerVaultActions({
  managedDemos,
  session,
  activeId,
  openVault,
  openVaultNow,
  enqueue,
}: VaultActions) {
  const demoOwners = new WeakSet<Electron.WebContents>();
  app.once("will-quit", () => managedDemos.dispose());
  const demoRoot = (): string =>
    app.isPackaged
      ? path.join(process.resourcesPath, "demo-vault")
      : path.join(app.getAppPath(), "resources", "demo-vault");
  // kind: open 打开已有文件夹（目录必须存在；非 Vault 的文件夹会被初始化为 Vault）；new 新建空白（必须空目录）
  ipcMain.handle("huhu:vault:open", async (event, target: unknown, opts: unknown): Promise<OpenResult> => {
    assertTrusted(event.senderFrame?.url);
    const o = (opts ?? {}) as { kind?: string; readOnly?: boolean };
    if (typeof target !== "string") return { ok: false, code: "INVALID_INPUT", message: "请选择一个目录" };
    if (o.kind === "new")
      return prepareVaultTarget(target, (destination) => openVault(destination, { create: true, readOnly: false }));
    const bad = checkOpenable(target);
    if (bad) return bad;
    return openVault(target, { create: !o.readOnly, readOnly: o.readOnly === true });
  });
  ipcMain.handle("huhu:vault:demo", async (event, target: unknown): Promise<OpenResult> => {
    assertTrusted(event.senderFrame?.url);
    if (typeof target !== "string") return { ok: false, code: "INVALID_INPUT", message: "请选择一个空目录" };
    return prepareVaultTarget(
      target,
      async (destination) =>
        copyDemoVault(demoRoot(), destination) ?? openVault(destination, { create: true, readOnly: false }),
    );
  });
  ipcMain.handle("huhu:vault:import", async (event, zip: unknown, target: unknown): Promise<OpenResult> => {
    assertTrusted(event.senderFrame?.url);
    if (typeof zip !== "string" || typeof target !== "string")
      return { ok: false, code: "INVALID_INPUT", message: "请选择数据包和一个空目录" };
    // Reserve the switch before loading validators. A later open must
    // not overtake the import, and openVault would enqueue a second time.
    return enqueue(async () => {
      try {
        const { importPackageTo } = await import("./vault-import.js");
        assertTrusted(event.senderFrame?.url);
        return prepareVaultTarget(
          target,
          async (destination) =>
            importPackageTo(zip, destination) ?? openVaultNow(destination, { create: false, readOnly: false }, true),
        );
      } catch (cause) {
        return preparationError(cause);
      }
    });
  });
  function describeDemos(path: string | null) {
    try {
      return managedDemos.describe(path);
    } catch {
      // A damaged examples directory must not block access to personal vaults.
      return null;
    }
  }
  ipcMain.handle("huhu:vault:managed-demo", (event, expected: unknown, create: unknown) => {
    assertTrusted(event.senderFrame?.url);
    if (event.senderFrame !== event.sender.mainFrame || typeof expected !== "string" || typeof create !== "boolean")
      throw new Error("示例请求无效。");
    return enqueue(async () => {
      if (session()) throw new Error("请先关闭当前资料库。");
      if (create) managedDemos.create(demoRoot(), expected);
      return openVaultNow(
        expected,
        { create, readOnly: false },
        true,
        create ? undefined : managedDemos.resume(expected),
      );
    });
  });
  ipcMain.handle("huhu:vault:reserve-demo", (event, source: unknown, target: unknown) => {
    assertTrusted(event.senderFrame?.url);
    const current = session(),
      vaultId = activeId();
    if (
      event.senderFrame !== event.sender.mainFrame ||
      !current ||
      current.readOnly ||
      current.path !== source ||
      typeof target !== "string" ||
      !vaultId
    )
      throw new Error("请从当前可写的示例资料库另存。");
    const sender = event.sender;
    if (!demoOwners.has(sender)) {
      demoOwners.add(sender);
      sender.once("destroyed", () => managedDemos.dispose(sender));
    }
    return managedDemos.reserve(current.path, target, {
      sender,
      session: current,
      vaultId,
    });
  });
  ipcMain.handle("huhu:vault:finish-demo", (event, archive: unknown, copyId: unknown) => {
    assertTrusted(event.senderFrame?.url);
    if (
      event.senderFrame !== event.sender.mainFrame ||
      typeof archive !== "string" ||
      (copyId !== undefined && typeof copyId !== "string")
    )
      throw new Error("另存请求无效。");
    return enqueue(async (): Promise<OpenResult> => {
      const vaultId = activeId(),
        current = session();
      if (!current || current.readOnly || !vaultId || event.sender.isDestroyed()) throw new Error("另存会话已失效。");
      const source = current.path;
      const target = managedDemos.finish(archive, { sender: event.sender, session: current, vaultId }, copyId);
      if (!target) return { ok: true };
      const flags = { create: false, readOnly: false };
      const result = await openVaultNow(target, flags, true, copyId);
      if (!result.ok) await openVaultNow(source, flags, true, vaultId);
      return result;
    });
  });
  return describeDemos;
}
