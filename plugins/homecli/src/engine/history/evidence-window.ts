import { errors } from "@huhu/contracts";
import {
  WorkbenchHistoryWindowInput,
  type WorkbenchHistoryRow,
  type WorkbenchHistorySource,
  type WorkbenchHistoryTarget,
  type WorkbenchHistoryWindow,
} from "../../shared/native-history.js";
import { launchHash } from "../launch-binding.js";
import { historyEvidenceMessage } from "./transcript.js";

export type HistoryFile = {
  row: WorkbenchHistoryRow;
  file: string;
  profile: string;
  size: number;
  read(offset: number, length: number): Promise<Buffer | undefined>;
};
export type HistoryFiles = (
  target: WorkbenchHistoryTarget,
  signal?: AbortSignal,
  source?: WorkbenchHistorySource,
) => Promise<{ files: HistoryFile[]; limited: boolean }>;

const pageBytes = 256 * 1024;
const maxQuoteBytes = 24 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });
const cursorPattern = /^([a-f0-9]{64})\.(\d{1,15})\.([01])$/u;

export class NativeHistory {
  constructor(private readonly files: HistoryFiles) {}

  async list(target: WorkbenchHistoryTarget, signal?: AbortSignal) {
    const { files, limited } = await this.files(target, signal);
    return { entries: files.map(({ row }) => row), limited };
  }

  async resolve(source: WorkbenchHistorySource, signal?: AbortSignal) {
    const { files } = await this.files(source, signal, source);
    const found = files.find(({ row }) => row.sourceId === source.sourceId);
    if (!found) return { state: "missing" as const };
    if (found.row.sourceRevision !== source.sourceRevision) return { state: "changed" as const };
    return { state: "exact" as const, found };
  }

  async read(
    input: WorkbenchHistoryWindowInput,
    authorize: (source: WorkbenchHistorySource) => boolean | Promise<boolean>,
    signal?: AbortSignal,
  ): Promise<WorkbenchHistoryWindow> {
    const { source, cursor, limit = 25, tail } = WorkbenchHistoryWindowInput.parse(input);
    const permitted = async () => {
      signal?.throwIfAborted();
      if (!(await authorize(source))) throw errors.permissionDenied("原生历史来源授权已撤销");
      signal?.throwIfAborted();
    };
    await permitted();
    const key = launchHash(source);
    const page = cursor === undefined ? undefined : cursorPattern.exec(cursor);
    if (cursor !== undefined && page?.[1] !== key) throw errors.invalidInput("游标与选定主机、原生来源或修订不匹配");
    let offset = page ? Number(page[2]) : 0;
    let discarding = page?.[3] === "1";
    const result: WorkbenchHistoryWindow = { source, state: "exact", fragments: [], cursor: null, omissions: [] };
    const resolved = await this.resolve(source, signal);
    if (resolved.state !== "exact") {
      await permitted();
      return { ...result, state: resolved.state };
    }
    const { found } = resolved;
    if (found.row.partial) return { ...result, state: "partial" };
    if (tail && !page && found.size > pageBytes) {
      offset = found.size - pageBytes;
      discarding = true;
    }
    if (offset > found.size) throw errors.invalidInput("游标超出原生来源范围");
    if (offset && !discarding) {
      const boundary = await found.read(offset - 1, 1);
      await permitted();
      if (!boundary) return { ...result, state: "changed" };
      if (boundary[0] !== 10) throw errors.invalidInput("游标未指向原生事件边界");
    }
    const length = Math.min(pageBytes, found.size - offset);
    const block = await found.read(offset, length);
    await permitted();
    if (!block || block.length !== length) return { ...result, state: "changed" };
    const omissions = new Set<WorkbenchHistoryWindow["omissions"][number]>();
    let start = 0;
    while (start < block.length && (tail || result.fragments.length < limit)) {
      const end = block.indexOf(10, start);
      if (end === -1) {
        const tail = offset + block.length === found.size;
        if (tail) omissions.add("incomplete-line");
        else if (start === 0 || discarding) omissions.add("oversized-line");
        if (tail || start === 0 || discarding) {
          start = block.length;
          discarding = !tail;
        }
        break;
      }
      const lineOffset = offset + start;
      const bytes = block.subarray(start, end);
      start = end + 1;
      if (discarding) {
        omissions.add("oversized-line");
        discarding = false;
        continue;
      }
      try {
        const raw = decoder.decode(bytes);
        if (!raw.trim()) continue;
        const row: unknown = JSON.parse(raw);
        if (!row || typeof row !== "object" || Array.isArray(row)) continue;
        const record = row as Record<string, unknown>;
        const message = historyEvidenceMessage(source.provider, record);
        if (!message) continue;
        if (message.role === "tool" && message.unsupported) omissions.add("tool-result-unsupported");
        let quote = message.text;
        if (!quote) continue;
        if (message.role === "tool" && quote.length > 2_000) {
          omissions.add("tool-result-too-large");
          quote = quote.slice(0, 2_000).replace(/[\uD800-\uDBFF]$/u, "");
        }
        if (Buffer.byteLength(quote) > maxQuoteBytes) {
          omissions.add("oversized-line");
          continue;
        }
        const eventField = (value: unknown) =>
          typeof value === "string" && value.length > 0 && value.length <= 256 ? value : null;
        result.fragments.push({
          eventId: launchHash([source.sourceId, lineOffset, raw]),
          byteOffset: lineOffset,
          nativeEventId: eventField(
            record["uuid"] ??
              record["id"] ??
              (source.provider === "agy" && Number.isSafeInteger(record["step_index"])
                ? String(record["step_index"])
                : undefined),
          ),
          parentEventId: eventField(record["parentUuid"] ?? record["parentId"]),
          role: message.role,
          quote,
          at: message.at,
        });
        if (tail && result.fragments.length > limit) result.fragments.shift();
      } catch {
        omissions.add("unreadable-line");
      }
    }
    offset += start;
    result.omissions = [...omissions];
    result.state = omissions.size ? "partial" : "exact";
    result.cursor = offset < found.size ? `${key}.${offset}.${discarding ? 1 : 0}` : null;
    return result;
  }
}
