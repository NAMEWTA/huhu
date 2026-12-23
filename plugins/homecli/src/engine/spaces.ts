import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { HuhuError, errors, newId } from "@huhu/contracts";
import { filesystemIdentity, normalizeRelPath, protectedKindOf } from "@huhu/vault";
import { z } from "zod";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { launchHash } from "./launch-binding.js";
import { targetPath, targetPlatform } from "./target-machine.js";

export type { Space } from "../shared/space.js";

const metadata = {
  id: z.string().regex(/^space-[a-z0-9]+$/),
  name: z.string().trim().min(1),
  createdAt: z.string(),
  revision: z.int().positive(),
  colorSlot: z.int().nonnegative(),
  hidden: z.boolean(),
};
const directorySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("vault") }),
  z.strictObject({ kind: z.literal("relative"), path: z.string() }),
  z.strictObject({ kind: z.literal("external"), bindingId: z.uuid() }),
  z.strictObject({ kind: z.literal("remote"), bindingId: z.uuid() }),
]);
const portableRecord = z.strictObject({ format: z.literal(3), ...metadata, directory: directorySchema });
const localBinding = z.strictObject({
  vault: z.string(),
  vaultStamp: z.string(),
  spaceId: metadata.id,
  root: z.string(),
  rootStamp: z.string(),
});
const taskSpaceId = /^space-task[a-f0-9]{32}$/;
const taskBinding = localBinding.extend({
  vaultId: z.string().min(1),
  taskId: z.string().min(1),
  machineId: z.string(),
  revision: metadata.revision,
  createdAt: metadata.createdAt,
  profile: z.literal("read-only"),
  released: z.boolean(),
});
type TaskBinding = z.infer<typeof taskBinding>;
const remoteBinding = z.strictObject({
  vault: z.string(),
  vaultStamp: z.string(),
  spaceId: metadata.id,
  machineId: z.string().min(1),
  coreId: z.string().min(1),
  root: z.string().min(1),
  os: targetPlatform,
  arch: z.string(),
});
type RemoteBinding = Omit<z.infer<typeof remoteBinding>, "vault" | "vaultStamp" | "spaceId">;
type RemoteSpace = Space & RemoteBinding;
type PortableRecord = z.infer<typeof portableRecord>;
type Directory = z.infer<typeof directorySchema>;
type Binding = z.infer<typeof localBinding>;
type SaveInput = { id?: string; name: string; root: string; expectedRevision?: number };
export type PortableSpaceOptions = { vaultRoot: string; readOnly?: boolean };

function canonicalDirectory(root: string) {
  const real = realpathSync(root);
  if (!statSync(real).isDirectory()) throw errors.invalidInput("工作目录不是文件夹");
  return real;
}

function directoryStamp(root: string) {
  const stat = statSync(root, { bigint: true });
  return JSON.stringify([filesystemIdentity(stat), String(stat.birthtimeNs)]);
}

