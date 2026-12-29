import { CapabilityError, randomUuidV4, useCapability, type EngineClient } from "@huhu/workbench";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { KeyView, KeyStatus, ToolCredential } from "../engine/descriptors.js";
import { sessionFor, type Pending } from "./credential-receipts.js";
import { apiKeyPattern } from "../shared.js";

const configure = "tools.deepseek.configure";
type Receipt = {
  capability: string;
  operationId: string;
  state: string;
  result?: { ok: true; data: KeyStatus } | { ok: false };
};

function accepted(status: KeyStatus | undefined, action: Pending["action"]) {
  return action === "replace" ? status?.state === "configured" && !!status.revision : status?.state === "unconfigured";
}
export function useToolCredential(engine: EngineClient) {
  const field = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(false);
  const [baseline, setBaseline] = useState<string | null>();
  const saving = useRef<string | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const [removal, setRemoval] = useState<string>();
  const query = useCapability<KeyView>("tools.deepseek.read");
  const session = sessionFor(engine, query.data?.receiptScope);
  const pending = useSyncExternalStore(session.subscribe, session.read);
  const task = useRef<AbortController | null>(null);
  const status = query.isError ? undefined : query.data;
  const canConfigure =
    !!status?.receiptScope && status.writable && (status.revision !== null || status.state === "unconfigured");
  const changed = typed && !!status && baseline !== status.revision;
  const blocked = working || (!!pending && !typed);
  const usable = !pending && status?.writable && status.state === "configured" ? status.revision : null;
  useEffect(
    () => () => {
      task.current?.abort();
    },
    [],
  );

  function edit() {
    saving.current = undefined;
    if (!typed) setBaseline(status?.revision);
    setTyped(!!field.current?.value);
    setRemoval(undefined);
    setNotice("");
  }
  function clear() {
    if (field.current) field.current.value = "";
    edit();
  }
  function credential(): ToolCredential | undefined {
    if (task.current) return;
    const input = field.current?.value;
    if (!input) return usable && !session.read() ? { source: "vault", revision: usable } : undefined;
    const apiKey = input.trim();
    return apiKeyPattern.test(apiKey) ? { source: "input", apiKey } : undefined;
  }

  async function update(action?: "replace" | "clear") {
    if (task.current) return;
    const key = field.current?.value.trim() ?? "";
    const earlier = session.read();
    if (action) {
      if (earlier || !canConfigure || changed) return;
      if (action === "clear" && (!removal || status.revision !== removal)) return;
      if (action === "replace" && !apiKeyPattern.test(key)) {
        setNotice("请输入有效的 DeepSeek API Key。");
        field.current?.focus();
        return;
      }
    }
    const request: Pending | undefined = earlier ?? (action && { action, intentKey: randomUuidV4() });
    if (!request) return;
    const { intentKey } = request;
    const controller = new AbortController();
    const { signal } = controller;
    task.current = controller;
    setNotice("");
    setWorking(true);
    setRemoval(undefined);
    if (!earlier) {
      if (action === "replace") saving.current = intentKey;
      session.set(request);
    }
    const current = () => !signal.aborted && session.read() === request;
    try {
      let done = false;
      let failed = false;
      if (action && status) {
        try {
          const result = await engine.call<KeyStatus>(
            configure,
            {
              expectedRevision: action === "replace" ? baseline : removal,
              key: action === "replace" ? { action, value: key } : { action },
            },
            { write: true, intentKey, idempotencyKey: intentKey, signal },
          );
          done = accepted(result, action);
        } catch (error) {
          if (error instanceof CapabilityError) {
            const outcome = error.details?.["outcome"];
            const id = error.details?.["operationId"];
            // A claimed durable operation carries its own id. A failed lookup alone never frees an intent.
            const refused =
              outcome === undefined &&
              id === undefined &&
              [
                "PLUGIN_DISABLED",
                "ENGINE_CLOSING",
                "CAPABILITY_NOT_FOUND",
                "READ_ONLY_VAULT",
                "PERMISSION_DENIED",
                "INVALID_INPUT",
              ].includes(error.code);
            failed = outcome === "rejected" || outcome === "not-accepted" || refused;
            if (typeof id === "string" && current()) {
              request.operationId = id;
              session.remember();
            }
          }
        }
      }
      if (!current()) return;
      if (!done && !failed) {
        const receipt = await engine.readOperation<Receipt>({ capability: configure, intentKey }, signal);
        if (
          !current() ||
          receipt?.capability !== configure ||
          !receipt.operationId ||
          (request.operationId && receipt.operationId !== request.operationId)
        )
          return;
        request.operationId = receipt.operationId;
        session.remember();
        done =
          receipt.state === "completed" && receipt.result?.ok === true && accepted(receipt.result.data, request.action);
        failed = receipt.state === "failed" && receipt.result?.ok === false;
      }
      if (!done && !failed) return;
      if (done && saving.current === intentKey) clear();
      if (failed) setNotice("未能更新资料库密钥。请核对最新状态后重试。");
      // A resolved intent must not survive unmount or a stalled status refresh.
      session.set();
      await query.refetch();
    } catch {
      // Unknown writes remain blocked until the original operation has a terminal receipt.
    } finally {
      if (!signal.aborted) {
        task.current = null;
        setWorking(false);
      }
    }
  }

  return {
    field,
    typed,
    changed,
    canConfigure,
    blocked,
    confirmVersion: () => setBaseline(status?.revision),
    edit,
    clear,
    notice,
    working,
    pending,
    credential,
    update,
    status,
    usable,
    retry: () => query.refetch(),
    loading: query.isPending,
    confirming: !!removal && removal === status?.revision,
    setRemoval,
  };
}
