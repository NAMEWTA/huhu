import { stripVTControlCharacters } from "node:util";
import type { StdioServerParameters } from "@modelcontextprotocol/sdk/client/stdio.js";

export const stderrLimit = 4096;
const masked = "[已脱敏]";
const credentialFlag = /(?:^|[\s"'?&_-])(?:token|secret|pass(?:word|wd)?|api[-_ ]?key|key|authorization|cookie)["']?(?:\s|[:=]|$)|\b(?:bearer|basic)\s+|https?:\/\/[^\s/]*@/i;
export function secretArgument(value: string) {
  return credentialFlag.test(stripVTControlCharacters(value));
}
const credentials = /authorization|bearer|basic\b|token|secret|pass(?:word|wd)?\b|api[\s_-]*key|cookie|private[\s_-]*key/i;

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

  finish(parameters: StdioServerParameters) {
    let text = this.prefix.toString("utf8", 0, this.length);
    this.prefix.fill(0);
    if (this.overflow) text = text.slice(0, text.lastIndexOf("\n") + 1);
    const args = parameters.args ?? [];
    const secrets = [
      ...Object.values(parameters.env ?? {}),
      ...args.flatMap((value, index) => {
        if (secretArgument(value)) return [value.slice(value.indexOf("=") + 1), args[index + 1]];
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
      const sensitive = privateKey || credentials.test(line) || credentialFlag.test(line) || (continuation && /^\s/.test(line));
      if (/-----END .*PRIVATE KEY-----/.test(line)) privateKey = false;
      continuation = sensitive;
      const hidden = sensitive || hideNext || secrets.some((value) => line.includes(value)) || /(?:^|\s)[\w+/=-]{32,}(?:\s|$)/.test(line);
      hideNext = (sensitive && /(?:[:=]|--[\w-]+|bearer|basic|token|authorization|api[ _-]?key|password)\s*$/i.test(line)) || (hideNext && !line.trim());
      const output = hidden ? masked : line;
      size += Buffer.byteLength(output) + (lines.length ? 1 : 0);
      if (size > stderrLimit) {
        this.overflow = true;
        break;
      }
      lines.push(output);
    }
    return { stderr: lines.join("\n").trim() || (this.overflow ? masked : ""), truncated: this.overflow };
  }
}
