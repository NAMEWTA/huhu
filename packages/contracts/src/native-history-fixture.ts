import { type NativeHistoryReader, type NativeHistorySource, type NativeHistoryWindow } from "./native-history.js";
import { errors } from "./errors.js";

/** Consumer fixture for #18 M5. The reader has the same authorization and cursor boundary as the Engine port. */
export function createNativeHistoryConsumerFixture() {
  const hosts = ["host-box", "host-lab"] as const;
  const sources = hosts.map((machineId, index): NativeHistorySource => ({
    vaultId: "vault-fixture",
    coreId: "fixture-engine-core",
    machineId,
    spaceId: `space-${index}`,
    spaceRevision: 1,
    provider: "codex",
    profileId: `${index + 1}`.repeat(64),
    nativeSessionId: "019a7c31-2b9e-7c12-85fd-98abc0123500",
    sourceId: `${index + 3}`.repeat(64),
    sourceRevision: `${index + 5}`.repeat(64),
  }));
  const records = [
    ["box 原句一：同一会话 ID 的 box 正文。", "box 原句二：另一个证据窗口。"],
    ["lab 原句一：同一会话 ID 的 lab 正文。", "lab 原句二：另一个证据窗口。"],
  ];
  const allowed = new Set(sources.map(({ sourceId }) => sourceId));
  const reader: NativeHistoryReader = {
    async read({ source, cursor }, authorize, signal): Promise<NativeHistoryWindow> {
      signal?.throwIfAborted();
      if (!(await authorize(source)) || !allowed.has(source.sourceId))
        throw errors.permissionDenied("原生历史来源授权已撤销");
      signal?.throwIfAborted();
      const index = sources.findIndex((item) =>
        Object.entries(item).every(([key, value]) => source[key as keyof NativeHistorySource] === value),
      );
      const blank = { source, cursor: null, fragments: [], omissions: [] };
      if (index < 0) return { ...blank, state: "missing" };
      const nextCursor = `${source.sourceId}.128.0`;
      if (cursor !== undefined && cursor !== nextCursor) throw errors.invalidInput("游标来源不匹配");
      const position = cursor ? 1 : 0;
      return {
        ...blank,
        state: "exact",
        cursor: position ? null : nextCursor,
        fragments: [
          {
            eventId: `${index * 2 + position + 7}`.repeat(32).padStart(64, "0"),
            byteOffset: position * 128,
            nativeEventId: `${source.machineId}-${position}`,
            parentEventId: position ? `${source.machineId}-0` : null,
            role: position ? "assistant" : "user",
            quote: records[index]![position]!,
            at: "2026-11-30T08:10:00.000Z",
          },
        ],
      };
    },
  };
  return { reader, sources, revoke: (sourceId: string) => allowed.delete(sourceId) };
}
