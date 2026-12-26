import { CapabilityError, createRequestId, type EngineClient } from "../engine-client/client.js";
import type { VaultHostApi } from "../settings/host.js";
import type { ExitApproval } from "../state/exit-participants.js";

export type VaultDestination = { path: string; name: string; demoSource?: string };
type Transfer = "vault.exportPackage" | "vault.importPackage";
type Receipt = {
  capability: string;
  state: string;
  result?: { ok: boolean; data?: { vaultId: string }; error?: { message?: string } };
};

type Attempt = {
  source: string;
  target: string;
  archive: string;
  stage: Transfer;
  intentKey: string;
  sent: boolean;
};
const pending = new WeakMap<EngineClient, Attempt>();
export function pendingDemoTarget(engine: EngineClient | null) {
  return engine ? pending.get(engine)?.target : undefined;
}

class Unconfirmed extends Error {}

async function transfer(engine: EngineClient, attempt: Attempt, input: unknown) {
  const { stage: capability, intentKey } = attempt;
  if (!attempt.sent) {
    attempt.sent = true;
    try {
      return await engine.call<{ vaultId: string }>(capability, input, {
        write: true,
        intentKey,
        idempotencyKey: intentKey,
      });
    } catch (cause) {
      if (cause instanceof CapabilityError && cause.details?.["outcome"] !== "unknown") throw cause;
    }
  }
  const receipt = await engine.readOperation<Receipt>({ capability, intentKey }).catch(() => null);
  if (receipt?.capability === capability) {
    if (receipt.state === "completed" && receipt.result?.ok && receipt.result.data?.vaultId) return receipt.result.data;
    if (receipt.state === "failed" && receipt.result?.ok === false)
      throw new Error(receipt.result.error?.message ?? "另存未完成，请检查目标文件夹。");
  }
  throw new Unconfirmed("另存结果尚未确认。请核对原请求，未重新发送。");
}

/** Use the engine's authorized, consistent backup instead of copying the live database
 * and local credentials. An interrupted request can only be read under its original key. */
export async function saveDemoAs(
  engine: EngineClient | null,
  vault: VaultHostApi,
  approval: ExitApproval,
  source: string,
  target: string,
) {
  if (!engine || engine.endpoint.host.kind !== "desktop") throw new Error("请先恢复桌面引擎连接。");
  const previous = pending.get(engine);
  if (previous && (previous.target !== target || previous.source !== source))
    throw new Unconfirmed("请先核对上一次另存请求。目标文件夹为 " + previous.target);
  const attempt: Attempt = previous ?? {
    source,
    target,
    archive: await vault.reserveDemo(source, target),
    stage: "vault.exportPackage",
    intentKey: createRequestId(),
    sent: false,
  };
  pending.set(engine, attempt);
  const confirm = () => {
    if (!approval.current()) throw new Error("编辑状态已变化，已停止切换。请核对目标文件夹。");
  };
  try {
    if (attempt.stage === "vault.exportPackage") {
      confirm();
      const exported = await transfer(engine, attempt, {
        dest: attempt.archive,
        includeAttachments: true,
        purpose: "backup",
      });
      if (exported.vaultId !== engine.endpoint.vaultId) throw new Error("当前资料库已变化，请重新确认。");
      attempt.stage = "vault.importPackage";
      attempt.intentKey = createRequestId();
      attempt.sent = false;
    }
    confirm();
    const restored = await transfer(engine, attempt, { zipPath: attempt.archive, targetDir: target });
    confirm();
    if (!restored.vaultId || restored.vaultId === engine.endpoint.vaultId) throw new Error("未能确认新资料库身份。");
    pending.delete(engine);
    return vault.finishDemo(attempt.archive, restored.vaultId);
  } catch (cause) {
    if (!(cause instanceof Unconfirmed)) {
      pending.delete(engine);
      await vault.finishDemo(attempt.archive);
    }
    throw cause;
  }
}
