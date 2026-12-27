import { createHash } from "node:crypto";
import { HuhuError } from "@huhu/contracts";
import { canonicalJson } from "@huhu/kernel";
import type { HerdrClient } from "@huhu/herdr-client";

// HC 默认观察 10 秒，与客户端的请求超时相同。按键只发送一次，观察结果不代表进程已退出。
export function interruptTerminal(client: HerdrClient, terminal: string, signal?: AbortSignal) {
  return client.call("terminal.interrupt", { terminal, timeout: 2 }, signal);
}

interface CoreIdentity {
  id: string;
  generation: number;
}

export interface Terminal {
  address: string;
  keep?: boolean;
  argv?: string[];
  cwd?: string;
  labels?: Record<string, string>;
  name?: string | null;
  parent?: string | null;
  die_with_parent?: boolean;
  created_ms?: number;
  pid?: number | null;
  state?: string;
  reason?: string | null;
  exit_code?: number | null;
  finished_ms?: number | null;
}

/** A layout commit alone does not confirm retention. A lost keep reply can be reconciled by the same process. */
export async function retainPlacedTerminal(client: HerdrClient, verify: () => Promise<Terminal>, signal?: AbortSignal) {
  try {
    const terminal = await verify();
    if (terminal.keep === true) return;
    try {
      await client.call("terminal.keep", { terminal: terminal.address, keep: true }, signal);
    } catch {
      signal?.throwIfAborted();
    }
    if ((await verify()).keep === true) return;
  } catch {
    // The layout was already saved. An unverified replacement must never receive a second write here.
  }
  throw new HuhuError("RUN_UNKNOWN", "布局已保存，原终端的保留状态仍待核对。", { details: { outcome: "unknown" } });
}

export interface ProcessBinding {
  address: string;
  createdMs: number;
  pid: number;
}

export interface LaunchAttempt {
  id: string;
  core: CoreIdentity;
  addressHint?: string;
  binding?: ProcessBinding;
  issue?: string;
}

export interface LaunchReceipt {
  vaultId: string;
  machineId: string;
  intentHash: string;
  literalIntentHash?: string;
  executionHash: string;
  argvHash: string | null;
  checkoutRoot?: string;
  // An empty attempt means no run was sent or Core explicitly rejected it before creation.
  attempt?: LaunchAttempt;
}

export const launchHash = (value: unknown): string => createHash("sha256").update(canonicalJson(value)).digest("hex");

export async function identifyCore(client: HerdrClient): Promise<CoreIdentity> {
  const hello = await client.call<{ core?: { id?: string }; generation?: number }>("hello", { generation: 1 });
  if (!hello.core?.id || hello.generation !== 1)
    throw new Error("Core did not confirm its identity and protocol generation");
  return { id: hello.core.id, generation: hello.generation };
}

export const sameCore = (a: CoreIdentity, b: CoreIdentity): boolean => a.id === b.id && a.generation === b.generation;

export function launchLabels(
  vaultId: string,
  session: { id: string; spaceId: string; requestId: string; launchReceipt?: LaunchReceipt },
): Record<string, string> {
  const attempt = session.launchReceipt?.attempt;
  return {
    "huhu.vault": vaultId,
    "huhu.space": session.spaceId,
    "huhu.session": session.id,
    "huhu.launch": session.requestId,
    ...(attempt ? { "huhu.launch.generation": attempt.id } : {}),
  };
}

export const hasLaunchLabels = (terminal: Terminal, labels: Record<string, string>): boolean =>
  Object.entries(labels).every(([key, value]) => terminal.labels?.[key] === value);

export function processBinding(terminal: Terminal): ProcessBinding | null {
  const { address, created_ms, pid, reason, state, finished_ms, exit_code } = terminal;
  if (reason === "spawn_pending" || typeof address !== "string" || !address) return null;
  if (typeof created_ms !== "number" || created_ms <= 0 || !Number.isSafeInteger(created_ms)) return null;
  if (typeof pid !== "number" || pid <= 0 || !Number.isSafeInteger(pid)) return null;
  if (state === "live") {
    if (finished_ms !== null || exit_code !== null) return null;
  } else if (state === "finished") {
    if (typeof finished_ms !== "number" || finished_ms < created_ms || !Number.isSafeInteger(finished_ms)) return null;
    if (exit_code !== null && !Number.isSafeInteger(exit_code)) return null;
  } else return null;
  return { address, createdMs: created_ms, pid };
}

export const sameProcess = (a: ProcessBinding, b: ProcessBinding): boolean =>
  a.address === b.address && a.createdMs === b.createdMs && a.pid === b.pid;
