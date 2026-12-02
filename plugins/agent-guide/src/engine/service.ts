import { isUtf8 } from "node:buffer";
import { randomUUID } from "node:crypto";
import { lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { z } from "zod";
import { OperationLog, type OpStep, type VaultFiles } from "@huhu/vault";
import { digest, readSkillBundle, SKILLS_ROOT, type BundledFile, type SkillBundle, type SkillInfo } from "../shared/bundled-skills.js";
import { emptyState, judgeFile, overall, type GuideFileInfo, type GuideStateFile, type GuideStatusDto, type GuideView } from "../shared/guide-state.js";

const STATE = ".huhu/guide/state.json";
const BACKUPS = ".huhu/guide/backups";
const stateSchema = z.object({
  installed: z.record(z.string(), z.boolean()),
  baseline: z.record(z.string(), z.string()),
  preserved: z.record(z.string(), z.boolean()),
  needsCheck: z.record(z.string(), z.boolean()),
});
const BACKUP_ID = /^[0-9A-Za-z_-]+$/;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const isText = (bytes: Buffer) => !bytes.includes(0) && isUtf8(bytes);

export type GuideVersions = Record<string, string | null>;
type Snapshot = { path: string; file: ReturnType<VaultFiles["read"]> };
type StateSnapshot = { data: GuideStateFile; version: string | null };
export interface GuideDeps {
  files: VaultFiles;
  operations?: OperationLog;
  version: string;
  loadBundle?(): SkillBundle;
  now?(): Date;
}

export class GuideService {
  private pending: Promise<unknown> = Promise.resolve();
  private readonly operations: OperationLog;
  private bundle: SkillBundle | undefined;
  private readonly failures = new Map<string, string>();

  constructor(private readonly d: GuideDeps) {
    this.operations = d.operations ?? new OperationLog(d.files, path.join(d.files.root, ".huhu", "operations"));
  }

  private get catalog(): SkillBundle {
    return (this.bundle ??= (this.d.loadBundle ?? readSkillBundle)());
  }

  private write<T>(action: () => Promise<T>): Promise<T> {
    const next = this.pending.then(action);
    this.pending = next.catch(() => undefined);
    return next;
  }

  private absolute(rel: string): string {
    const absolute = this.d.files.abs(rel);
    let entry = this.d.files.root;
    const parts = rel.split("/");
    for (const [i, segment] of parts.entries()) {
      entry = path.join(entry, segment);
      const info = lstatSync(entry, { throwIfNoEntry: false });
      if (!info) break;
      if (info.isSymbolicLink() || (i < parts.length - 1 && !info.isDirectory())) throw errors.permissionDenied(rel);
    }
    return absolute;
  }

  private file(rel: string) {
    const absolute = this.absolute(rel);
    const stat = lstatSync(absolute, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw errors.permissionDenied(rel);
    return this.d.files.read(rel);
  }

  private directoryExists(rel: string): boolean {
    const stat = lstatSync(this.absolute(rel), { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) throw errors.permissionDenied(rel);
    return !!stat;
  }

  private state(): StateSnapshot {
    const file = this.file(STATE);
    if (!file) return { data: emptyState(), version: null };
    const parsed = stateSchema.safeParse(JSON.parse(file.bytes.toString("utf8")));
    return { data: parsed.success ? parsed.data : emptyState(), version: file.version };
  }

  private stateStep(state: StateSnapshot): Extract<OpStep, { action: "write" }> {
    this.absolute(STATE);
    return { action: "write", path: STATE, bytes: Buffer.from(`${JSON.stringify(state.data, null, 2)}\n`), expectedVersion: state.version };
  }

  private async save(state: StateSnapshot) {
    const step = this.stateStep(state);
    await this.d.files.write(STATE, step.bytes, { expectedVersion: state.version, beforeCommit: () => this.absolute(STATE) });
  }

  private builtin(rel: string): BundledFile {
    const found = this.catalog.files.get(rel);
    if (!found) throw errors.invalidInput(`文件不在 Huhu 自带技能清单中 ${rel}`);
    return found;
  }

  isBundledTextPath(rel: string): boolean {
    if (!rel.startsWith(SKILLS_ROOT + "/")) return false;
    const file = this.catalog.files.get(rel);
    const name = rel.slice(SKILLS_ROOT.length + 1).split("/", 1)[0];
    return !!file?.bytes && isText(file.bytes) && !!name && this.state().data.installed[name] === true;
  }

  private describeFile(built: BundledFile, state: GuideStateFile, collision: boolean): GuideFileInfo {
    try {
      const file = this.file(built.path);
      const preserved = state.preserved[built.path] === true;
      const status =
        collision && !built.error
          ? preserved
            ? "preserved"
            : "conflict"
          : judgeFile({
              current: file ? digest(file.bytes) : null,
              builtin: built.sha256,
              baseline: state.baseline[built.path] ?? null,
              preserved,
              needsCheck: state.needsCheck[built.path] === true,
              error: built.error !== null,
            });
      return { path: built.path, contentVersion: file?.version ?? null, status, error: built.error };
    } catch (error) {
      return { path: built.path, contentVersion: null, status: "error", error: message(error) };
    }
  }

  status(state = this.state().data): GuideStatusDto {
    const files: GuideFileInfo[] = [];
    const skills = this.catalog.skills.map((skill) => {
      const owned = state.installed[skill.name] === true;
      let collision = false;
      let error = this.failures.get(skill.name) ?? null;
      try {
        collision = !owned && this.directoryExists(skill.directory);
      } catch (cause) {
        error = message(cause);
      }
      const entries = [...this.catalog.files.values()].filter((file) => file.directory === skill.directory).map((built) => this.describeFile(built, state, collision));
      files.push(...entries);
      error ??= entries.find((file) => file.error)?.error ?? null;
      return { ...skill, owned, collision, error, status: error ? ("error" as const) : overall(entries.map((file) => file.status)) };
    });
    return { version: this.d.version, readOnly: this.d.files.readOnly, overall: overall(skills.map((skill) => skill.status)), skills, files };
  }

  view(rel: string): GuideView {
    const built = this.builtin(rel);
    const current = this.file(rel);
    const binary = !!((current && !isText(current.bytes)) || (built.bytes && !isText(built.bytes)));
    const info = this.status().files.find((file) => file.path === rel)!;
    return { ...info, binary, current: binary ? null : (current?.bytes.toString("utf8") ?? null), builtin: binary ? null : (built.bytes?.toString("utf8") ?? null) };
  }

  private snapshots(paths: readonly string[], expected?: GuideVersions): Snapshot[] {
    if (expected) for (const rel of Object.keys(expected)) this.builtin(rel);
    return paths.map((rel) => {
      const file = this.file(rel);
      if (expected) {
        if (!Object.hasOwn(expected, rel)) throw errors.invalidInput(`必须提供指南版本：${rel}`);
        if (expected[rel] !== (file?.version ?? null)) throw errors.versionConflict(file?.version ?? "");
      }
      return { path: rel, file };
    });
  }

  private commit(kind: string, steps: OpStep[]) {
    const guard = (step: OpStep) => {
      this.absolute(step.path);
      if (step.action === "rename") this.absolute(step.from);
    };
    return this.operations.run(`guide-${randomUUID()}`, kind, steps, {
      beforeCommit: () => steps.forEach(guard),
      beforePublish: (index) => guard(steps[index]!),
    });
  }

  private async backup(entries: readonly Snapshot[]): Promise<string | null> {
    const files = entries.filter(({ file }) => file !== null);
    if (!files.length) return null;
    const stamp = (this.d.now?.() ?? new Date()).toISOString().replace(/[:.]/g, "-");
    const id = `${stamp}-${randomUUID()}`;
    const steps: OpStep[] = files.map(({ path, file }) => {
      const rel = `${BACKUPS}/${id}/${path}`;
      this.absolute(rel);
      return { action: "write", path: rel, bytes: file!.bytes, expectedVersion: null };
    });
    await this.commit("guide-backup", steps);
    return id;
  }

  /** Journal the whole new directory and publish it exclusively, alongside its installation baseline. */
  private async install(state: StateSnapshot, paths: string[], claim: SkillInfo[], fresh: SkillInfo[], expected?: GuideVersions): Promise<string | null> {
    const staging = new Map(fresh.map((skill) => [skill.directory, `.huhu/guide/staging/${randomUUID()}`]));
    const targets = this.snapshots(paths, expected);
    const steps: OpStep[] = targets.map(({ path, file }) => {
      const built = this.builtin(path);
      if (!built.bytes) throw new Error(built.error ?? path);
      const stage = staging.get(built.directory);
      state.data.baseline[path] = built.sha256;
      delete state.data.preserved[path];
      delete state.data.needsCheck[path];
      return { action: "write", path: stage ? stage + path.slice(built.directory.length) : path, bytes: built.bytes, expectedVersion: stage ? null : (file?.version ?? null) };
    });
    const backupId = await this.backup(targets);
    for (const skill of claim) state.data.installed[skill.name] = true;
    steps.push(this.stateStep(state));
    for (const [directory, stage] of staging) steps.push({ action: "rename", from: stage, path: directory });
    await this.commit("guide-install", steps);
    return backupId;
  }

  private async maintainSkills(only?: ReadonlySet<string>): Promise<GuideStatusDto> {
    if (this.d.files.readOnly) return this.status();
    for (const skill of this.catalog.skills) {
      if (only && !only.has(skill.name)) continue;
      this.failures.delete(skill.name);
      try {
        const state = this.state();
        const owned = state.data.installed[skill.name] === true;
        const exists = this.directoryExists(skill.directory);
        if (!owned && exists) continue;
        const files = [...this.catalog.files.values()].filter((file) => file.directory === skill.directory).map((file) => this.describeFile(file, state.data, false));
        if (files.some((file) => file.status === "error")) continue;
        const todo = files.filter(({ status }) => status === "missing" || status === "outdated");
        if (!todo.length) continue;
        const expected = Object.fromEntries(todo.map((f) => [f.path, f.contentVersion]));
        await this.install(
          state,
          todo.map((f) => f.path),
          [skill],
          exists ? [] : [skill],
          expected,
        );
      } catch (error) {
        this.failures.set(skill.name, `${skill.directory} · ${message(error)}`);
      }
    }
    return this.status();
  }

  maintain(): Promise<GuideStatusDto> {
    return this.write(() => this.maintainSkills());
  }

  check(retryInstallation = false): Promise<GuideStatusDto> {
    return this.write(async () => {
      const failed = new Set(
        this.status()
          .skills.filter((s) => s.error)
          .map((s) => s.name),
      );
      this.bundle = undefined;
      const state = this.state();
      if (!this.d.files.readOnly && Object.keys(state.data.needsCheck).length) {
        state.data.needsCheck = {};
        await this.save(state);
      }
      return retryInstallation && failed.size ? this.maintainSkills(failed) : this.status();
    });
  }

  preserve(rel?: string, expected?: GuideVersions): Promise<GuideStatusDto> {
    return this.write(async () => {
      this.d.files.assertWritable();
      const state = this.state();
      const paths =
        rel !== undefined
          ? [this.builtin(rel).path]
          : this.status(state.data)
              .files.filter(({ status }) => status === "conflict" || status === "needs-check")
              .map(({ path }) => path);
      for (const { path, file } of this.snapshots(paths, expected)) {
        if (expected && !file) throw errors.notFound(path);
        state.data.preserved[path] = true;
        delete state.data.needsCheck[path];
      }
      await this.save(state);
      return this.status();
    });
  }

  restoreBuiltin(rel?: string, expected?: GuideVersions, name?: string): Promise<GuideStatusDto & { backupId: string | null }> {
    return this.write(async () => {
      this.d.files.assertWritable();
      const state = this.state();
      const status = this.status(state.data);
      if (rel !== undefined) this.builtin(rel);
      if (name !== undefined && (rel !== undefined || !status.skills.some((s) => s.name === name))) throw errors.invalidInput("请选择一个自带技能或一个文件");
      const selected = status.skills.filter((s) => (!name || s.name === name) && (!rel || rel.startsWith(s.directory + "/")));
      if (!name && selected.some((skill) => skill.collision)) throw errors.invalidInput("请明确选择要接管的同名技能");
      if (rel && !selected[0]?.owned) throw errors.invalidInput("首次安装请按技能恢复完整文件夹");
      const claim = selected.filter((s) => !s.owned);
      const fresh = selected.filter((s) => !this.directoryExists(s.directory));
      if (rel && fresh.length) throw errors.invalidInput("请恢复整个缺失的技能目录");
      const paths = rel ? [rel] : status.files.filter((f) => selected.some((s) => f.path.startsWith(s.directory + "/") && (!s.owned || f.status !== "current"))).map((f) => f.path);
      if (!paths.length) this.snapshots([], expected);
      const backupId = paths.length ? await this.install(state, paths, claim, fresh, expected) : null;
      for (const skill of selected) this.failures.delete(skill.name);
      return { ...this.status(), backupId };
    });
  }

  backups(): { id: string; files: string[] }[] {
    const root = this.absolute(BACKUPS);
    if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return [];
    return readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && BACKUP_ID.test(entry.name))
      .map(({ name }) => name)
      .sort()
      .reverse()
      .map((id) => ({
        id,
        files: [...this.catalog.files.keys()].filter((rel) => {
          try {
            return lstatSync(this.absolute(`${BACKUPS}/${id}/${rel}`), { throwIfNoEntry: false })?.isFile() ?? false;
          } catch {
            return false;
          }
        }),
      }))
      .filter(({ files }) => files.length > 0);
  }

  restoreBackup(id: string, expected?: GuideVersions): Promise<GuideStatusDto> {
    return this.write(async () => {
      this.d.files.assertWritable();
      if (!BACKUP_ID.test(id)) throw errors.invalidInput("备份 ID 不合法");
      const found = this.backups().find((backup) => backup.id === id);
      if (!found) throw errors.notFound(`备份不存在：${id}`);
      const state = this.state();
      const targets = this.snapshots(found.files, expected);
      const steps: OpStep[] = targets.map(({ path, file }) => {
        const saved = this.file(`${BACKUPS}/${id}/${path}`);
        if (!saved) throw errors.notFound(path);
        delete state.data.needsCheck[path];
        return { action: "write", path, bytes: saved.bytes, expectedVersion: file?.version ?? null };
      });
      await this.backup(targets);
      await this.commit("guide-restore", [...steps, this.stateStep(state)]);
      return this.status();
    });
  }

  markNeedsCheck(paths: string[]): Promise<void> {
    return this.write(async () => {
      const affected = paths.filter((path) => this.catalog.files.has(path));
      if (this.d.files.readOnly || !affected.length) return;
      const state = this.state();
      for (const rel of affected) state.data.needsCheck[rel] = true;
      await this.save(state);
    });
  }
}
