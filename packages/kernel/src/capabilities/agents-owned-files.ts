import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import {
  assertWorkbenchAgentsCreatePath,
  assertWorkbenchAgentsOwnedName,
  directoryIdentity,
  OperationLog,
  readWorkbenchAgentsText,
  type Vault,
  versionOf,
} from "@huhu/vault";
import { z } from "zod";

const LIMIT = 4 * 1024 * 1024;
const HOME = ".huhu/local/workbench-agent-files";
const Kind = z.enum(["workbench-agents-create", "workbench-agents-save"]);
const Pointer = z.strictObject({
  vaultId: z.string(),
  path: z.string(),
  recordId: z.uuid(),
  operationId: z.string().regex(/^agents-owned-[a-f0-9-]{36}$/),
  kind: Kind,
});
type Pointer = z.infer<typeof Pointer>;
const Draft = z.strictObject({
  path: z.string(),
  recordId: z.uuid(),
  draftId: z.uuid(),
  text: z.string(),
  baseVersion: z.string(),
  savedAt: z.iso.datetime(),
  outcome: z.literal("unknown").optional(),
});
type Draft = z.infer<typeof Draft>;
type DraftInput = Pick<Draft, "text" | "baseVersion" | "outcome"> & {
  expectedDraftVersion?: string | null | undefined;
};

const pointerPath = (relative: string) => `${HOME}/${createHash("sha256").update(relative).digest("hex")}.json`;

function textBytes(text: string): Buffer {
  const bytes = Buffer.from(text, "utf8");
  if (bytes.length > LIMIT || text.includes("\0") || bytes.toString("utf8") !== text)
    throw errors.invalidInput("仅支持 4 MiB 内的 UTF-8 技能文本");
  return bytes;
}

/** Kernel-owned, local-only source proofs. No mutable Vault-provided skill
 * catalogue or client declaration confers ownership. Reuse the durable write
 * transaction and its actual recorded publication identity. */
export class AgentsOwnedFiles {
  private readonly operations: OperationLog;
  constructor(private readonly vault: Vault) {
    this.operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  }

  private localRecord(relative: string, missing = false): string {
    let current = realpathSync(this.vault.root);
    for (const [index, part] of relative.split("/").entries()) {
      current = path.join(current, part);
      const info = lstatSync(current, { bigint: true, throwIfNoEntry: false });
      if (!info) {
        if (!missing) throw errors.notFound("技能文本来源记录不存在");
        continue;
      }
      const leaf = index === relative.split("/").length - 1;
      if (leaf ? !info.isFile() || info.nlink !== 1n : !info.isDirectory())
        throw errors.permissionDenied("技能文本来源记录不可用");
      if (realpathSync(current) !== current) throw errors.permissionDenied("技能文本来源记录不可用");
    }
    if (this.vault.files.abs(relative) !== current) throw errors.permissionDenied("技能文本来源记录不可用");
    return current;
  }

