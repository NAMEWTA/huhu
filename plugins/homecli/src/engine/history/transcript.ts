import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { HistoryEntry } from "./scanner.js";

/** 历史会话的只读记录：只取对话文本（用户/助手），工具调用与思考过程不展示。 */
export interface TranscriptMessage {
  role: "user" | "assistant";
  text: string;
  at: string | null;
}

export interface Transcript {
  messages: TranscriptMessage[];
  /** 文件太大或消息太多，只展示了最近的一部分。 */
  truncated: boolean;
}

/** 最多读取文件尾部这么多字节；记录是追加写入的，最近的对话在尾部。 */
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_MESSAGES = 200;
const MAX_TEXT = 8000;

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function blocksText(content: unknown, types: string[]): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const out: string[] = [];
  for (const b of content) {
    const r = obj(b);
    const t = r && types.includes(String(r["type"])) ? str(r["text"]) : null;
    if (t) out.push(t);
  }
  return out.join("\n");
}

/** 环境注入、命令包装不是对话内容。 */
function meaningful(t: string): boolean {
  const s = t.trim();
  return (
    s !== "" &&
    !/^<(command-|local-command|system-reminder|environment_context|user_instructions)/.test(s) &&
    !s.startsWith("# AGENTS.md") &&
    !s.startsWith("Caveat:")
  );
}

function readTail(file: string | number): { text: string; cut: boolean } {
  const fd = typeof file === "number" ? file : openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    const len = Math.min(size, MAX_BYTES);
    const buf = Buffer.alloc(len);
    let got = 0;
    while (got < len) {
      const n = readSync(fd, buf, got, len - got, size - len + got);
      if (n === 0) break;
      got += n;
    }
    let text = buf.subarray(0, got).toString("utf8");
    const cut = size > len;
    if (cut) text = text.slice(text.indexOf("\n") + 1); // 第一行可能被截断
    return { text, cut };
  } finally {
    if (typeof file === "string") closeSync(fd);
  }
}

function piBranch(entries: Record<string, unknown>[]): { entries: Record<string, unknown>[]; incomplete: boolean } {
  const byId = new Map<string, Record<string, unknown>>();
  let leaf: string | null = null;
  for (const entry of entries) {
    const id = entry["type"] !== "session" && Object.hasOwn(entry, "parentId") ? str(entry["id"]) : null;
    if (!id) continue;
    if (byId.has(id)) return { entries: [], incomplete: true };
    byId.set(id, entry);
    leaf = id;
  }
  if (!leaf) return { entries, incomplete: false };
  const branch: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  while (leaf) {
    const entry = byId.get(leaf);
    if (!entry || seen.has(leaf)) return { entries: branch.reverse(), incomplete: true };
    branch.push(entry);
    seen.add(leaf);
    leaf = str(entry["parentId"]);
  }
  return { entries: branch.reverse(), incomplete: false };
}

export function readTranscript(provider: HistoryEntry["provider"], file: string | number): Transcript {
  const { text, cut } = readTail(file);
  const records: Record<string, unknown>[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let r: Record<string, unknown> | null;
    try {
      r = obj(JSON.parse(line));
    } catch {
      continue;
    }
    if (r) records.push(r);
  }
  const visible = provider === "pi" ? piBranch(records) : { entries: records, incomplete: false };
  const messages: TranscriptMessage[] = [];
  for (const row of visible.entries) {
    const message = historyMessage(provider, row);
    if (message)
      messages.push({
        ...message,
        text: message.text.length > MAX_TEXT ? `${message.text.slice(0, MAX_TEXT)}…` : message.text,
      });
  }
  const truncated = cut || visible.incomplete || messages.length > MAX_MESSAGES;
  return { messages: messages.slice(-MAX_MESSAGES), truncated };
}

export function historyMessage(
  provider: HistoryEntry["provider"],
  r: Record<string, unknown>,
): TranscriptMessage | undefined {
  let role: "user" | "assistant" | null = null;
  let body = "";
  if (provider === "claude") {
    if ((r["type"] !== "user" && r["type"] !== "assistant") || r["isMeta"] === true || r["isSidechain"] === true)
      return undefined;
    role = r["type"];
    body = blocksText(obj(r["message"])?.["content"], ["text"]);
  } else if (provider === "codex") {
    const p = obj(r["payload"]);
    if (
      r["type"] !== "response_item" ||
      !p ||
      p["type"] !== "message" ||
      (p["role"] !== "user" && p["role"] !== "assistant")
    )
      return undefined;
    role = p["role"];
    body = blocksText(p["content"], ["input_text", "output_text", "text"]);
  } else if (provider === "agy") {
    if (r["type"] !== "USER_INPUT" && r["type"] !== "PLANNER_RESPONSE") return undefined;
    role = r["type"] === "USER_INPUT" ? "user" : "assistant";
    body = blocksText(r["content"], ["text"]);
  } else {
    const message = obj(r["message"]);
    if (r["type"] !== "message" || (message?.["role"] !== "user" && message?.["role"] !== "assistant"))
      return undefined;
    role = message["role"];
    body = blocksText(message["content"], ["text"]);
  }
  if (!role || !meaningful(body)) return undefined;
  return { role, text: body, at: str(r["timestamp"] ?? r["created_at"]) };
}

type EvidenceMessage = TranscriptMessage | { role: "tool"; text: string; at: string | null; unsupported: boolean };
const recallEcho = /^\s*(?:\[CONTEXT (?:COMPACTION|SUMMARY)\]|<!--\s*knowledge:)/iu;
const outputTextTypes = ["text", "input_text", "output_text"];

export function historyEvidenceMessage(
  provider: HistoryEntry["provider"],
  record: Record<string, unknown>,
): EvidenceMessage | undefined {
  const message = obj(record["message"]);
  const payload = obj(record["payload"]);
  const type = record["type"];

  let outputs: unknown[] = [];
  if (
    provider === "codex" &&
    type === "response_item" &&
    payload &&
    ["function_call_output", "custom_tool_call_output", "mcp_tool_call_output"].includes(String(payload["type"]))
  ) {
    outputs = [payload["output"] ?? obj(payload["result"])?.["content"]];
  } else if (
    provider === "claude" &&
    type === "user" &&
    record["isMeta"] !== true &&
    record["isSidechain"] !== true &&
    Array.isArray(message?.["content"])
  ) {
    outputs = message["content"].flatMap((item: unknown) => {
      const block = obj(item);
      return block?.["type"] === "tool_result" ? [block["content"]] : [];
    });
  } else if (provider === "pi" && type === "message" && message?.["role"] === "toolResult") {
    outputs = [message["content"]];
  }
  if (!outputs.length) {
    const visible = historyMessage(provider, record);
    return visible && !recallEcho.test(visible.text) ? visible : undefined;
  }
  let unsupported = false;
  const pieces = outputs.flatMap((output) => {
    if (typeof output === "string") return [output];
    if (Array.isArray(output)) {
      return output.flatMap((item: unknown) => {
        const block = obj(item);
        if (block && outputTextTypes.includes(String(block["type"])) && typeof block["text"] === "string")
          return [block["text"]];
        unsupported = true;
        return [];
      });
    }
    unsupported = true;
    return [];
  });
  const text = pieces.filter((piece) => meaningful(piece) && !recallEcho.test(piece)).join("\n");
  if (!text && !unsupported) return undefined;
  const at = str(record["timestamp"]) ?? str(message?.["timestamp"]);
  return { role: "tool", text, at, unsupported };
}
