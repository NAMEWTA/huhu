import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  lstatSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";

export interface McpRecoveryOptions {
  directory: string;
  generation(): string | undefined;
}

const recoveryAgeMs = 24 * 60 * 60_000;
const hash = (proof: string) => createHash("sha256").update(proof).digest("hex");
const RecoveryRecords = z.array(
  z.strictObject({
    vaultInstance: z.string(),
    credentialId: z.string(),
    generation: z.string(),
    clientSessionId: z.uuidv4(),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    expiresAt: z.int().positive(),
  }),
);
export type RecoveryRecord = z.infer<typeof RecoveryRecords>[number];
export type RecoveryBinding = Pick<RecoveryRecord, "vaultInstance" | "credentialId" | "generation">;

/** The writable Vault's Engine lock gives this file a single writer. Methods never yield between read and rename. */
export class McpRecoveryStore {
  private readonly file: string;

  constructor(directory: string) {
    this.file = path.join(directory, "mcp-recovery.json");
  }

  private load(binding: RecoveryBinding): RecoveryRecord[] {
    const stat = lstatSync(this.file, { throwIfNoEntry: false });
    if (!stat) return [];
    if (!stat.isFile()) throw new Error("Invalid MCP recovery store");
    const file = openSync(this.file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const opened = fstatSync(file);
      if (!opened.isFile() || (process.getuid && (opened.uid !== process.getuid() || (opened.mode & 0o077) !== 0)))
        throw new Error("MCP recovery store is not private");
      const now = Date.now();
      return RecoveryRecords.parse(JSON.parse(readFileSync(file, "utf8"))).filter(
        (entry) =>
          entry.expiresAt > now &&
          entry.vaultInstance === binding.vaultInstance &&
          entry.generation === binding.generation,
      );
    } finally {
      closeSync(file);
    }
  }

  private save(records: RecoveryRecord[]): void {
    const temp = `${this.file}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temp, JSON.stringify(records), { flag: "wx", mode: 0o600, flush: true });
      renameSync(temp, this.file);
      if (process.platform !== "win32") {
        const dir = openSync(path.dirname(this.file), "r");
        try {
          fsyncSync(dir);
        } finally {
          closeSync(dir);
        }
      }
    } finally {
      rmSync(temp, { force: true });
    }
  }

  lookup(binding: RecoveryBinding, proof: string): RecoveryRecord | undefined {
    const digest = hash(proof);
    return this.load(binding).find((entry) => entry.credentialId === binding.credentialId && entry.digest === digest);
  }

  issue(binding: RecoveryBinding, clientSessionId: string, previous?: RecoveryRecord): string {
    const entries = this.load(binding);
    const index = entries.findIndex(
      (entry) => entry.clientSessionId === clientSessionId && entry.credentialId === binding.credentialId,
    );
    if (previous ? entries[index]?.digest !== previous.digest : index >= 0)
      throw new Error("MCP recovery state changed");
    const proof = randomBytes(32).toString("base64url");
    const record = {
      ...binding,
      clientSessionId,
      digest: hash(proof),
      expiresAt: previous?.expiresAt ?? Date.now() + recoveryAgeMs,
    };
    if (index >= 0) entries[index] = record;
    else entries.push(record);
    this.save(entries);
    return proof;
  }

  revoke(binding: RecoveryBinding, clientSessionId: string): void {
    const entries = this.load(binding);
    const remaining = entries.filter(
      (entry) => entry.clientSessionId !== clientSessionId || entry.credentialId !== binding.credentialId,
    );
    if (remaining.length < entries.length) this.save(remaining);
  }
}