function relativeWithin(root: string, absolute: string): string | null {
  const relative = path.relative(root, absolute);
  if (path.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${path.sep}`)) return null;
  return relative;
}

function relativeUnder(root: string, absolute: string): string | null {
  const relative = relativeWithin(root, absolute);
  return relative !== null && path.join(root, relative) === absolute ? relative : null;
}

type Anchor = { requested: string; root: string; stamp: string; bindings: string; readOnly: boolean };

/** Space 配置可移植，绝对外部路径只在本地 runtime 保存。 */
export class SpaceStore {
  private readonly dir: string;
  private readonly anchor: Anchor;

  constructor(
    dir: string,
    readonly machineId: string,
    private readonly now: () => Date = () => new Date(),
    options: PortableSpaceOptions = { vaultRoot: path.dirname(dir) },
  ) {
    const requested = path.resolve(options.vaultRoot);
    const root = canonicalDirectory(requested);
    const resolvedDir = path.resolve(dir);
    const relative = relativeUnder(requested, resolvedDir) ?? relativeUnder(root, resolvedDir);
    if (!relative || !/^[a-z0-9_-]+$/i.test(machineId)) throw errors.invalidInput("Space 存储目录无效");
    this.dir = path.join(root, relative);
    this.anchor = {
      requested,
      root,
      stamp: directoryStamp(root),
      bindings: path.join(root, ".huhu", "runtime", machineId, "homecli", "space-bindings"),
      readOnly: options.readOnly ?? false,
    };
  }

  private anchorIsCurrent(anchor: Anchor) {
    try {
      return canonicalDirectory(anchor.requested) === anchor.root && directoryStamp(anchor.root) === anchor.stamp;
    } catch {
      return false;
    }
  }

  /** Do not open member directories through a symlink or Windows junction. Missing members may be created. */
  private safeDirectory(directory: string) {
    const anchor = this.anchor;
    const relative = relativeUnder(anchor.root, directory);
    if (relative === null || !this.anchorIsCurrent(anchor)) return false;
    let current = anchor.root;
    for (const segment of relative ? relative.split(path.sep) : []) {
      current = path.join(current, segment);
      try {
        const info = lstatSync(current);
        if (info.isSymbolicLink() || !info.isDirectory()) return false;
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === "ENOENT";
      }
    }
    return true;
  }

  private file(id: string) {
    return path.join(this.dir, `${id}.json`);
  }

  private records(): PortableRecord[] {
    if (!this.safeDirectory(this.dir) || !existsSync(this.dir)) return [];
    return readdirSync(this.dir, { withFileTypes: true }).flatMap((entry) => {
      if (!entry.isFile() || !entry.name.endsWith(".json")) return [];
      try {
        const parsed = portableRecord.safeParse(JSON.parse(readFileSync(path.join(this.dir, entry.name), "utf8")));
        if (parsed.success && !taskSpaceId.test(parsed.data.id) && entry.name === `${parsed.data.id}.json`)
          return [parsed.data];
      } catch {
        // An unreadable or unsupported row cannot be used for launch.
      }
      return [];
    });
  }

  packageFiles(): Map<string, Buffer> {
    const result = new Map<string, Buffer>();
    for (const record of this.records()) {
      try {
        if (record.directory.kind === "relative" && normalizeRelPath(record.directory.path) !== record.directory.path)
          continue;
      } catch {
        continue;
      }
      result.set(`${record.id}.json`, Buffer.from(JSON.stringify(record) + "\n"));
    }
    const marker = path.join(this.dir, ".default-created");
    if (this.safeDirectory(this.dir) && lstatSync(marker, { throwIfNoEntry: false })?.isFile())
      result.set(".default-created", Buffer.alloc(0));
    return result;
  }

  private withinVault(root: string, anchor: Anchor): Directory | undefined {
    const relative = relativeUnder(anchor.root, root);
    if (relative === "") return { kind: "vault" };
    if (relative === null) return undefined;
    const normalized = relative.split(path.sep).join("/");
    if (normalizeRelPath(normalized) !== normalized) throw errors.pathOutsideVault(normalized);
    return { kind: "relative", path: normalized };
  }

  private readBinding(record: PortableRecord, bindingId: string, anchor: Anchor) {
    if (!this.safeDirectory(anchor.bindings)) return undefined;
    const file = path.join(anchor.bindings, `${bindingId}.json`);
    try {
      if (!lstatSync(file).isFile()) return undefined;
      const match = localBinding.safeParse(JSON.parse(readFileSync(file, "utf8")));
      return match.success &&
        match.data.spaceId === record.id &&
        match.data.vault === anchor.root &&
        match.data.vaultStamp === anchor.stamp
        ? match.data
        : undefined;
    } catch {
      return undefined;
    }
  }

  private project(record: PortableRecord, anchor: Anchor): Space {
    const { directory, format: _format, ...info } = record;
    const base = { ...info, machineId: this.machineId };
    const pending = (reason: "external" | "missing" | "unsafe"): Space => ({
      ...base,
      root: "",
      binding: { status: "needs-binding", reason },
    });
    if (!this.anchorIsCurrent(anchor)) return pending("unsafe");
    if (directory.kind === "remote") {
      const remote = this.readRemoteBinding(record, directory.bindingId, anchor);
      return remote
        ? { ...base, machineId: remote.machineId, root: remote.root, binding: { status: "bound" } }
        : pending("external");
    }
    try {
      let root = anchor.root;
      if (directory.kind === "relative") {
        if (normalizeRelPath(directory.path) !== directory.path) return pending("unsafe");
        const candidate = path.join(root, ...directory.path.split("/"));
        if (!this.safeDirectory(candidate)) return pending("unsafe");
        root = canonicalDirectory(candidate);
        if (root !== candidate) return pending("unsafe");
      }
      if (directory.kind === "external") {
        const binding = this.readBinding(record, directory.bindingId, anchor);
        if (!binding || !path.isAbsolute(binding.root)) return pending("external");
        root = canonicalDirectory(binding.root);
        if (root !== binding.root || directoryStamp(root) !== binding.rootStamp) return pending("unsafe");
      }
      return { ...base, root, binding: { status: "bound" } };
    } catch (error) {
      return pending((error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unsafe");
    }
  }

  private view(record: PortableRecord): Space {
    return this.project(record, this.anchor);
  }

  private isRemote(record: PortableRecord) {
    return record.directory.kind === "remote";
  }

  private nextColorSlot() {
    const occupied = new Set(this.records().map(({ colorSlot }) => colorSlot));
    let slot = 0;
    while (occupied.has(slot)) slot++;
    return slot;
  }

  list(includeRemote = false): Space[] {
    return this.records()
      .filter((record) => includeRemote || !this.isRemote(record))
      .map((record) => this.view(record))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  listRemote(machineId?: string): Space[] {
    return this.records()
      .filter((record) => this.isRemote(record))
      .map((record) => this.view(record))
      .filter((space) => !machineId || space.machineId === machineId);
  }

  private readRemoteBinding(record: PortableRecord, id: string, anchor: Anchor) {
    if (!this.safeDirectory(anchor.bindings)) return undefined;
    try {
      const file = path.join(anchor.bindings, `${id}.json`);
      if (!lstatSync(file).isFile()) return undefined;
      const binding = remoteBinding.parse(JSON.parse(readFileSync(file, "utf8")));
      if (binding.spaceId === record.id && binding.vault === anchor.root && binding.vaultStamp === anchor.stamp)
        return binding;
    } catch {
      // A copied Vault receives a portable workspace that can be bound again.
    }
  }

  remote(id: string, revision: number): RemoteSpace {
    const record = this.record(id);
    if (revision !== record.revision) throw errors.versionConflict(String(record.revision));
    if (record.directory.kind !== "remote") throw errors.invalidInput("请选择绑定到 HC machine 的工作区");
    const binding = this.readRemoteBinding(record, record.directory.bindingId, this.anchor);
    if (!binding) throw new HuhuError("SPACE_INVALID", "工作区的目标机器和目录待绑定");
    const { machineId, coreId, root, os, arch } = binding;
    return { ...this.view(record), machineId, coreId, root, os, arch };
  }

  saveRemote(
    input: { id?: string; revision?: number; name: string },
    remote: RemoteBinding,
    reuseBinding = false,
  ): Space {
    const anchor = this.anchor;
    if (anchor.readOnly) throw errors.readOnlyVault();
    if (!input.name.trim()) throw errors.invalidInput("Space 名称必填");
    const previous = input.id ? this.record(input.id) : undefined;
    if (previous && (previous.directory.kind !== "remote" || input.revision !== previous.revision))
      throw errors.versionConflict(String(previous.revision));
    const duplicate = this.listRemote(remote.machineId).find(
      (space) =>
        space.id !== input.id &&
        spaceCanLaunch(space) &&
        targetPath(remote.os).relative(space.root, remote.root) === "",
    );
    if (duplicate) {
      if (!previous && reuseBinding && this.remote(duplicate.id, duplicate.revision).coreId === remote.coreId)
        return duplicate;
      throw errors.nameConflict("目标机的这个目录已有工作区");
    }
    const id = previous?.id ?? newId("space");
    const bindingId = randomUUID();
    const next: PortableRecord = {
      format: 3,
      id,
      name: input.name.trim(),
      createdAt: previous?.createdAt ?? this.now().toISOString(),
      revision: (previous?.revision ?? 0) + 1,
      colorSlot: previous?.colorSlot ?? this.nextColorSlot(),
      hidden: previous?.hidden ?? false,
      directory: { kind: "remote", bindingId },
    };
    const binding = remoteBinding.parse({ ...remote, spaceId: id, vault: anchor.root, vaultStamp: anchor.stamp });
    this.write(path.join(anchor.bindings, `${bindingId}.json`), JSON.stringify(binding));
    try {
      this.write(this.file(id), JSON.stringify(next));
    } catch (error) {
      this.dropBinding(bindingId);
      throw error;
    }
    if (previous && previous.directory.kind === "remote") this.dropBinding(previous.directory.bindingId);
    return this.view(next);
  }

  private record(id: string): PortableRecord {
    const existing = this.records().find((row) => row.id === id);
    if (!existing) throw errors.notFound(`Space ${id} 不存在`);
    return existing;
  }

  get(id: string): Space {
    if (taskSpaceId.test(id)) {
      const scope = this.taskScope.getStore();
      const space = scope?.id === id && this.taskDirectory(id, scope.taskId, scope.preview);
      if (!space) throw new HuhuError("SPACE_INVALID", "任务临时目录授权已失效");
      return space;
    }
    const record = this.record(id);
    if (this.isRemote(record)) throw errors.notFound(`本机工作区 ${id} 不存在`);
    return this.view(record);
  }

  setHidden(id: string, revision: number, hidden: boolean): Space {
    if (this.anchor.readOnly) throw errors.readOnlyVault();
    const record = this.record(id);
    if (record.revision !== revision) throw errors.versionConflict(String(record.revision));
    if (record.hidden === hidden) return this.view(record);
    const next = { ...record, hidden, revision: revision + 1 };
    this.write(this.file(id), JSON.stringify(next));
    return this.view(next);
  }

  private write(destination: string, contents: string) {
    if (this.anchor.readOnly) throw errors.readOnlyVault();
    const directory = path.dirname(destination);
    const staging = this.anchor.bindings;
    if (!this.safeDirectory(directory) || !this.safeDirectory(staging)) throw errors.pathOutsideVault(directory);
    mkdirSync(directory, { recursive: true });
    mkdirSync(staging, { recursive: true });
    const temp = path.join(staging, `${randomUUID()}.tmp`);
    try {
      writeFileSync(temp, contents, { flag: "wx" });
      renameSync(temp, destination);
    } finally {
      rmSync(temp, { force: true });
    }
  }

  localDirectory(directory: string): string {
    if (!path.isAbsolute(directory)) throw errors.invalidInput("工作目录必须是绝对路径");
    const anchor = this.anchor;
    const requested = path.resolve(directory);
    const member = relativeWithin(anchor.requested, requested) ?? relativeWithin(anchor.root, requested);
    const target = member !== null ? path.join(anchor.root, member) : null;
    if (directory.split(/[\\/]/).includes("..") || (target !== null && !this.safeDirectory(target)))
      throw errors.pathOutsideVault(directory);
    let root: string;
    try {
      root = canonicalDirectory(directory);
    } catch {
      throw errors.invalidInput("工作目录不存在或不是文件夹");
    }
    if (target !== null && relativeUnder(anchor.root, root) === null) throw errors.pathOutsideVault(directory);
    return root;
  }

  // A picker preview has no launch authority and never enters portable Space metadata.
  private taskVaultId: string | undefined;
  setTaskVault(vaultId: string) {
    this.previews.clear();
    this.taskVaultId = vaultId;
  }

  private readonly previews = new Map<string, TaskBinding>();
  private readonly taskScope = new AsyncLocalStorage<{ id: string; taskId: string; preview: boolean }>();

  previewTaskDirectory(directory: string, taskId: string | null): Space {
    if (this.anchor.readOnly) throw errors.readOnlyVault();
    const root = this.localDirectory(directory);
    const registered = this.list().find(
      (space) => space.machineId === this.machineId && spaceCanLaunch(space) && path.relative(space.root, root) === "",
    );
    if (registered) return registered;
    const member = this.withinVault(root, this.anchor);
    if (member?.kind === "relative" && protectedKindOf(member.path)) throw errors.pathOutsideVault(directory);
    if (!this.taskVaultId) throw errors.permissionDenied("请重新打开任务所在的库");
    const spaceId = "space-task" + randomUUID().replaceAll("-", "");
    const binding: TaskBinding = {
      spaceId,
      vaultId: this.taskVaultId,
      taskId: taskId ?? "",
      machineId: this.machineId,
      root,
      rootStamp: directoryStamp(root),
      vault: this.anchor.root,
      vaultStamp: this.anchor.stamp,
      revision: 1,
      createdAt: this.now().toISOString(),
      profile: "read-only",
      released: false,
    };
    // Bound memory for abandoned, unsaved dialogs.
    if (this.previews.size >= 64) this.previews.delete(this.previews.keys().next().value!);
    this.previews.set(spaceId, binding);
    return this.taskView(binding);
  }

  private taskView(binding: TaskBinding): Space {
    const { spaceId: id, root, machineId, createdAt, revision } = binding;
    return {
      id,
      name: path.basename(root) || root,
      root,
      machineId,
      createdAt,
      revision,
      hidden: false,
      colorSlot: 0,
      binding: { status: "bound" },
    };
  }

  private readTaskBinding(id: string): TaskBinding | undefined {
    if (!taskSpaceId.test(id) || !this.safeDirectory(this.anchor.bindings)) return;
    try {
      const file = path.join(this.anchor.bindings, id + ".json");
      if (!lstatSync(file).isFile()) return;
      const row = taskBinding.parse(JSON.parse(readFileSync(file, "utf8")));
      if (
        row.spaceId === id &&
        row.vaultId === this.taskVaultId &&
        row.machineId === this.machineId &&
        row.vault === this.anchor.root &&
        row.vaultStamp === this.anchor.stamp
      )
        return row;
    } catch {
      // Missing, replaced or unreadable bindings never grant access.
    }
  }

  taskDirectoryOwner(id: string): string | undefined {
    const row = this.readTaskBinding(id);
    return row && !row.released ? row.taskId : undefined;
  }

  taskDirectory(id: string, taskId: string, preview = false): Space | undefined {
    if (this.anchor.readOnly) return;
    const row = (preview && this.previews.get(id)) || this.readTaskBinding(id);
    if (!row || row.taskId !== taskId || row.released || !this.anchorIsCurrent(this.anchor)) return;
    try {
      if (this.localDirectory(row.root) === row.root && directoryStamp(row.root) === row.rootStamp)
        return this.taskView(row);
    } catch {
      return;
    }
  }

  bindTaskDirectory(id: string, taskId: string, creating: boolean) {
    const row = this.previews.get(id);
    if (!row || !this.taskDirectory(id, creating ? "" : taskId, true))
      throw errors.invalidInput("临时目录已失效，请在本机重新选择");
    this.write(path.join(this.anchor.bindings, id + ".json"), JSON.stringify(taskBinding.parse({ ...row, taskId })));
    this.previews.delete(id);
  }

  withTaskDirectory<T>(id: string, taskId: string, preview: boolean, run: () => T): T {
    if (!taskSpaceId.test(id)) return run();
    if (!this.taskDirectory(id, taskId, preview))
      throw new HuhuError("SPACE_INVALID", "临时目录已失效，请在原机器重新选择");
    return this.taskScope.run({ id, taskId, preview }, run);
  }

  // Mark detached records unusable immediately. Keep only the identity needed by a living session.
  collectTaskDirectories(referenced: (taskId: string, id: string) => boolean, live: (id: string) => boolean) {
    const dir = this.anchor.bindings;
    if (this.anchor.readOnly || !this.safeDirectory(dir) || !existsSync(dir)) return;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      const row = this.readTaskBinding(id);
      if (!row || (!row.released && referenced(row.taskId, id))) continue;
      if (!live(id)) this.dropBinding(id);
      else if (!row.released) this.write(path.join(dir, name), JSON.stringify({ ...row, released: true }));
    }
  }

  save(input: SaveInput, reuseBinding = false): Space {
    if (this.anchor.readOnly) throw errors.readOnlyVault();
    if (!input.name.trim()) throw errors.invalidInput("Space 名称必填");
    const anchor = this.anchor;
    const root = this.localDirectory(input.root);
    const previous = input.id ? this.record(input.id) : undefined;
    if (previous && this.isRemote(previous)) throw errors.invalidInput("在目标机工作区中修改此绑定");
    if (previous && input.expectedRevision !== undefined && input.expectedRevision !== previous.revision)
      throw errors.versionConflict(String(previous.revision));
    const duplicate = this.list().find(
      (space) => space.id !== input.id && path.relative(space.root, root) === "" && spaceCanLaunch(space),
    );
    if (duplicate) {
      if (!previous && reuseBinding) return duplicate;
      throw errors.nameConflict("这个目录已有 Space，请从左侧打开");
    }
    const info = {
      id: previous?.id ?? newId("space"),
      name: input.name.trim(),
      createdAt: previous?.createdAt ?? this.now().toISOString(),
      revision: (previous?.revision ?? 0) + 1,
    };
    const oldBinding = previous && previous.directory.kind === "external" ? previous.directory.bindingId : undefined;
    const internal = this.withinVault(root, anchor);
    const retainedBinding = previous && oldBinding && this.view(previous).root === root ? oldBinding : undefined;
    const directory: Directory = internal ?? { kind: "external", bindingId: retainedBinding ?? randomUUID() };
    const newBinding =
      directory.kind === "external" && directory.bindingId !== oldBinding ? directory.bindingId : undefined;
    if (newBinding) {
      const local: Binding = {
        vault: anchor.root,
        vaultStamp: anchor.stamp,
        spaceId: info.id,
        root,
        rootStamp: directoryStamp(root),
      };
      this.write(path.join(anchor.bindings, `${newBinding}.json`), JSON.stringify(local));
    }
    const next: PortableRecord = {
      format: 3,
      ...info,
      colorSlot: previous?.colorSlot ?? this.nextColorSlot(),
      hidden: previous?.hidden ?? false,
      directory,
    };
    try {
      this.write(this.file(info.id), JSON.stringify(next, null, 2));
    } catch (error) {
      if (newBinding) this.dropBinding(newBinding);
      throw error;
    }
    if (oldBinding && (directory.kind !== "external" || directory.bindingId !== oldBinding))
      this.dropBinding(oldBinding);
    return this.view(next);
  }

  private dropBinding(bindingId: string) {
    if (this.safeDirectory(this.anchor.bindings)) {
      try {
        rmSync(path.join(this.anchor.bindings, `${bindingId}.json`), { force: true });
      } catch {
        // Stale private bindings cannot be read without their exact portable binding ID.
      }
    }
  }

  delete(id: string): void {
    const record = this.record(id);
    if (this.isRemote(record)) throw errors.notFound(`本机工作区 ${id} 不存在`);
    this.deleteRecord(record);
  }

  deleteRemote(id: string, revision: number): void {
    this.remote(id, revision);
    this.deleteRecord(this.record(id));
  }

  private deleteRecord(record: PortableRecord): void {
    if (this.anchor.readOnly) throw errors.readOnlyVault();
    const { id } = record;
    if (!this.safeDirectory(this.dir)) throw errors.pathOutsideVault(this.dir);
    if (this.safeDirectory(this.anchor.bindings))
      rmSync(path.join(this.anchor.bindings, `${id}.dispatch-write.json`), { force: true });
    rmSync(this.file(id), { force: true });
    if (record.directory.kind === "external" || record.directory.kind === "remote")
      this.dropBinding(record.directory.bindingId);
  }

  ensureDefault(vaultRoot: string, name = "Vault"): Space | null {
    const root = canonicalDirectory(vaultRoot);
    if (root !== this.anchor.root || !this.anchorIsCurrent(this.anchor)) throw errors.pathOutsideVault(vaultRoot);
    const hit = this.list().find((space) => space.root === root);
    const marker = path.join(this.dir, ".default-created");
    if (this.anchor.readOnly || !this.safeDirectory(this.dir) || existsSync(marker)) return hit ?? null;
    const selected = hit ?? this.save({ name, root });
    this.write(marker, "");
    return selected;
  }

  validateForLaunch(id: string, revision: number): Space {
    const space = taskSpaceId.test(id) ? this.get(id) : this.list().find((row) => row.id === id);
    if (!space) throw new HuhuError("SPACE_INVALID", "Space 不存在");
    if (space.revision !== revision)
      throw new HuhuError("SPACE_INVALID", "Space 已变化，请重新选择", {
        details: { currentRevision: space.revision },
      });
    if (!spaceCanLaunch(space))
      throw new HuhuError("SPACE_INVALID", "Space 目录待绑定，请重新选择工作目录", {
        details: { binding: space.binding },
      });
    try {
      canonicalDirectory(space.root);
    } catch {
      throw new HuhuError("SPACE_INVALID", "Space 目录不存在或不可访问");
    }
    return space;
  }

  approveDispatchWrite(id: string, revision: number, allowed: boolean): void {
    if (taskSpaceId.test(id)) throw errors.permissionDenied("任务临时目录仅限只读派遣");
    const space = this.validateForLaunch(id, revision);
    const anchor = this.anchor;
    if (anchor.readOnly) throw errors.readOnlyVault();
    const file = path.join(anchor.bindings, `${space.id}.dispatch-write.json`);
    if (!this.safeDirectory(anchor.bindings)) throw errors.pathOutsideVault(anchor.bindings);
    if (allowed) {
      // Do not make the Vault's own metadata/runtime writable to a model.
      const member = relativeWithin(anchor.root, space.root);
      if (
        relativeWithin(space.root, anchor.root) !== null ||
        (member && protectedKindOf(member.split(path.sep).join("/")))
      )
        throw errors.permissionDenied("选择专用工作目录以批准 Agent 写入");
      if (this.dispatchWriteApproval(space)) return;
      this.write(file, this.dispatchWriteIdentity(space, anchor));
    } else {
      rmSync(file, { force: true });
    }
  }

  private dispatchWriteIdentity(space: Space, anchor: Anchor): string {
    return launchHash([anchor.stamp, space.id, space.revision, space.root, directoryStamp(space.root)]);
  }

  dispatchWriteApproval(
    space: Space,
  ): { root: string; rootIdentity: string; files: { path: string; stamp: string }[] } | undefined {
    const anchor = this.anchor;
    if (anchor.readOnly || !spaceCanLaunch(space) || !this.safeDirectory(anchor.bindings)) return undefined;
    try {
      const file = path.join(anchor.bindings, `${space.id}.dispatch-write.json`);
      if (!lstatSync(file).isFile() || readFileSync(file, "utf8") !== this.dispatchWriteIdentity(space, anchor))
        return undefined;
      const files = [file, this.file(space.id)].map((p) => {
        const stat = statSync(p, { bigint: true });
        return { path: p, stamp: launchHash([p, stat.ino.toString(), stat.size.toString(), stat.mtimeNs.toString()]) };
      });
      return { root: space.root, rootIdentity: directoryStamp(space.root), files };
    } catch {
      return undefined;
    }
  }
}
