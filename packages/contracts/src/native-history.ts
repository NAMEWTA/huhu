import { z } from "zod";

const id = z.string().min(1).max(256);
const revision = z.string().regex(/^[a-f0-9]{64}$/u);
export const NativeHistoryProvider = z.enum(["codex", "claude", "pi"]);
export const NativeHistoryTarget = z.strictObject({
  machineId: id,
  spaceId: id,
  spaceRevision: z.int().positive(),
  provider: NativeHistoryProvider,
});
export const NativeHistorySource = NativeHistoryTarget.extend({
  vaultId: id,
  coreId: id.nullable(),
  profileId: revision,
  nativeSessionId: id,
  sourceId: revision,
  sourceRevision: revision,
});
export const NativeHistoryRow = NativeHistorySource.extend({
  title: z.string(),
  updatedAt: z.string(),
  cwd: z.string(),
});
export const NativeHistoryWindowInput = z.strictObject({
  source: NativeHistorySource,
  cursor: z.string().max(180).optional(),
  limit: z.int().min(1).max(40).optional(),
});
export const NativeHistoryFragment = z.strictObject({
  eventId: revision,
  byteOffset: z.int().nonnegative(),
  nativeEventId: id.nullable(),
  parentEventId: id.nullable(),
  role: z.enum(["user", "assistant", "tool"]),
  quote: z.string().min(1),
  at: z.string().nullable(),
});
export const NativeHistoryWindow = z.strictObject({
  source: NativeHistorySource,
  state: z.enum(["exact", "partial", "missing", "changed"]),
  fragments: z.array(NativeHistoryFragment),
  cursor: z.string().nullable(),
  omissions: z.array(
    z.enum([
      "incomplete-line",
      "oversized-line",
      "unreadable-line",
      "tool-result-too-large",
      "tool-result-unsupported",
    ]),
  ),
});

export const NATIVE_HISTORY_SERVICE = "homecliNativeHistory";
export type NativeHistoryProvider = z.infer<typeof NativeHistoryProvider>;
export type NativeHistoryTarget = z.infer<typeof NativeHistoryTarget>;
export type NativeHistorySource = z.infer<typeof NativeHistorySource>;
export type NativeHistoryRow = z.infer<typeof NativeHistoryRow>;
export type NativeHistoryWindowInput = z.infer<typeof NativeHistoryWindowInput>;
export type NativeHistoryWindow = z.infer<typeof NativeHistoryWindow>;
/** Notes owns the current grant. The provider rechecks it after I/O before disclosing fragments. */
export interface NativeHistoryReader {
  read(
    input: NativeHistoryWindowInput,
    authorize: (source: NativeHistorySource) => boolean | Promise<boolean>,
    signal?: AbortSignal,
  ): Promise<NativeHistoryWindow>;
}
