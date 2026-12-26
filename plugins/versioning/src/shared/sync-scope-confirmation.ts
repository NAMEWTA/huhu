import { z } from "zod";
import { SyncScopeSelection } from "./sync-scope.js";

const oid = z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const ref = z.string().regex(/^refs\/huhu\/explicit-scope-v1\/[a-f0-9]{64}$/u);
export const SCOPE_MANIFEST_PATH = ".huhu/explicit-scope/v1/manifest.json";
export const ScopeSendConfirmation = z.strictObject({
  id: z.uuidv4(),
  revision: z.string(),
  remote: z.string().min(1),
  ordinaryBranch: z.string().min(1),
  ref,
  previous: oid.nullable(),
  selection: SyncScopeSelection,
  sourceRevisions: z.strictObject({ ledger: digest.nullable(), mcp: digest.nullable() }),
  planned: z
    .array(
      z.strictObject({
        path: z.string(),
        category: z.enum(["ledger-records", "ledger-attachments", "mcp-portable"]),
        source: z.enum(["owner-snapshot", "projection", "portable"]),
        detail: z.string(),
      }),
    )
    .min(1)
    .max(20_000),
  manifestPath: z.literal(SCOPE_MANIFEST_PATH),
});
export type ScopeSendConfirmation = z.infer<typeof ScopeSendConfirmation>;

export const ScopeSendReceipt = z.strictObject({
  id: z.uuidv4(),
  remote: z.string().min(1),
  ref,
  previous: oid.nullable(),
  candidate: oid,
  selection: SyncScopeSelection,
  files: z.number().int().min(1).max(20_000),
  phase: z.enum(["unknown", "confirmed", "not-sent"]),
});
export type ScopeSendReceipt = z.infer<typeof ScopeSendReceipt>;
