import { stripVTControlCharacters } from "node:util";
import type { StdioServerParameters } from "@modelcontextprotocol/sdk/client/stdio.js";

export const stderrLimit = 4096;
const masked = "[已脱敏]";
// Parse a complete option name before classifying it. In particular "key"
// alone is sensitive, but it is not a wildcard suffix for database fields.
function credentialName(name: string) {
  const words = name
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .split(/[-_.\s]+/);
  const last = words.at(-1);
  if (last === "key")
    return words.length === 1 || /^(?:api|access|private|secret|auth|signing|encryption)$/.test(words.at(-2)!);
  return /^(?:token|secret|pass|password|passwd|authorization|cookie|apikey|accesstoken|clientsecret)$/.test(
    last ?? "",
  );
}

function credentialOption(value: string): { inline: string | undefined } | undefined {
  const text = stripVTControlCharacters(value);
  for (const match of text.matchAll(/(?:^|[\s"'?&{,=])(-{1,2})?(api key|[a-z][\w.-]*)["']?(?=\s|[:=]|$)/gi)) {
    const [, flag, name] = match;
    const tail = text.slice(match.index + match[0].length);
    if (!flag && !/^\s*[:=]/.test(tail)) continue;
    if (!credentialName(name!)) continue;
    const inline = tail
      .replace(/^\s*[:=]?\s*/, "")
      .trim()
      .replace(/^["']|["']$/g, "");
    return { inline: inline || undefined };
  }
  const auth = /\b(?:bearer|basic)\s+(\S+)/i.exec(text);
  if (auth) return { inline: auth[1] };
  if (/https?:\/\/[^\s/]*@/i.test(text)) return { inline: text };
  return undefined;
}

export function secretArgument(value: string) {
  return !!credentialOption(value);
}
const credentials =
  /authorization|bearer|basic\b|token|secret|pass(?:word|wd)?\b|api[\s_-]*key|cookie|private[\s_-]*key/i;

// Retain a bounded prefix so neither a split header nor a long line can expose
// the tail of a secret. Only publish whole, filtered lines after decoding.
export class StderrCapture {
  private readonly prefix = Buffer.alloc(stderrLimit);
  private length = 0;
  private overflow = false;

  append(chunk: Buffer) {
    const copied = chunk.copy(this.prefix, this.length);
    this.length += copied;
    this.overflow ||= copied < chunk.length;
  }

  finish(parameters: StdioServerParameters, eof: boolean) {
    // Never decode a partial UTF-8 sequence or release a secret prefix.
    this.overflow ||= !eof;
    const bytes = this.prefix.subarray(0, this.length);
    const end = this.overflow ? bytes.lastIndexOf(10) + 1 : this.length;
    const text = bytes.toString("utf8", 0, end);
    this.prefix.fill(0);
    const args = parameters.args ?? [];
    const secrets = [
      ...Object.values(parameters.env ?? {}),
      ...args.flatMap((value, index) => {
        const option = credentialOption(value);
        if (option) return [option.inline ?? args[index + 1]];
        return value.startsWith("-") ? [] : [value];
      }),
    ]
      .flatMap((value) => value?.split(/\r?\n/) ?? [])
      .filter((value) => value && value.length <= stderrLimit);
    const lines: string[] = [];
    let size = 0;
    let hideNext = false;
    let continuation = false;
    let privateKey = false;
    for (const raw of stripVTControlCharacters(text).split(/\r?\n/)) {
      const line = raw.replaceAll(/\p{Cc}/gu, " ");
      if (/-----BEGIN .*PRIVATE KEY-----/.test(line)) privateKey = true;
      const sensitive: boolean =
        privateKey || credentials.test(line) || secretArgument(line) || (continuation && /^\s/.test(line));
      if (/-----END .*PRIVATE KEY-----/.test(line)) privateKey = false;
      continuation = sensitive;
      const hidden =
        sensitive ||
        hideNext ||
        secrets.some((value) => line.includes(value)) ||
        /(?:^|\s)[\w+/=-]{32,}(?:\s|$)/.test(line);
      hideNext =
        (sensitive && /(?:[:=]|--[\w-]+|bearer|basic|token|authorization|api[ _-]?key|password)\s*$/i.test(line)) ||
        (hideNext && !line.trim());
      const output = hidden ? masked : line;
      size += Buffer.byteLength(output) + (lines.length ? 1 : 0);
      if (size > stderrLimit) {
        this.overflow = true;
        break;
      }
      lines.push(output);
    }
    return {
      stderr: lines.join("\n").trim() || (this.overflow && this.length ? masked : ""),
      truncated: this.overflow,
    };
  }
}
