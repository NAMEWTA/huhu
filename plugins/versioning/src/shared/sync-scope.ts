import { z } from "zod";

export const SyncScopeSelection = z.strictObject({
  includeLedgerRecords: z.boolean(),
  includeLedgerAttachments: z.boolean(),
  includeMcpPortable: z.boolean(),
});
export type SyncScopeSelection = z.infer<typeof SyncScopeSelection>;
export const DEFAULT_SYNC_SCOPE: Readonly<SyncScopeSelection> = {
  includeLedgerRecords: false,
  includeLedgerAttachments: false,
  includeMcpPortable: false,
};
export const SyncScopeDestination = z.strictObject({
  remote: z.string(),
  branch: z.string(),
  status: z.enum(["matched", "not-bound", "mismatch"]),
});
export type SyncScopeDestination = z.infer<typeof SyncScopeDestination>;
export const SyncScopePreviewSchema = z.strictObject({
  selection: SyncScopeSelection,
  revision: z.string(),
  head: z.string().nullable(),
  destination: SyncScopeDestination,
  sourceRevisions: z.strictObject({
    ledger: z
      .string()
      .regex(/^[0-9a-f]{64}$/u)
      .nullable(),
    mcp: z
      .string()
      .regex(/^[0-9a-f]{64}$/u)
      .nullable(),
  }),
  planned: z
    .array(
      z.strictObject({
        path: z.string(),
        category: z.enum(["default", "ledger-records", "ledger-attachments", "mcp-portable"]),
        source: z.enum(["default", "owner-snapshot", "projection", "portable"]),
        detail: z.string(),
      }),
    )
    .max(20000),
  skipped: z.array(z.strictObject({ path: z.string(), reason: z.string() })).max(20000),
  notices: z.array(z.string()),
  // A local proposal is not an authorization and cannot be sent.
  draftOnly: z.literal(true),
});
export type SyncScopePreview = z.infer<typeof SyncScopePreviewSchema>;
export const MCP_PORTABLE_SYNC_PATH = ".huhu/mcp-portable/sources.json";
