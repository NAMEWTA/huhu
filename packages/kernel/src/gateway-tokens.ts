import { randomBytes, randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
  type Stats,
} from "node:fs";
import path from "node:path";
import {
  AccessKeyCreateInputSchema,
  AccessKeyMetadataSchema,
  HuhuError,
  errors,
  newId,
  type AccessKeyCreateInput,
  type AccessKeyCreateResult,
  type AccessKeyMetadata,
} from "@huhu/contracts";
import { z } from "zod";
import { TokenTable } from "./server/tokens.js";
import type { AuthenticatedAccessKey } from "./server/web-sessions.js";

const StoredKey = AccessKeyMetadataSchema.extend({ hash: z.string().regex(/^[a-f0-9]{64}$/) });
const GatewayDocument = z
  .strictObject({
    format: z.literal(2),
    tokens: z.array(StoredKey),
    mcp: z.strictObject({ enabled: z.boolean(), generation: z.uuidv4() }).optional(),
  })
  .refine(
    ({ tokens }) =>
      new Set(tokens.map(({ id }) => id)).size === tokens.length &&
      new Set(tokens.map(({ hash }) => hash)).size === tokens.length,
  );
type GatewayDocument = z.infer<typeof GatewayDocument>;
type StoredKey = z.infer<typeof StoredKey>;
type Snapshot = { document: GatewayDocument; entry: Stats | undefined };

const fileMessages = {
  unreadable: "无法读取 gateways.json，请在本机检查文件权限",
  "unsafe-file": "gateways.json 必须是当前用户所有的私有普通文件，权限不得宽于 0600",
  "unsupported-format": "gateways.json 使用旧版或未知格式，请备份后在本机删除该文件并重新创建 Key",
  "invalid-format": "gateways.json 的格式 2 内容无效，请修复或在本机备份并删除后重新创建 Key",
  changed: "gateways.json 已在本次操作期间被修改，请重试",
  unwritable: "无法保存 gateways.json，请在本机检查目录及写入权限",
};
type FileProblemReason = keyof typeof fileMessages;

class GatewayFileProblem extends HuhuError {
  constructor(reason: FileProblemReason) {
    super(reason === "changed" ? "VERSION_CONFLICT" : "INVALID_INPUT", fileMessages[reason], { details: { reason } });
  }
}

function sameEntry(a: Stats | undefined, b: Stats | undefined): boolean {
  if (!a || !b) return a === b;
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
}

function assertPrivateFile(entry: Stats): void {
  const uid = process.getuid?.();
  if (!entry.isFile() || (uid !== undefined && (entry.uid !== uid || (entry.mode & 0o7177) !== 0))) {
    throw new GatewayFileProblem("unsafe-file");
  }
}

/** One Vault writer owns the Key file. Active authorizations only derive from validated, persisted records. */
export class GatewayTokens {
  private readonly webKeys = new Map<string, { id: string; lifetime: AbortController }>();
  private mcpLifetime = new AbortController();

  constructor(
    private readonly file: string,
    private readonly table: TokenTable,
    private readonly now: () => Date = () => new Date(),
  ) {
    // A broken store leaves the workbench available for repair. Management reads expose its exact error.
    const document = this.availableDocument();
    for (const key of document?.tokens ?? []) this.activate(key);
  }

  list(): AccessKeyMetadata[] {
    return this.read().document.tokens.map(({ hash: _hash, ...metadata }) => metadata);
  }

  create(input: AccessKeyCreateInput): AccessKeyCreateResult {
    const draft = AccessKeyCreateInputSchema.safeParse(input);
    if (!draft.success) throw errors.invalidInput("创建访问 Key 需要名称和明确用途");
    const previous = this.read();
    const token = `huhu_${randomBytes(24).toString("base64url")}`;
    const key: StoredKey = {
      ...draft.data,
      id: newId("cap").replace(/^cap-/, "tok-"),
      createdAt: this.now().toISOString(),
      hash: TokenTable.hashHex(token),
    };
    this.write({ ...previous.document, tokens: [...previous.document.tokens, key] }, previous.entry);
    this.activate(key);
    return { id: key.id, purpose: key.purpose, token };
  }

