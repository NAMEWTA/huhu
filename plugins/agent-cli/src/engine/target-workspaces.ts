import { HuhuError, errors } from "@huhu/contracts";
import { HerdrError, type HerdrCore } from "@huhu/herdr-client";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { emptyLayout, leaves, placeSession, sessionPlacement, SpaceLayoutSchema, type SpaceLayout, type WorkspaceView } from "../shared/workspace-layout.js";
import { launchHash } from "./launch-binding.js";
import type { HcMachines } from "./hc-machines.js";
import type { SpaceStore } from "./spaces.js";
import { assertInside, selectTargetMachine, TargetMachine, targetRelative, targetPath, type TargetPlatform } from "./target-machine.js";

const providers = ["codex", "claude", "pi"] as const;
export const TargetProvider = z.enum(["shell", ...providers]);
export const targetLayoutDocument = z.strictObject({ version: z.int().nonnegative(), value: SpaceLayoutSchema.nullable() });
const accepted = z.strictObject({ document: z.string(), revision: z.int().nonnegative(), layout: SpaceLayoutSchema });
const cachedPath = (device: string, document: string) => `.huhu/runtime/${device}/homecli-layout/${document}.json`;
// HC uses its 32-character terminal name limit for documents as well.
export const targetDocument = (vault: string, host: string, core: string, space: string, root: string) => `h-${launchHash([vault, host, core, space, root]).slice(0, 30)}`;
export type TargetSelection = { spaceId: string; spaceRevision: number };

export function readAcceptedTargetLayout(files: VaultFiles, device: string, document: string) {
  const entry = files.read(cachedPath(device, document));
  return entry ? accepted.parse(JSON.parse(entry.bytes.toString("utf8"))) : undefined;
}

export class TargetWorkspaces {
  constructor(
    private readonly core: HerdrCore,
    private readonly machines: HcMachines,
    private readonly spaces: SpaceStore,
    private readonly files: VaultFiles,
    private readonly vaultId: string,
    private readonly restored: (spaceId: string) => SpaceLayout | undefined = () => undefined,
  ) {}

  list(machineId?: string) {
    if (!machineId) return this.spaces.listRemote();
    return this.spaces.listRemote().filter((space) => space.machineId === machineId || space.binding?.status === "needs-binding");
  }

  async save(input: { id?: string; revision?: number; name: string; machineId: string; directory: string }, signal?: AbortSignal) {
    this.files.assertWritable();
    const target = new TargetMachine(await selectTargetMachine(this.core, input.machineId, signal), signal);
    const { os, arch } = await target.platform();
    this.machines.rememberPlatform(target, { os, arch });
    if (!targetPath(os).isAbsolute(input.directory)) throw errors.invalidInput("请使用目标机上的绝对目录");
    const root = await target.directory(os, input.directory);
    return this.spaces.saveRemote(input, { machineId: input.machineId, coreId: target.binding.coreId, root, os, arch });
  }

  private async target(input: TargetSelection, signal?: AbortSignal, verifyRoot = true) {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const target = new TargetMachine(await selectTargetMachine(this.core, space.machineId, signal), signal);
    if (target.binding.coreId !== space.coreId) throw errors.versionConflict("原 Core 已变化，请重新绑定工作区");
    if (verifyRoot && await target.directory(space.os, space.root) !== space.root) throw errors.versionConflict("目标根目录已变化，请重新绑定工作区");
    return { space, target };
  }

  private docKey(space: ReturnType<SpaceStore["remote"]>) {
    return targetDocument(this.vaultId, space.machineId, space.coreId, space.id, space.root);
  }

  async layout(input: TargetSelection, signal?: AbortSignal): Promise<WorkspaceView> {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const document = this.docKey(space);
    const fallback = this.restored(space.id) ?? emptyLayout(space.id);
    const client = await this.core.peek(signal);
    if (client && client !== "absent") {
      const hello = await client.call<{ core: { id: string } }>("hello", { generation: 1 }, signal);
      if (hello.core?.id === space.coreId) {
        const current = targetLayoutDocument.parse(await client.call("doc.get", { name: document }, signal));
        if (current.value) await this.remember(document, current.version, current.value);
        const { machines } = z.object({ machines: z.array(z.object({ id: z.string(), state: z.string() })) }).parse(await client.call("machine.list", {}, signal));
        return { spaceId: space.id, version: current.version, layout: current.value ?? fallback, writable: !this.files.readOnly && machines.some(({ id, state }) => id === space.machineId && state === "connected") };
      }
    }
    const candidate = readAcceptedTargetLayout(this.files, this.spaces.machineId, document);
    const cached = candidate?.document === document ? candidate : undefined;
    return { spaceId: space.id, version: cached?.revision ?? 0, layout: cached?.layout ?? fallback, writable: false };
  }

