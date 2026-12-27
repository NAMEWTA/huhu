import { z } from "zod";
import type { GitAuthSummary, VersioningAuth } from "./remote-auth.js";

export const syncOid = z
  .string()
  .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u)
  .nullable();
export const SyncComparison = z.object({
  revision: z.string(),
  branch: z.string(),
  local: syncOid,
  remote: syncOid,
  base: syncOid,
});
export type SyncComparison = z.infer<typeof SyncComparison>;
export const SyncTarget = z.strictObject({
  repositoryId: z.string(),
  head: z.string().nullable(),
  remote: z.string(),
  branch: z.string(),
  authRevision: z.uuidv4().nullable(),
});
export type SyncTarget = z.infer<typeof SyncTarget>;
export const SyncMode = z.enum(["pull", "push", "sync"]);
export type SyncMode = z.infer<typeof SyncMode>;
const OutgoingHistory = z.strictObject({ commits: z.array(syncOid.unwrap()), paths: z.array(z.string()) });
export const SyncConfirmation = z.strictObject({
  id: z.uuidv4(),
  mode: SyncMode,
  remote: z.string(),
  branch: z.string(),
  localBranch: z.string(),
  willCommitWorktree: z.boolean(),
  integration: z.enum(["none", "fast-forward", "merge"]),
  outgoing: OutgoingHistory,
});
export interface SyncPreview {
  confirmation?: z.infer<typeof SyncConfirmation>;
  comparison: SyncComparison;
  push: string[];
  skipped: { path: string; reason: string }[];
  pull: string[];
  ahead: number;
  behind: number;
}

// Only the workbench receives these immutable, one-use approval coordinates.
export const PushHeadApproval = z.strictObject({
  id: z.uuidv4(),
  revision: z.string(),
  repositoryId: z.string(),
  remote: z.string(),
  branch: z.string(),
  localBranch: z.string(),
  authRevision: z.string().nullable(),
  head: syncOid.unwrap(),
  upstream: syncOid,
});
export type PushHeadApproval = z.infer<typeof PushHeadApproval>;
export const PushHeadPreview = OutgoingHistory.extend({ approval: PushHeadApproval });
export type PushHeadPreview = z.infer<typeof PushHeadPreview>;
export const PushHeadResult = z.strictObject({
  head: syncOid.unwrap(),
  remoteHead: syncOid.unwrap(),
  pushed: z.literal(true),
  pulled: z.literal(false),
  committed: z.literal(false),
});
export type PushHeadResult = z.infer<typeof PushHeadResult>;
export type HeadNetwork =
  | { id: string; operation: "read" | "hydrate"; priorOrigin?: string | null | undefined }
  | { id: string; operation: "send" };
export type NetworkAuth = { scope: VersioningAuth; summary: GitAuthSummary };
