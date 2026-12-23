import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const auditRecordSchema = z.object({
  at: z.string(),
  entry: z.string(),
  capability: z.string(),
  code: z.string(),
  ms: z.number(),
  mcp: z
    .object({
      operation: z.string(),
      requestId: z.string(),
      subject: z.string(),
      session: z.string(),
      result: z.string().optional(),
      sourceId: z.string().optional(),
      sourceName: z.string().optional(),
      upstreamEntry: z.string().optional(),
      publicEntry: z.string().optional(),
      catalogRevision: z.number().optional(),
      configRevision: z.number().optional(),
    })
    .optional(),
});
export type AuditRecord = z.infer<typeof auditRecordSchema>;

const MAX_RECORDS = 500;

/** Metadata for external calls. Parameters and results are never stored. */
export class GatewayAudit {
  private rows = 0;
  private records: AuditRecord[] = [];
  private needsNewline = false;

  constructor(private readonly file?: string) {
    if (file && existsSync(file)) {
      const text = readFileSync(file, "utf8");
      this.needsNewline = text.length > 0 && !text.endsWith("\n");
      const lines = text.split("\n").filter(Boolean);
      this.rows = lines.length;
      this.records = lines
        .flatMap((l) => {
          try {
            const row = auditRecordSchema.safeParse(JSON.parse(l));
            return row.success ? [row.data] : [];
          } catch {
            return [];
          }
        })
        .slice(-MAX_RECORDS);
    }
  }

  add(r: AuditRecord): void {
    this.records.push(r);
    const overflow = this.records.length > MAX_RECORDS;
    if (overflow) this.records = this.records.slice(-MAX_RECORDS);
    if (this.file) {
      mkdirSync(path.dirname(this.file), { recursive: true });
      if (this.rows >= MAX_RECORDS + MAX_RECORDS / 4) {
        // Keep the last complete window if writing its replacement is interrupted.
        const stage = this.file + "." + randomUUID() + ".tmp";
        try {
          writeFileSync(stage, this.records.map((x) => JSON.stringify(x)).join("\n") + "\n", {
            flag: "wx",
            mode: 0o600,
            flush: true,
          });
          renameSync(stage, this.file);
          this.rows = this.records.length;
        } finally {
          rmSync(stage, { force: true });
        }
      } else {
        const separator = this.needsNewline ? "\n" : "";
        this.needsNewline = true;
        appendFileSync(this.file, separator + JSON.stringify(r) + "\n", { mode: 0o600 });
        this.rows++;
      }
      this.needsNewline = false;
    }
  }

  list(): AuditRecord[] {
    return [...this.records];
  }

  clear(): void {
    this.records = [];
    this.rows = 0;
    if (this.file && existsSync(this.file)) writeFileSync(this.file, "");
    this.needsNewline = false;
  }
}
