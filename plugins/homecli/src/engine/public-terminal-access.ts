import type { CapabilityContext, PublicTerminalAccess, WebSessionGeneration } from "@huhu/kernel";
import { sessionGeneration, type OnSessionCreated, type SessionsService } from "./sessions.js";
import type { SessionTerminalBridge } from "./terminal-bridge.js";

export function createPublicTerminalAccess({
  sessions,
  bridge,
  principal,
  vaultId,
  signal,
}: {
  sessions: SessionsService;
  bridge: SessionTerminalBridge;
  principal: WebSessionGeneration["principal"] | undefined;
  vaultId: string;
  signal: AbortSignal;
}): PublicTerminalAccess & { onLaunch(context: CapabilityContext): OnSessionCreated | undefined } {
  const owned = new WeakMap<AbortSignal, Map<string, { terminalId: string; generation: string }>>();

  function live(caller: CapabilityContext["caller"], subject: string) {
    if (signal.aborted || !caller.startsWith("web:")) return;
    const session = principal?.(caller, subject);
    if (
      session?.caller === caller &&
      session.subject === subject &&
      session.vaultId === vaultId &&
      !session.signal.aborted
    )
      return session;
  }

  function ownerOf(id: string, viewer: Parameters<PublicTerminalAccess["ownerOf"]>[1]) {
    const owner = live(viewer.caller, viewer.subject);
    if (!owner || owner.signal !== viewer.signal) return;
    const binding = owned.get(owner.signal)?.get(id);
    if (!binding) return;
    const session = sessions.find(id);
    if (
      session?.state === "running" &&
      session.terminalId === binding.terminalId &&
      sessionGeneration(session) === binding.generation
    ) {
      return { caller: owner.caller, subject: owner.subject };
    }
  }

  return {
    onLaunch({ caller, subject }) {
      const owner = subject && live(caller, subject);
      if (!owner) return;
      return (session) => {
        const generation = sessionGeneration(session);
        if (
          !generation ||
          session.state !== "running" ||
          !session.terminalId ||
          live(owner.caller, owner.subject)?.signal !== owner.signal
        )
          return;
        let bindings = owned.get(owner.signal);
        if (!bindings) {
          bindings = new Map();
          owned.set(owner.signal, bindings);
          owner.signal.addEventListener("abort", () => owned.delete(owner.signal), { once: true, signal });
        }
        bindings.set(session.id, { terminalId: session.terminalId, generation });
      };
    },
    ownerOf,
    bridge(id, ws, opts, viewer) {
      if (!ownerOf(id, viewer)) return false;
      return bridge(id, ws, opts, viewer.signal);
    },
  };
}
