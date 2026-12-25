import { z } from "zod";
import { SyncScopeSelection } from "./sync-scope.js";

const sha = z.string().regex(/^[0-9a-f]{64}$/u);
export const ScopeReceiveBookId = z.uuidv4();
export const ScopeReceivePreview = z.strictObject({
  id: z.uuidv4(),
  remote: z.string().min(1),
  ref: z.string().regex(/^refs\/huhu\/explicit-scope-v1\/[0-9a-f]{64}$/u),
  commit: z.string().regex(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u),
  selection: SyncScopeSelection,
  files: z
    .array(
      z.strictObject({
        path: z.string(),
        category: z.enum(["ledger-records", "ledger-attachments", "mcp-portable"]),
        size: z.number().int().nonnegative(),
        sha256: sha,
      }),
    )
    .min(1)
    .max(20_000),
  indexPresent: z.boolean(),
  books: z.array(
    z.strictObject({ id: ScopeReceiveBookId, hasBody: z.boolean(), attachments: z.number().int().nonnegative() }),
  ),
  portableSources: z
    .array(z.strictObject({ namespace: z.string(), transport: z.enum(["stdio", "streamable-http", "sse"]) }))
    .max(32),
});
export type ScopeReceivePreview = z.infer<typeof ScopeReceivePreview>;
export const ScopeReceivedLedgerArchive = z.strictObject({
  fileName: z.string(),
  base64: z
    .string()
    .min(4)
    .max(4 * Math.ceil((5 * 1024 * 1024) / 3))
    .regex(/^[A-Za-z0-9+/]+={0,2}$/u),
});
export type ScopeReceivedLedgerArchive = z.infer<typeof ScopeReceivedLedgerArchive>;