  private readLocalRecord(relative: string, limit: number) {
    const absolute = this.localRecord(relative, true);
    const before = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
    if (!before) return null;
    if (!before.isFile() || before.nlink !== 1n || before.size > BigInt(limit))
      throw errors.permissionDenied("技能来源或草稿记录不可读取");
    const same = (stat: BigIntStats) =>
      stat.isFile() &&
      stat.nlink === 1n &&
      stat.dev === before.dev &&
      stat.ino === before.ino &&
      stat.birthtimeNs === before.birthtimeNs &&
      stat.size === before.size &&
      stat.mtimeNs === before.mtimeNs &&
      stat.ctimeNs === before.ctimeNs;
    const handle = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      if (!same(fstatSync(handle, { bigint: true }))) throw errors.permissionDenied("技能来源或草稿记录已改变");
      const bytes = Buffer.alloc(Number(before.size));
      let offset = 0;
      while (offset < bytes.length) {
        const count = readSync(handle, bytes, offset, bytes.length - offset, offset);
        if (!count) break;
        offset += count;
      }
      if (
        offset !== bytes.length ||
        !same(fstatSync(handle, { bigint: true })) ||
        !same(lstatSync(this.localRecord(relative), { bigint: true }))
      )
        throw errors.permissionDenied("技能来源或草稿记录已改变");
      return { bytes, version: versionOf(bytes) };
    } finally {
      closeSync(handle);
    }
  }

  private proof(relative: string, requireBody: boolean): { record: Pointer; version: string } | undefined {
    try {
      if (requireBody) assertWorkbenchAgentsCreatePath(this.vault.root, relative);
      else assertWorkbenchAgentsOwnedName(relative);
      const pointer = pointerPath(relative);
      const file = this.readLocalRecord(pointer, 4096);
      if (!file) return;
      const record = Pointer.parse(JSON.parse(file.bytes.toString("utf8")));
      if (record.vaultId !== this.vault.id || record.path !== relative) return;
      if (!this.operations.ownsCommittedWrite(record.operationId, record.kind, pointer, file.version)) return;
      if (requireBody && !this.operations.ownsCommittedWrite(record.operationId, record.kind, relative)) return;
      return { record, version: file.version };
    } catch {
      return;
    }
  }

  isOwned(relative: string): boolean {
    return !!this.proof(relative, true);
  }

  private draftLocation(relative: string) {
    const proof = this.proof(relative, false);
    if (!proof) throw errors.permissionDenied("技能草稿没有本机创建来源");
    return { recordId: proof.record.recordId, path: `${HOME}/${proof.record.recordId}.draft.json` };
  }

  private draftRecord(relative: string, location = this.draftLocation(relative)) {
    const file = this.readLocalRecord(location.path, 32 * 1024 * 1024);
    if (!file) return null;
    const draft = Draft.parse(JSON.parse(file.bytes.toString("utf8")));
    if (draft.path !== relative || draft.recordId !== location.recordId)
      throw errors.permissionDenied("技能草稿来源已改变");
    textBytes(draft.text);
    return { draft, version: file.version };
  }

  getDraft(relative: string, authorize: () => void) {
    authorize();
    const found = this.draftRecord(relative);
    authorize();
    if (!found) return null;
    const { path: _path, recordId: _recordId, draftId: _draftId, ...content } = found.draft;
    return { ...content, version: found.version };
  }

  async saveDraft(relative: string, input: DraftInput, authorize: () => void) {
    authorize();
    this.vault.assertWritable();
    textBytes(input.text);
    const location = this.draftLocation(relative);
    const before = this.draftRecord(relative, location)?.version ?? null;
    if (input.expectedDraftVersion !== undefined && input.expectedDraftVersion !== before)
      throw errors.versionConflict(before ?? "");
    const draft: Draft = {
      path: relative,
      recordId: location.recordId,
      draftId: randomUUID(),
      text: input.text,
      baseVersion: input.baseVersion,
      savedAt: new Date().toISOString(),
      ...(input.outcome !== undefined && { outcome: input.outcome }),
    };
    const check = () => {
      authorize();
      if (this.draftLocation(relative).recordId !== location.recordId)
        throw errors.permissionDenied("技能草稿来源已改变");
      this.localRecord(location.path, true);
    };
    const result = await this.vault.files.write(location.path, Buffer.from(JSON.stringify(draft)), {
      expectedVersion: before,
      beforeCommit: check,
    });
    return { ok: true as const, version: result.version };
  }

  async discardDraft(relative: string, expectedVersion: string, authorize: () => void) {
    authorize();
    this.vault.assertWritable();
    const location = this.draftLocation(relative);
    const before = this.draftRecord(relative, location)?.version ?? null;
    if (before !== expectedVersion) throw errors.versionConflict(before ?? "");
    const check = () => {
      authorize();
      if (this.draftLocation(relative).recordId !== location.recordId)
        throw errors.permissionDenied("技能草稿来源已改变");
      this.localRecord(location.path);
    };
    await this.operations.run(
      "agents-draft-" + randomUUID(),
      "workbench-agents-draft-discard",
      [{ action: "delete", path: location.path, expectedVersion }],
      { beforeCommit: check, beforeFinalize: authorize },
    );
    return { ok: true as const };
  }

  async create(relative: string, authorize: () => void) {
    authorize();
    this.vault.assertWritable();
    const location = assertWorkbenchAgentsCreatePath(this.vault.root, relative);
    const parent = directoryIdentity(location.parent);
    if (lstatSync(location.absolute, { throwIfNoEntry: false })) throw errors.nameConflict(relative);
    const pointer = pointerPath(relative);
    if (lstatSync(this.localRecord(pointer, true), { throwIfNoEntry: false })) throw errors.nameConflict(relative);
    const check = () => {
      authorize();
      this.vault.assertWritable();
      const live = assertWorkbenchAgentsCreatePath(this.vault.root, relative);
      if (live.parent !== location.parent || directoryIdentity(live.parent) !== parent)
        throw errors.permissionDenied("技能文本目录已改变");
      this.localRecord(pointer, true);
    };
    const operationId = "agents-owned-" + randomUUID();
    const record: Pointer = {
      vaultId: this.vault.id,
      path: relative,
      recordId: randomUUID(),
      operationId,
      kind: "workbench-agents-create",
    };
    const bytes = Buffer.alloc(0);
    await this.operations.run(
      operationId,
      record.kind,
      [
        { action: "write", path: relative, bytes, expectedVersion: null },
        { action: "write", path: pointer, bytes: Buffer.from(JSON.stringify(record)), expectedVersion: null },
      ],
      {
        retainCommitProof: true,
        exclusiveCreateMove: true,
        beforeCommit: check,
        beforePublish: check,
        beforeFinalize: authorize,
      },
    );
    if (!this.isOwned(relative)) throw errors.permissionDenied("技能文本已创建，但无法核对当前来源");
    return { path: relative, version: versionOf(bytes) };
  }

  async save(relative: string, text: string, expectedVersion: string, authorize: () => void) {
    authorize();
    this.vault.assertWritable();
    const previous = this.proof(relative, true);
    if (!previous) throw errors.permissionDenied("当前技能文件没有可信本机创建来源");
    const file = readWorkbenchAgentsText(this.vault.files, relative);
    if (file.version !== expectedVersion) throw errors.versionConflict(file.version);
    const bytes = textBytes(text);
    const location = assertWorkbenchAgentsCreatePath(this.vault.root, relative);
    const parent = directoryIdentity(location.parent);
    const pointer = pointerPath(relative);
    const current = () => {
      authorize();
      this.vault.assertWritable();
      const live = assertWorkbenchAgentsCreatePath(this.vault.root, relative);
      if (live.parent !== location.parent || directoryIdentity(live.parent) !== parent)
        throw errors.permissionDenied("技能文本目录已改变");
      this.localRecord(pointer);
    };
    const beforeBody = () => {
      current();
      const proof = this.proof(relative, true);
      if (!proof || proof.version !== previous.version || proof.record.operationId !== previous.record.operationId)
        throw errors.permissionDenied("当前技能文件来源已改变");
    };
    const operationId = "agents-owned-" + randomUUID();
    const record: Pointer = { ...previous.record, kind: "workbench-agents-save", operationId };
    await this.operations.run(
      operationId,
      record.kind,
      [
        { action: "write", path: relative, bytes, expectedVersion },
        {
          action: "write",
          path: pointer,
          bytes: Buffer.from(JSON.stringify(record)),
          expectedVersion: previous.version,
        },
      ],
      {
        retainCommitProof: true,
        exclusiveCreateMove: true,
        beforeCommit: beforeBody,
        beforePublish: (index) => (index === 0 ? beforeBody() : current()),
        beforeFinalize: authorize,
      },
    );
    const next = this.proof(relative, true);
    if (next?.record.operationId !== operationId) throw errors.permissionDenied("技能文本保存后来源已改变");
    const saved = readWorkbenchAgentsText(this.vault.files, relative);
    const version = versionOf(bytes);
    if (saved.version !== version) throw errors.versionConflict(saved.version);
    // Only after the replacement and its proof are both committed. Failure to
    // retire an old proof cannot revoke or misreport the confirmed new write.
    try {
      this.operations.releaseCommitProof(previous.record.operationId);
    } catch (error) {
      console.error("[huhu] old agents receipt retirement deferred", error);
    }
    return { version };
  }
}
