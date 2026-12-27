import { useSyncExternalStore } from "react";
import { CapabilityError, type EngineClient } from "../engine-client/client.js";

export interface Exported {
  path: string;
  size: number;
  sha256: string;
  files: number;
  vaultId: string;
}
export interface Imported {
  vaultId: string;
  files: number;
  targetDir: string;
  knowledge?: { warning?: string };
}
type Kind = "export" | "import";
type Intent = { key: string } & (
  | {
      capability: "vault.exportPackage";
      input: { dest: string; purpose: "share" | "backup"; includeAttachments: boolean };
    }
  | { capability: "vault.importPackage"; input: { zipPath: string; targetDir: string } }
  | { capability: "vault.browserPackage.save"; input: { filename: string; includeAttachments: boolean } }
  | { capability: "vault.browserPackage.restore"; input: { filename: string; version: string; restoreName: string } }
  | { capability: "vault.browserPackage.upload"; input: { restoreName: string } }
);
type Receipt = {
  operationId: string;
  capability: string;
  state: string;
  result?: { ok: true; data: Exported | Imported } | { ok: false; error: { message: string } };
};
type Pending = { intent: Intent; operationId?: string };
type State = Partial<Record<Kind, Pending>>;

// Keep only the original lookup and its inputs across pane remounts. Files and
// results belong to the originating view, never to another engine/session.
function createStore() {
  let state: State = {};
  const listeners = new Set<() => void>();
  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(kind: Kind, value?: Pending) {
      state = { ...state };
      if (value) state[kind] = value;
      else delete state[kind];
      for (const listener of listeners) listener();
    },
  };
}
const stores = new WeakMap<EngineClient, ReturnType<typeof createStore>>();
const unconfirmed = () => new CapabilityError("INTERNAL", "尚未确认原操作，请再次核对。", { outcome: "unknown" });
export function uncertainPackage(error: unknown) {
  if (!(error instanceof CapabilityError)) return true;
  const outcome = error.details?.["outcome"];
  return outcome === "unknown" || (error.code === "INTERNAL" && outcome !== "rejected" && outcome !== "not-accepted");
}

function matches(engine: EngineClient, intent: Intent, result: Exported | Imported) {
  if (!result || !Number.isSafeInteger(result.files) || result.files < 0 || typeof result.vaultId !== "string")
    return false;
  if (intent.capability === "vault.exportPackage" || intent.capability === "vault.browserPackage.save") {
    return (
      "path" in result &&
      typeof result.path === "string" &&
      result.vaultId === engine.vaultId &&
      Number.isSafeInteger(result.size) &&
      result.size >= 0 &&
      /^[a-f0-9]{64}$/i.test(result.sha256) &&
      (intent.capability === "vault.exportPackage"
        ? result.path === intent.input.dest
        : result.path.split(/[\\/]/).at(-1) === intent.input.filename)
    );
  }
  return (
    "targetDir" in result &&
    typeof result.targetDir === "string" &&
    !!result.vaultId &&
    result.vaultId !== engine.vaultId &&
    (intent.capability === "vault.importPackage"
      ? result.targetDir === intent.input.targetDir
      : result.targetDir.split(/[\\/]/).at(-1) === intent.input.restoreName)
  );
}

export function usePackageReceipts(engine: EngineClient) {
  const store = stores.get(engine) ?? createStore();
  if (!stores.has(engine)) stores.set(engine, store);
  const pending = useSyncExternalStore(store.subscribe, store.snapshot);

  async function submit(intent: Intent, signal: AbortSignal, file?: File) {
    signal.throwIfAborted();
    if (intent.capability === "vault.browserPackage.upload" && !file) throw new Error("请选择 ZIP 数据包。");
    const kind =
      intent.capability === "vault.exportPackage" || intent.capability === "vault.browserPackage.save"
        ? "export"
        : "import";
    if (store.snapshot()[kind]) throw unconfirmed();
    const request: Pending = { intent };
    store.set(kind, request);
    try {
      const result =
        intent.capability === "vault.browserPackage.upload"
          ? await engine.uploadBrowserTransfer<Imported>(intent.key, file!, signal)
          : await engine.call<Exported | Imported>(intent.capability, intent.input, {
              write: true,
              signal,
              idempotencyKey: intent.key,
              intentKey: intent.key,
            });
      if (!matches(engine, intent, result)) throw unconfirmed();
      if (store.snapshot()[kind] === request) store.set(kind);
      return result;
    } catch (error) {
      if (store.snapshot()[kind] === request) {
        if (!uncertainPackage(error)) store.set(kind);
        else if (error instanceof CapabilityError && typeof error.details?.["operationId"] === "string")
          store.set(kind, { intent, operationId: error.details["operationId"] });
      }
      throw error;
    }
  }

  async function check(kind: Kind, signal: AbortSignal) {
    const request = pending[kind];
    if (!request || store.snapshot()[kind] !== request) throw unconfirmed();
    const { intent } = request;
    // The upload capability only issues a handle. Its PUT completes a restore.
    const capability =
      intent.capability === "vault.browserPackage.upload" ? "vault.browserPackage.restore" : intent.capability;
    const receipt = await engine.readOperation<Receipt>({ capability, intentKey: intent.key }, signal);
    signal.throwIfAborted();
    if (
      store.snapshot()[kind] !== request ||
      receipt?.capability !== capability ||
      typeof receipt.operationId !== "string" ||
      !receipt.operationId ||
      (request.operationId && request.operationId !== receipt.operationId)
    )
      throw unconfirmed();
    if (receipt.state === "failed" && receipt.result?.ok === false && receipt.result.error?.message) {
      store.set(kind);
      throw new Error(receipt.result.error.message);
    }
    if (receipt.state !== "completed" || receipt.result?.ok !== true || !matches(engine, intent, receipt.result.data)) {
      store.set(kind, { intent, operationId: receipt.operationId });
      throw unconfirmed();
    }
    store.set(kind);
    return { intent, result: receipt.result.data };
  }
  return { pending, submit, check };
}
