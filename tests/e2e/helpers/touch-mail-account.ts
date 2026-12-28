import { randomUUID } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { test, type Page } from "@playwright/test";
import { machineId } from "../../../packages/vault/src/vault-metadata.js";
import { openImapFixture } from "../../../plugins/mail/test/fixtures/imap.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
import { openRestartableOwnedApp } from "./launch.js";

type Target = { accountId: string; expectedRevision: string };
type Accounts = {
  available: boolean;
  accounts: {
    accountId: string;
    revision: string;
    definition: { settings: unknown; folders: { path: string }[] };
  }[];
  pendingRemovals?: (Target & { label: string })[];
};
type Preview = Target & {
  label: string;
  email: string;
  pending: boolean;
  impactKey: string;
  impact: { drafts: number; history: number; attachments: number; sending: number };
};
type Removal = { accountId: string; state: "removed" | "pending" };
type Host = Awaited<ReturnType<typeof openRestartableOwnedApp>>;

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

// Keep the original desktop principal inside its renderer. A replacement
// endpoint, even for another copy with the same Vault ID, may not receive a call.
async function bindOwner(page: Page, vault: string) {
  const root = realpathSync.native(vault);
  const identity = lstatSync(vault, { bigint: true });
  check(basename(root) === "vault" && dirname(dirname(root)) === realpathSync.native(tmpdir()), "未核实临时库位置");
  check(root === vault && identity.isDirectory() && identity.ino > 0n, "未核实合成库目录");
  const handle = await page.evaluateHandle(async () => {
    const initial = await window.huhuHost.engine();
    const url = new URL(initial.baseUrl);
    if (
      !initial.vaultId ||
      !initial.host.token ||
      initial.host.kind !== "desktop" ||
      url.protocol !== "http:" ||
      url.hostname !== "127.0.0.1"
    )
      throw new Error("触控邮箱只允许本机桌面宿主");
    return async ({ capability, input, key }: { capability: string; input: object; key: string }) => {
      const current = await window.huhuHost.engine();
      if (
        current.vaultId !== initial.vaultId ||
        current.baseUrl !== initial.baseUrl ||
        current.host.token !== initial.host.token
      )
        throw new Error("触控邮箱桌面实例已变化");
      const response = await fetch(initial.baseUrl + "/api/v1/call", {
        method: "POST",
        redirect: "error",
        headers: { authorization: "Bearer " + initial.host.token, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: crypto.randomUUID(), idempotencyKey: key }),
      });
      const result = await response.json();
      if (!result.ok) throw new Error(capability + " " + result.error.code + " " + result.error.message);
      if (capability === "vault.info" && result.data.id !== initial.vaultId) throw new Error("合成库标识已变化");
      return result.data as unknown;
    };
  });
  const invoke = async <T>(capability: string, input: object, key = randomUUID()) =>
    (await handle.evaluate((request, args) => request(args), { capability, input, key })) as T;
  return {
    async call<T>(capability: string, input: object = {}, key = randomUUID()) {
      const entry = lstatSync(vault, { bigint: true });
      check(
        entry.isDirectory() &&
          entry.dev === identity.dev &&
          entry.ino === identity.ino &&
          realpathSync.native(vault) === root,
        "合成库物理身份已变化",
      );
      const location = await invoke<{ readOnly: boolean; root: string }>("vault.location", {});
      check(location.root === root && location.readOnly === false, "当前不是本次可写合成库");
      await invoke("vault.info", {});
      return invoke<T>(capability, input, key);
    },
    dispose: () => handle.dispose(),
  };
}

