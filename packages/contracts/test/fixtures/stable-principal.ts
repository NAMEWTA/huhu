import type { Caller, stablePrincipal } from "@huhu/contracts";

export const STABLE_PRINCIPAL_EXAMPLES = [
  { caller: "web:session-a", subject: "tok-keya01", expected: ["web", "tok-keya01"] },
  { caller: "web:session-b", subject: "tok-keya01", expected: ["web", "tok-keya01"] },
  { caller: "web:session-c", subject: "tok-keyb01", expected: ["web", "tok-keyb01"] },
  { caller: "desktop", subject: "local-owner", expected: ["desktop", "local-owner"] },
  { caller: "cli", subject: "local-script", expected: ["cli", "local-script"] },
  { caller: "http", subject: "tok-tool01", expected: ["http", "tok-tool01"] },
  { caller: "mcp", subject: "mcp-session", expected: ["mcp", "mcp-session"] },
  { caller: "plugin:tasks", subject: "task-dispatch", expected: ["plugin:tasks", "task-dispatch"] },
] as const satisfies readonly { caller: Caller; subject: string; expected: ReturnType<typeof stablePrincipal> }[];
