import type { Caller } from "@huhu/contracts";
import { MAX_CONCURRENT_PER_TOKEN } from "./ingress.js";
import { McpRecoveryStore, type McpRecoveryOptions, type RecoveryBinding } from "./mcp-recovery.js";
import type { TaskMcpCredential } from "./task-mcp.js";

const maxSessionsPerCredential = 16;
const maxSessions = 128;
const maxConcurrentPerSession = 8;

export interface McpPrincipalRegistry {
  hasPrincipal(caller: Caller, subject: string): boolean;
}

/** The Engine adds the actual listener instance after bind and removes it before shutdown. */
export class McpRegistries implements McpPrincipalRegistry {
  private readonly active = new Set<McpPrincipalRegistry>();

  add(registry: McpPrincipalRegistry): void {
    this.active.add(registry);
  }

  remove(registry: McpPrincipalRegistry): void {
    this.active.delete(registry);
  }

  hasPrincipal(caller: Caller, subject: string): boolean {
    for (const registry of this.active) {
      if (registry.hasPrincipal(caller, subject)) return true;
    }
    return false;
  }
}

export interface McpSessionResourceOptions {
  /** Stable physical Vault identity used for durable operation and recovery bindings. */
  vaultInstance?: string;
  mcpRecovery?: McpRecoveryOptions;
}

export type McpRecovery = { store: McpRecoveryStore; binding: RecoveryBinding };
type SessionSlot = { ok: true; release(): void } | { ok: false; reason: "already-active" | "quota" };

/** One Vault shares recovery storage, logical session claims and credential quotas across listeners. */
export class McpSessionResources {
  private readonly recovery: McpRecoveryStore | undefined;
  private readonly sessions = new Map<string, string>();
  private readonly inflight = new Map<string | AbortSignal, number>();

  constructor(private readonly options: McpSessionResourceOptions = {}) {
    if (options.mcpRecovery && options.vaultInstance)
      this.recovery = new McpRecoveryStore(options.mcpRecovery.directory);
  }

  get vaultInstance(): string | undefined {
    return this.options.vaultInstance;
  }

  recoveryFor(credential: TaskMcpCredential): McpRecovery | undefined {
    const { vaultInstance, mcpRecovery } = this.options;
    if (credential.task || !vaultInstance || !this.recovery) return undefined;
    const generation = mcpRecovery?.generation();
    if (generation)
      return { store: this.recovery, binding: { generation, vaultInstance, credentialId: credential.credentialId } };
  }

  claimSession(credentialId: string, subject: string): SessionSlot {
    if (this.sessions.has(subject)) return { ok: false, reason: "already-active" };
    const siblings = [...this.sessions.values()].filter((id) => id === credentialId).length;
    if (siblings >= maxSessionsPerCredential || this.sessions.size >= maxSessions)
      return { ok: false, reason: "quota" };
    this.sessions.set(subject, credentialId);
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        this.sessions.delete(subject);
      },
    };
  }

  reserveRequest(credentialId: string, signal?: AbortSignal): (() => void) | undefined {
    const parentCount = this.inflight.get(credentialId) ?? 0;
    const childCount = signal ? (this.inflight.get(signal) ?? 0) : 0;
    if (parentCount >= MAX_CONCURRENT_PER_TOKEN || childCount >= maxConcurrentPerSession) return undefined;
    this.inflight.set(credentialId, parentCount + 1);
    if (signal) this.inflight.set(signal, childCount + 1);
    return () => {
      this.releaseRequest(credentialId);
      if (signal) this.releaseRequest(signal);
    };
  }

  private releaseRequest(key: string | AbortSignal): void {
    const remaining = (this.inflight.get(key) ?? 1) - 1;
    if (remaining > 0) this.inflight.set(key, remaining);
    else this.inflight.delete(key);
  }
}
