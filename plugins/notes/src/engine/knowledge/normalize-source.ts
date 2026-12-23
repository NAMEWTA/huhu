import { createHash } from "node:crypto";
import { constants, type BigIntStats } from "node:fs";
import { lstat, open } from "node:fs/promises";
import path from "node:path/posix";
import { HuhuError, KnowledgeSourceCoverage, type KnowledgeAnchor, type KnowledgeSource } from "@huhu/contracts";
import { parseFrontmatter, resolveReadableAsset } from "@huhu/vault";
import type { z } from "zod";

type Format = KnowledgeSource["format"];
type Coverage = z.infer<typeof KnowledgeSourceCoverage>;

const TEXT_LIMIT = 10 * 1024 * 1024;
const FORMATS: Readonly<Record<string, Format>> = {
  ".md": "markdown",
  ".txt": "text",
  ".pdf": "pdf",
  ".docx": "docx",
  ".xlsx": "xlsx",
  ".pptx": "pptx",
  ".png": "image",
  ".jpeg": "image",
  ".jpg": "image",
  ".webp": "image",
  ".eml": "mail",
};
const UTF8 = new TextDecoder("utf-8", { fatal: true });

export type NormalizedSource = {
  contentHash: string;
  normalizedTextHash: string | null;
  coverage: Coverage;
  text?: string;
};
export type SourceParser = {
  version: string;
  parse(bytes: Uint8Array): Promise<{ text: string; covered: KnowledgeAnchor[]; missing: Coverage["missing"] }>;
};

export function hashKnowledgeBytes(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function vaultEvidenceRoot(contentHash: string): string {
  return "evd-" + hashKnowledgeBytes("source:" + contentHash);
}

export function detectSourceFormat(rel: string): Format {
  return FORMATS[path.extname(rel).toLowerCase()] ?? "other";
}

function coverage(state: Coverage["state"], parserVersion: string | null, reason?: string): Coverage {
  return { state, parserVersion, indexedByName: true, covered: [], missing: reason ? [{ reason }] : [] };
}

function sameFile(a: BigIntStats, b: BigIntStats): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}

export async function normalizeVaultSource(
  root: string,
  rel: string,
  format: Format,
  parser?: SourceParser,
): Promise<NormalizedSource> {
  const absolute = resolveReadableAsset(root, rel);
  const file = await open(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await file.stat({ bigint: true });
    if (!before.isFile()) throw new HuhuError("INVALID_INPUT", "资料来源必须是文件");
    const plain = format === "markdown" || format === "text";
    const capture = (plain || parser) && before.size <= TEXT_LIMIT;
    const chunks: Buffer[] = [];
    const hash = createHash("sha256");
    const buffer = Buffer.allocUnsafe(256 * 1024);
    let remaining = before.size;
    while (remaining > 0n) {
      const { bytesRead } = await file.read(
        buffer,
        0,
        Number(remaining > BigInt(buffer.length) ? BigInt(buffer.length) : remaining),
        null,
      );
      if (!bytesRead) break;
      const part = buffer.subarray(0, bytesRead);
      hash.update(part);
      if (capture) chunks.push(Buffer.from(part));
      remaining -= BigInt(bytesRead);
    }
    const currentPath = resolveReadableAsset(root, rel);
    if (
      remaining !== 0n ||
      currentPath !== absolute ||
      !sameFile(before, await file.stat({ bigint: true })) ||
      !sameFile(before, await lstat(currentPath, { bigint: true }))
    ) {
      throw new HuhuError("VERSION_CONFLICT", "读取时来源发生变化", { details: { reason: "SOURCE_CHANGED" } });
    }
    const contentHash = hash.digest("hex");
    const base = { contentHash, normalizedTextHash: null };
    if (!capture) {
      if (format === "other") return { ...base, coverage: coverage("unsupported", null, "unsupported-format") };
      return {
        ...base,
        coverage: coverage("raw-only", null, before.size > TEXT_LIMIT ? "text-limit" : "parser-unavailable"),
      };
    }
    const bytes = Buffer.concat(chunks);
    if (plain) {
      try {
        const text = UTF8.decode(bytes).replace(/\r\n?/g, "\n");
        if (text.includes("\0")) throw new Error("binary");
        const ready = coverage("text-ready", "utf8-1");
        if (bytes.length) ready.covered.push({ kind: "bytes", range: { start: 0, end: bytes.length } });
        return { contentHash, normalizedTextHash: hashKnowledgeBytes(text), text, coverage: ready };
      } catch {
        return { ...base, coverage: coverage("failed", "utf8-1", "invalid-utf8") };
      }
    }
    try {
      const result = await parser!.parse(bytes);
      const parsed = KnowledgeSourceCoverage.parse({
        state: result.missing.length ? "partially-parsed" : "extracted",
        parserVersion: parser!.version,
        indexedByName: true,
        covered: result.covered,
        missing: result.missing,
      });
      return { contentHash, normalizedTextHash: hashKnowledgeBytes(result.text), text: result.text, coverage: parsed };
    } catch {
      return { ...base, coverage: coverage("failed", parser!.version, "parse-failed") };
    }
  } finally {
    await file.close();
  }
}

/** Knowledge metadata uses the top-level YAML property. */
export function knowledgeSourceTags(text: string): string[] {
  const tags = parseFrontmatter(text).data["tags"];
  if (typeof tags === "string") return tags.trim() ? [tags.trim()] : [];
  return Array.isArray(tags)
    ? [...new Set(tags.flatMap((tag: unknown) => (typeof tag === "string" && tag.trim() ? [tag.trim()] : [])))]
    : [];
}