function mailbox(api: Awaited<ReturnType<typeof bindOwner>>, port: number) {
  const local = { host: "127.0.0.1", port, security: "none" };
  const email = "touch-" + randomUUID() + "@example.test";
  const label = "触控邮箱";
  const settings = {
    provider: "custom_imap",
    email,
    label,
    auth: "password",
    imap: local,
    smtpEnabled: false,
    smtp: local,
  };
  let accountId: string | undefined;
  let target: Target | undefined;
  let attempted = false;

  async function list() {
    const state = await api.call<Accounts>("mail.accounts.list");
    check(state.available, "当前不能核对本机邮箱状态");
    return state;
  }
  async function empty() {
    const state = await list();
    check(!state.accounts.length && !state.pendingRemovals?.length, "本次合成库的邮箱或清理队列不为空");
  }
  async function identify(): Promise<Target> {
    const state = await list();
    const [item] = state.accounts;
    check(item && state.accounts.length === 1 && !state.pendingRemovals?.length, "无法唯一核实合成邮箱");
    check(
      item.accountId &&
        item.revision &&
        (!accountId || accountId === item.accountId) &&
        isDeepStrictEqual(item.definition.settings, settings) &&
        isDeepStrictEqual(
          item.definition.folders.map((folder) => folder.path),
          ["INBOX"],
        ),
      "合成邮箱、环回服务或目录归属不符",
    );
    const current = { accountId: item.accountId, expectedRevision: item.revision };
    check(!target || isDeepStrictEqual(current, target), "合成邮箱的版本发生变化");
    return current;
  }
  async function preview(owned: Target, pending: boolean) {
    const result = await api.call<Preview>("mail.accounts.previewRemoval", owned);
    check(
      result.accountId === owned.accountId &&
        result.expectedRevision === owned.expectedRevision &&
        result.pending === pending &&
        result.email === email &&
        result.label === label &&
        result.impactKey &&
        result.impact.drafts === 0 &&
        result.impact.history === 0 &&
        result.impact.attachments === 0 &&
        result.impact.sending === 0,
      "合成邮箱清理影响无法核实",
    );
    return result;
  }
  return {
    async prepare() {
      await empty();
      const setup = await api.call<{ setupId: string }>("mail.accounts.testConnection", {
        settings,
        password: "synthetic-loopback-password",
      });
      attempted = true;
      const saved = await api.call<{ accountId: string }>("mail.accounts.save", {
        setupId: setup.setupId,
        folders: ["INBOX"],
      });
      check(saved.accountId, "缺少保存账号回执");
      accountId = saved.accountId;
      target = await identify();
    },
    async cleanup() {
      if (!attempted) return;
      // Save is handler-owned. If its response was lost, only read back the
      // unique address + endpoint in the initially empty, pinned Vault.
      const owned = await identify();
      const { impactKey } = await preview(owned, false);
      const confirmation = { ...owned, impactKey };
      const key = randomUUID();
      const remove = async () => {
        try {
          const result = await api.call<Removal>("mail.accounts.remove", confirmation, key);
          check(result.accountId === owned.accountId, "清理回执账号不符");
          return result.state;
        } catch (error) {
          // An unacknowledged removal is never a request to issue another write.
          const state = await list();
          const pending = state.pendingRemovals?.some(
            (row) => row.accountId === owned.accountId && row.expectedRevision === owned.expectedRevision,
          );
          const present = state.accounts.some((row) => row.accountId === owned.accountId);
          const status = pending ? "待清理" : present ? "仍在列表" : "不可见";
          throw new Error("移除结果未确认，原账号" + status, { cause: error });
        }
      };
      let state = await remove();
      if (state === "pending") {
        const current = await list();
        check(
          !current.accounts.length && isDeepStrictEqual(current.pendingRemovals, [{ ...owned, label }]),
          "待清理邮箱归属不符",
        );
        const resumed = await preview(owned, true);
        check(resumed.impactKey === impactKey, "续办清理影响已变化");
        state = await remove();
      }
      await empty();
      check(state === "removed", "未取得合成邮箱清理完成回执");
    },
  };
}

// The restartable fixture uses a private profile, runtime and synthetic Vault.
// A failed removal must not destroy the only remaining recovery information.
export async function withTouchMailAccount(prepare: (vault: string) => void, run: (desktop: Host) => Promise<void>) {
  const imap = await openImapFixture();
  try {
    const desktop = await openRestartableOwnedApp({}, prepare);
    let retain = false;
    try {
      await engineReady(desktop.page);
      const api = await bindOwner(desktop.page, desktop.vault);
      const account = mailbox(api, imap.port);
      const failures: unknown[] = [];
      try {
        await account.prepare();
        await run(desktop);
      } catch (error) {
        failures.push(error);
      } finally {
        try {
          await account.cleanup();
        } catch (error) {
          retain = true;
          failures.push(error);
        } finally {
          await api.dispose().catch((error: unknown) => failures.push(error));
        }
      }
      if (failures.length > 1) throw new AggregateError(failures, "触控邮箱验收与清理出现多项失败");
      if (failures.length) throw failures[0];
    } finally {
      if (!retain) await desktop.close();
      else {
        try {
          await desktop.park();
          const descriptor = join(desktop.vault, ".huhu", "runtime", machineId(), "engine.json");
          check(!lstatSync(descriptor, { throwIfNoEntry: false }), "临时引擎未确认退出");
          const writer = join(desktop.vault, ".huhu", "writer.pid");
          check(!lstatSync(writer, { throwIfNoEntry: false }), "临时库写者未确认退出");
        } finally {
          const base = dirname(desktop.vault);
          check(dirname(base) === realpathSync.native(tmpdir()), "未确认本次临时目录");
          await test.info().attach("触控邮箱清退未确认，保留系统临时目录下的合成库", {
            body: basename(base),
            contentType: "text/plain",
          });
        }
      }
    }
  } finally {
    await imap.close();
  }
}