  /** WebSessions uses this verifier. Tool credentials are resolved through TokenTable. */
  authenticateKey(bearer: string): AuthenticatedAccessKey | null {
    const key = this.webKeys.get(TokenTable.hashHex(bearer));
    return key ? { id: key.id, purpose: "web", signal: key.lifetime.signal } : null;
  }

  revoke(id: string): boolean {
    const previous = this.read();
    const key = previous.document.tokens.find((entry) => entry.id === id);
    if (!key) return false;
    this.write(
      { ...previous.document, tokens: previous.document.tokens.filter((entry) => entry.id !== id) },
      previous.entry,
    );
    if (key.purpose === "tool") {
      this.table.removeHash(key.hash);
    } else {
      const active = this.webKeys.get(key.hash);
      this.webKeys.delete(key.hash);
      active?.lifetime.abort();
    }
    return true;
  }

  mcp(): { enabled: boolean } {
    return { enabled: this.availableDocument()?.mcp?.enabled === true };
  }

  mcpRecoveryGeneration(): string | undefined {
    const mcp = this.availableDocument()?.mcp;
    return mcp?.enabled ? mcp.generation : undefined;
  }

  setMcp(enabled: boolean): void {
    const previous = this.read();
    if ((previous.document.mcp?.enabled ?? false) === enabled) return;
    this.write({ ...previous.document, mcp: { enabled, generation: randomUUID() } }, previous.entry);
    const lifetime = this.mcpLifetime;
    this.mcpLifetime = new AbortController();
    lifetime.abort();
  }

  mcpSignal(): AbortSignal {
    return this.mcpLifetime.signal;
  }

  private activate(key: StoredKey): void {
    if (key.purpose === "tool") this.table.addHash(key.hash, "http", key.id);
    else this.webKeys.set(key.hash, { id: key.id, lifetime: new AbortController() });
  }

  private availableDocument(): GatewayDocument | null {
    try {
      return this.read().document;
    } catch (error) {
      if (error instanceof GatewayFileProblem) return null;
      throw error;
    }
  }

  private read(): Snapshot {
    let entry: Stats;
    let bytes: Buffer;
    try {
      const original = lstatSync(this.file, { throwIfNoEntry: false });
      if (!original) return { document: { format: 2, tokens: [] }, entry: undefined };
      assertPrivateFile(original);
      const fd = openSync(this.file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
      try {
        entry = fstatSync(fd);
        assertPrivateFile(entry);
        if (!sameEntry(entry, original)) throw new GatewayFileProblem("changed");
        bytes = readFileSync(fd);
      } finally {
        closeSync(fd);
      }
    } catch (error) {
      if (error instanceof GatewayFileProblem) throw error;
      throw new GatewayFileProblem("unreadable");
    }
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      throw new GatewayFileProblem("invalid-format");
    }
    if (raw && typeof raw === "object" && !Array.isArray(raw) && (!("format" in raw) || raw.format !== 2)) {
      throw new GatewayFileProblem("unsupported-format");
    }
    const result = GatewayDocument.safeParse(raw);
    if (!result.success) throw new GatewayFileProblem("invalid-format");
    return { document: result.data, entry };
  }

  private write(document: GatewayDocument, expected: Stats | undefined): void {
    const next = GatewayDocument.safeParse(document);
    if (!next.success) throw new GatewayFileProblem("invalid-format");
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      writeFileSync(temporary, JSON.stringify(next.data, null, 2) + "\n", { flag: "wx", mode: 0o600, flush: true });
      if (!sameEntry(expected, lstatSync(this.file, { throwIfNoEntry: false })))
        throw new GatewayFileProblem("changed");
      renameSync(temporary, this.file);
    } catch (error) {
      try {
        rmSync(temporary, { force: true });
      } catch {
        // A failed cleanup cannot publish the staged file or change any active authorization.
      }
      if (error instanceof GatewayFileProblem) throw error;
      throw new GatewayFileProblem("unwritable");
    }
  }
}