  private async remember(document: string, revision: number, layout: SpaceLayout) {
    if (this.files.readOnly) return;
    const file = cachedPath(this.spaces.machineId, document);
    await this.files.withCommit([file], async (write) => {
      const previous = readAcceptedTargetLayout(this.files, this.spaces.machineId, document);
      if (previous?.document === document && previous.revision >= revision) return;
      await write(file, Buffer.from(JSON.stringify({ document, revision, layout })));
    });
  }

  async writeLayout(input: TargetSelection, baseVersion: number, layout: SpaceLayout, signal?: AbortSignal): Promise<WorkspaceView> {
    return this.publishLayout(input, baseVersion, layout, signal);
  }

  private async publishLayout(input: TargetSelection, baseVersion: number, layout: SpaceLayout, signal?: AbortSignal, launched?: string): Promise<WorkspaceView> {
    this.files.assertWritable();
    const { space, target } = await this.target(input, signal, false);
    const document = this.docKey(space);
    const { client } = target.binding;
    const next = SpaceLayoutSchema.parse(layout);
    const current = targetLayoutDocument.parse(await client.call("doc.get", { name: document }, signal));
    if (current.version !== baseVersion) {
      if (current.value) await this.remember(document, current.version, current.value);
      throw errors.versionConflict(String(current.version));
    }
    const existing = new Set(current.value?.tabs.flatMap(({ pane }) => leaves(pane)).map(({ sessionId }) => sessionId));
    if (launched) existing.add(launched);
    const sessions = next.tabs.flatMap(({ pane }) => leaves(pane)).flatMap(({ sessionId }) => sessionId ? [sessionId] : []);
    if (sessions.some((id) => !existing.has(id))) throw errors.invalidInput("只能放置本工作区已核对的终端");
    try {
      const result = z.object({ version: z.int().positive() }).parse(await client.call("doc.set", { name: document, version: baseVersion, value: next }, signal));
      await this.remember(document, result.version, next);
      return { spaceId: space.id, version: result.version, layout: next, writable: true };
    } catch (error) {
      if (error instanceof HerdrError && error.kind === "conflict") {
        const latest = await this.layout(input, signal);
        throw errors.versionConflict(String(latest.version));
      }
      throw error;
    }
  }

  async cli(input: TargetSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    return this.detect(target, space.os, space.root);
  }

  private async detect(target: TargetMachine, os: TargetPlatform, cwd: string) {
    const raw = await target.command(os,
      'for p in codex claude pi; do command -v "$p" || printf "\\n"; done',
      "foreach($p in @('codex','claude','pi')) { $c=Get-Command $p -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1; if($c) {$c.Source} else {[Console]::WriteLine('')} }",
      [], cwd);
    return providers.map((provider, index) => {
      const file = raw.split(/\r?\n/u)[index]?.trim();
      return { provider, path: file && targetPath(os).isAbsolute(file) ? file : null };
    });
  }

