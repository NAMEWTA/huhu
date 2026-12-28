import type { EngineClient } from "@huhu/workbench";
import { z } from "zod";
import type { WorkspaceRun } from "../shared/workspace.js";

const startup = z.strictObject({
  hostIds: z
    .array(z.string().regex(/^host-owned-[a-f0-9]{32}$/u))
    .max(8)
    .refine((ids) => new Set(ids).size === ids.length),
  restore: z.enum(["manual", "last", "all"]),
});
export type StartupPreferences = z.infer<typeof startup>;
export const defaultStartupPreferences: StartupPreferences = { hostIds: [], restore: "manual" };
const key = (vaultId: string) => `huhu.ssh.startup.v1.${vaultId}`;

export function readStartupPreferences(vaultId: string): StartupPreferences {
  try {
    return (
      startup.safeParse(JSON.parse(localStorage.getItem(key(vaultId)) ?? "null")).data ?? defaultStartupPreferences
    );
  } catch {
    return defaultStartupPreferences;
  }
}

type Client = Pick<EngineClient, "vaultId">;
const snapshots = new WeakMap<Client, StartupPreferences>();

// The settings page may save while the startup module is downloading or a revoked read is retried.
// Keep this client's original selection. A new client for the same Vault sees the saved selection.
export function startupForClient(engine: Client): StartupPreferences {
  const snapshot = snapshots.get(engine) ?? readStartupPreferences(engine.vaultId);
  snapshots.set(engine, snapshot);
  return snapshot;
}

export function saveStartupPreferences(engine: Client, values: StartupPreferences) {
  const data = JSON.stringify(startup.parse(values));
  startupForClient(engine);
  localStorage.setItem(key(engine.vaultId), data);
}

export function restoredRuns(policy: StartupPreferences["restore"], runs: readonly WorkspaceRun[], last: string) {
  let panes = 0;
  return runs.filter((run) => {
    if (
      policy === "manual" ||
      (policy === "last" && run.id !== last) ||
      run.source === "external" ||
      !run.panes.every(({ phase }) => phase === "reconnect")
    )
      return false;
    if (panes + run.panes.length > 12) return false;
    panes += run.panes.length;
    return true;
  });
}
