import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { KnowledgeId, KnowledgeVaultPath, errors } from "@huhu/contracts";
import { type VaultFiles } from "@huhu/vault";
import { z } from "zod";
import type { HistoryEntry, HistorySource } from "./history.js";

export const MANAGED_VERSIONS = ".huhu/history/managed-versions/";
export type ResolveManagedHistory = (path: string) => { id?: string; blocked: boolean } | undefined;
const version = z.strictObject({
  id: z.string().regex(/^[a-f0-9]{64}$/),
  at: z.iso.datetime(),
  source: z.enum(["edit", "restore", "checkpoint", "sync", "external"]),
  title: z.string().nullable(),
  path: KnowledgeVaultPath,
  size: z.int().nonnegative(),
  body: z.string(),
  bytesHash: z.string().regex(/^[a-f0-9]{64}$/),
});
type Version = z.infer<typeof version>;
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const summary = ({ body: _body, bytesHash: _hash, ...entry }: Version): HistoryEntry => entry;
const newestFirst = (left: Version, right: Version) =>
  right.at.localeCompare(left.at) || right.id.localeCompare(left.id);

export class ManagedHistory {
  constructor(
    private readonly files: VaultFiles,
    private readonly now: () => Date,
  ) {}

  private directory(id: string) {
    return MANAGED_VERSIONS + KnowledgeId.parse(id);
  }

  private *versions(id: string): Generator<Version> {
    const directory = this.directory(id);
    if (!this.files.exists(directory)) return;
    for (const entry of readdirSync(this.files.abs(directory), { withFileTypes: true })) {
      if (!entry.isFile() || !/^[a-f0-9]{64}\.json$/.test(entry.name)) continue;
      const file = this.files.read(directory + "/" + entry.name);
      if (file) yield version.parse(JSON.parse(file.bytes.toString("utf8")));
    }
  }

  timeline(id: string, permits: (bytes: Buffer) => boolean) {
    return [...this.versions(id)]
      .filter((row) => {
        const bytes = Buffer.from(row.body, "base64");
        return hash(bytes) === row.bytesHash && permits(bytes);
      })
      .sort(newestFirst)
      .map(summary);
  }

  async record(
    entityId: string,
    relative: string,
    bytes: Uint8Array,
    source: HistorySource,
    title: string | null,
    intent?: string,
  ) {
    const at = this.now().toISOString();
    const body = Buffer.from(bytes);
    const bytesHash = hash(body);
    const id = hash(JSON.stringify([entityId, intent ?? randomUUID(), bytesHash]));
    const path = this.directory(entityId) + "/" + id + ".json";
    if (this.files.exists(path)) return null;
    let last: Version | undefined;
    for (const row of this.versions(entityId)) {
      if (!last || newestFirst(row, last) < 0) last = row;
    }
    if (!title && last?.bytesHash === bytesHash && last.path === relative) return null;
    const row = version.parse({
      id,
      at,
      source,
      title,
      path: relative,
      size: body.length,
      bytesHash,
      body: body.toString("base64"),
    });
    await this.files.write(path, Buffer.from(JSON.stringify(row)), { expectedVersion: null });
    return summary(row);
  }

  read(entityId: string, id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw errors.notFound("该版本不存在");
    const file = this.files.read(this.directory(entityId) + "/" + id + ".json");
    if (!file) throw errors.notFound("该版本不存在");
    const row = version.parse(JSON.parse(file.bytes.toString("utf8")));
    const bytes = Buffer.from(row.body, "base64");
    if (hash(bytes) !== row.bytesHash) throw errors.notFound("该版本不存在");
    return bytes.toString("utf8");
  }

  purge(ids: ReadonlySet<string>) {
    const aliases = new Set<string>();
    for (const id of ids) {
      const directory = this.directory(id);
      if (!this.files.exists(directory)) continue;
      for (const row of [...this.versions(id)].sort(newestFirst)) {
        aliases.add(row.path);
        const relative = directory + "/" + row.id + ".json";
        const object = this.files.abs(relative);
        if (lstatSync(object, { throwIfNoEntry: false })?.nlink !== 1)
          throw errors.permissionDenied("历史对象文件不再独立");
        this.files.guardSynchronousCommit([relative]);
        rmSync(object, { force: true });
      }
      if (readdirSync(this.files.abs(directory)).length) throw errors.permissionDenied("仍有待清理的受管版本");
      rmdirSync(this.files.abs(directory));
    }
    return aliases;
  }
}