  async launch(input: TargetSelection & { provider: z.infer<typeof TargetProvider>; id: string }, signal?: AbortSignal) {
    this.files.assertWritable();
    const { space, target } = await this.target(input, signal);
    const selection = { id: space.machineId, name: target.binding.machine.name };
    const executable = input.provider === "shell" ? null : (await this.detect(target, space.os, space.root)).find((row) => row.provider === input.provider)?.path;
    if (input.provider !== "shell" && !executable) throw errors.notFound(`目标机未安装 ${input.provider}`);
    const terminal = await this.machines.launchTarget(selection, space.root, input.id, executable ?? undefined, signal);
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await this.layout(input, signal);
      if (sessionPlacement(current.layout, terminal.id)) return { terminal, workspace: current };
      const placement = placeSession(current.layout, { kind: "tab" }, terminal.id, input.id);
      if (!placement) throw errors.invalidInput("工作区没有可用的分栏");
      try {
        const workspace = await this.publishLayout(input, current.version, placement.layout, signal, terminal.id);
        return { terminal, workspace };
      } catch (error) {
        if (!(error instanceof HuhuError) || error.code !== "VERSION_CONFLICT" || attempt === 2) throw error;
      }
    }
    throw errors.versionConflict("工作区布局已变化");
  }

  async filesList(input: TargetSelection, directory: string, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const relative = directory ? targetRelative(directory) : ".";
    const cwd = await target.directory(space.os, relative, space.root);
    assertInside(space.os, space.root, cwd);
    const raw = await target.command(space.os,
      'n=0; for f in ./* ./.[!.]* ./..?*; do [ -e "$f" ] || continue; [ ! -L "$f" ] || continue; if [ -d "$f" ]; then k=d; elif [ -f "$f" ]; then k=f; else continue; fi; printf "%s\\0%s\\0" "$k" "${f#./}"; n=$((n+1)); [ "$n" -lt 501 ] || break; done',
      'Get-ChildItem -LiteralPath . -Force | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | Select-Object -First 501 | ForEach-Object { if($_.PSIsContainer){$k="d"}else{$k="f"}; [Console]::Write($k+[char]0+$_.Name+[char]0) }',
      [], cwd);
    const fields = raw.split("\0");
    const entries: { path: string; name: string; directory: boolean }[] = [];
    for (let i = 0; i + 1 < fields.length && entries.length < 500; i += 2) {
      const kind = fields[i];
      const name = fields[i + 1]!;
      if (!name || /[\\/:\p{Cc}]/u.test(name)) continue;
      entries.push({ path: directory ? `${relative}/${name}` : name, name, directory: kind === "d" });
    }
    return { directory, entries, truncated: fields.length > 1001 };
  }

  async file(input: TargetSelection, path: string, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    return target.readFile(space.os, space.root, targetRelative(path));
  }

  private async gitContext(input: TargetSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const git = (argv: string[], cwd = space.root) => target.expect(["git", "--literal-pathspecs", "-c", "core.fsmonitor=false", "-c", `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`, ...argv], cwd);
    const root = (await git(["rev-parse", "--show-toplevel"])).trim();
    if (targetPath(space.os).relative(root, space.root) !== "") throw errors.invalidInput("请选中该 Git 仓库的根目录");
    return { space, target, git };
  }

  private async gitStatus(git: (argv: string[], cwd?: string) => Promise<string>, cwd?: string) {
    const raw = await git(["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"], cwd);
    const entries = raw.split("\0").filter(Boolean).map((line) => ({ state: line.slice(0, 2), path: line.slice(3) }));
    if (entries.length > 500) throw errors.invalidInput("目标仓库变更过多，无法核对完整提交范围");
    return entries;
  }

  async changes(input: TargetSelection, signal?: AbortSignal) {
    const { git, space, target } = await this.gitContext(input, signal);
    const files = await this.gitStatus(git);
    const branch = (await git(["branch", "--show-current"])).trim();
    const head = await target.run(["git", "rev-parse", "--verify", "HEAD"], space.root);
    return { files, branch, revision: launchHash([space.machineId, space.root, branch, head.stdout, files]) };
  }

  async diff(input: TargetSelection, path: string, signal?: AbortSignal) {
    const { git, target, space } = await this.gitContext(input, signal);
    const relative = targetRelative(path);
    const files = await this.gitStatus(git);
    if (files.some((file) => file.path === relative && file.state === "??")) {
      const result = await target.run(["git", "--no-pager", "diff", "--no-index", "--no-ext-diff", "--no-textconv", "--", space.os === "win32" ? "NUL" : "/dev/null", relative], space.root);
      if (result.code !== 0 && result.code !== 1) throw errors.invalidInput(result.stderr.trim() || "无法读取目标文件差异");
      return result.stdout.slice(0, 256 * 1024);
    }
    const head = await target.run(["git", "rev-parse", "--verify", "HEAD"], space.root);
    const patch = await git(["--no-pager", "diff", "--no-ext-diff", "--no-textconv", ...(head.code === 0 ? ["HEAD"] : ["--cached"]), "--", relative]);
    return patch.slice(0, 256 * 1024);
  }

  async commit(input: TargetSelection, paths: string[], message: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git } = await this.gitContext(input, signal);
    const status = await this.changes(input, signal);
    if (status.revision !== revision) throw errors.versionConflict(status.revision);
    const selected = [...new Set(paths.map(targetRelative))];
    if (!selected.length || selected.some((path) => !status.files.some((file) => file.path === path))) throw errors.invalidInput("请选择当前仓库中已核对的变更文件");
    const untracked = selected.filter((path) => status.files.some((file) => file.path === path && file.state === "??"));
    if (untracked.length) await git(["add", "--intent-to-add", "--", ...untracked]);
    await git(["commit", "--only", "-m", message, "--", ...selected]);
    return { commit: (await git(["rev-parse", "HEAD"])).trim() };
  }

  async worktrees(input: TargetSelection, signal?: AbortSignal) {
    const { git, space } = await this.gitContext(input, signal);
    const raw = await git(["worktree", "list", "--porcelain", "-z"]);
    return raw.split("\0\0").flatMap((record, index) => {
      const [root, ...fields] = record.split("\0");
      if (!root?.startsWith("worktree ") || fields.includes("bare")) return [];
      const branch = fields.find((field) => field.startsWith("branch refs/heads/"))?.slice("branch refs/heads/".length) ?? null;
      return [{ root: targetPath(space.os).normalize(root.slice("worktree ".length)), branch, primary: index === 0 }];
    });
  }

  async openWorktree(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { space } = await this.target(input, signal);
    const tree = (await this.worktrees(input, signal)).find((item) => item.root === root);
    if (!tree) throw errors.notFound("目标机上找不到此 worktree");
    return this.spaces.listRemote(space.machineId).find((item) => item.root === root)
      ?? this.save({ name: tree.branch ?? targetPath(space.os).basename(root), machineId: space.machineId, directory: root }, signal);
  }

  async createWorktree(input: TargetSelection, root: string, branch: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git, space } = await this.gitContext(input, signal);
    if (!targetPath(space.os).isAbsolute(root) || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/u.test(branch)) throw errors.invalidInput("请选择目标机的绝对路径与有效分支");
    await git(["check-ref-format", "--branch", branch]);
    const directory = targetPath(space.os).normalize(root);
    await git(["worktree", "add", "-b", branch, "--", directory]);
    return this.openWorktree(input, directory, signal);
  }

  async removePreview(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { git, target, space } = await this.gitContext(input, signal);
    const tree = (await this.worktrees(input, signal)).find((entry) => entry.root === root && !entry.primary);
    if (!tree || await target.directory(space.os, root) !== root) throw errors.invalidInput("请选择目标机的有效关联 worktree");
    const dirty = (await this.gitStatus(git, root)).map(({ path }) => path);
    const upstream = await target.run(["git", "rev-parse", "--verify", "@{upstream}"], root);
    const refs = upstream.code === 0 ? ["@{upstream}..HEAD"] : ["HEAD", "--not", "--remotes"];
    const unpushed = (await git(["log", "--format=%h %s", "--max-count=101", ...refs], root)).split(/\r?\n/u).filter(Boolean);
    const head = (await git(["rev-parse", "HEAD"], root)).trim();
    return { root, dirty, unpushed, revision: launchHash([space.machineId, space.root, root, head, dirty, unpushed]) };
  }

  async removeWorktree(input: TargetSelection, root: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git, space: source } = await this.gitContext(input, signal);
    const preview = await this.removePreview(input, root, signal);
    if (preview.revision !== revision) throw errors.versionConflict(preview.revision);
    await git(["worktree", "remove", ...(preview.dirty.length ? ["--force"] : []), "--", root]);
    const owned = this.spaces.listRemote(source.machineId).filter((space) => space.root === root);
    for (const space of owned) if (this.spaces.remote(space.id, space.revision).coreId === source.coreId) this.spaces.deleteRemote(space.id, space.revision);
    return { removed: true as const };
  }
}
