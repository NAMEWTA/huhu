import type { SessionEngine } from "./DocumentSession.js";

const endpoints = {
  "notes.read": "vault.agents.readText",
  "notes.save": "vault.agents.saveText",
  "notes.draft.get": "vault.agents.draft.get",
  "notes.draft.save": "vault.agents.draft.save",
  "notes.draft.discard": "vault.agents.draft.discard",
} as const;

/** This adapter is chosen only by the authenticated, explicitly opened
 * workbench skill editor. The ordinary document session machinery still owns
 * every save, conflict, draft, reconnection and exit. */
export function agentsSessionEngine(engine: SessionEngine): SessionEngine {
  return {
    ...(engine.onSnapshot && { onSnapshot: engine.onSnapshot.bind(engine) }),
    call<T>(capability: string, input: unknown, options?: Parameters<SessionEngine["call"]>[2]) {
      if (!Object.hasOwn(endpoints, capability)) return Promise.reject(new Error("技能文本会话不支持此操作"));
      return engine.call<T>(endpoints[capability as keyof typeof endpoints], input, options);
    },
  };
}
