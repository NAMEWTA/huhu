import { worktreeContent } from "./worktree-content.js";
import { isDeepStrictEqual } from "node:util";
import { HuhuError, errors } from "@huhu/contracts";
import { HerdrError, type HerdrClient, type HerdrCore } from "@huhu/herdr-client";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { emptyLayout, leaves, placeSession, sessionPlacement, SpaceLayoutSchema, type SpaceLayout, type WorkspaceTarget, type WorkspaceView } from "../shared/workspace-layout.js";
import { machineTerminalId, type MachineTerminalView } from "../shared/machines.js";
import { launchHash, processBinding, type Terminal } from "./launch-binding.js";
import type { HcMachines } from "./hc-machines.js";
import { hasRemoteTerminalControl } from "./terminal-bridge.js";
import { affectedChildren, closeSelection, scopedParent, type CloseEffect, type closeInput, type closePreview, type placementInput } from "./workspace-layout.js";
import type { SpaceStore } from "./spaces.js";
import { assertInside, selectTargetMachine, TargetMachine, targetRelative, targetPath, type TargetPlatform } from "./target-machine.js";

const providers = ["codex", "claude", "pi"] as const;
export const TargetProvider = z.enum(["shell", ...providers]);
export const targetLayoutDocument = z.strictObject({ version: z.int().nonnegative(), value: SpaceLayoutSchema.nullable() });
const accepted = z.strictObject({ document: z.string(), revision: z.int().nonnegative(), layout: SpaceLayoutSchema });
const cachedPath = (device: string, document: string) => `.huhu/runtime/${device}/homecli-layout/${document}.json`;
// HC uses its 32-character terminal name limit for documents as well.
export const targetDocument = (vault: string, host: string, core: string, space: string, root: string) => `homecli-${launchHash([vault, host, core, space, root]).slice(0, 30)}`;
export type TargetSelection = { spaceId: string; spaceRevision: number };
type TerminalFacts = Awaited<ReturnType<HcMachines["terminal"]>>;
type LayoutBasis = TargetSelection & { baseVersion: number };
type CloseRequest = LayoutBasis & z.infer<typeof closePreview>;
type RemoteRow = Terminal & { status?: { state?: string }; status_ms?: number };
const parkedLabel = "huhu.workspace.parked";
const terminalIdLabel = "huhu.hc-terminal";

function childImpact(child: Terminal) {
  return [processBinding(child), scopedParent(child), child.labels?.[terminalIdLabel], child.labels?.["huhu.session"], child.labels?.["huhu.vault"]];
}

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

  private async atVersion(input: LayoutBasis, signal?: AbortSignal) {
    const view = await this.layout(input, signal);
    if (!view.writable) throw new HuhuError("HERDR_UNAVAILABLE", "原目标工作区尚不可写");
    if (view.version !== input.baseVersion) throw errors.versionConflict(String(view.version));
    return view;
  }

  async launch(input: LayoutBasis & { provider: z.infer<typeof TargetProvider>; id: string; target: WorkspaceTarget }, signal?: AbortSignal) {
    this.files.assertWritable();
    const { space, target } = await this.target(input, signal);
    const current = await this.layout(input, signal);
    const existing = sessionPlacement(current.layout, input.id);
    if (existing) await this.workspaceTerminal(space, input.id, signal);
    else if (current.version !== input.baseVersion) throw errors.versionConflict(String(current.version));
    const placement = existing ? null : placeSession(current.layout, input.target, input.id, input.id);
    if (!existing && (!placement || !SpaceLayoutSchema.safeParse(placement.layout).success)) throw errors.invalidInput("工作区没有可用的分栏");
    const selection = { id: space.machineId, name: target.binding.machine.name };
    const executable = input.provider === "shell" ? null : (await this.detect(target, space.os, space.root)).find((row) => row.provider === input.provider)?.path;
    if (input.provider !== "shell" && !executable) throw errors.notFound(`目标机未安装 ${input.provider}`);
    const terminal = await this.machines.launchTarget(selection, space.root, input.id, executable ?? undefined, signal);
    if (!placement) return { terminal, workspace: current };
    try {
      const workspace = await this.publishLayout(input, current.version, placement.layout, signal, terminal.id);
      return { terminal, workspace };
    } catch (error) {
      if (!(error instanceof HuhuError) || error.code !== "VERSION_CONFLICT") throw error;
      const workspace = await this.layout(input, signal);
      if (sessionPlacement(workspace.layout, terminal.id)) return { terminal, workspace };
      throw new HuhuError("RUN_UNKNOWN", `终端 ${terminal.address} 已启动。刷新布局后可用原请求放置。`, { details: { sessionId: terminal.id } });
    }
  }

  private async workspaceTerminal(space: ReturnType<SpaceStore["remote"]>, id: string, signal?: AbortSignal) {
    const terminal = await this.machines.terminal(id, signal);
    if (terminal.identity.machineId !== space.machineId || terminal.identity.coreId !== space.coreId) throw errors.permissionDenied("终端与目标工作区的机器绑定不一致");
    return terminal;
  }

  private async inventory(client: HerdrClient, signal?: AbortSignal) {
    const { terminals } = await client.call<{ terminals: RemoteRow[] }>("terminal.list", { all: true }, signal);
    if (terminals.length > 4096) throw new HuhuError("HERDR_UNAVAILABLE", "无法核实目标终端的完整状态");
    return new Map(terminals.map((row) => [row.address, row]));
  }

  private verifiedRow(terminal: TerminalFacts, inventory: ReadonlyMap<string, RemoteRow>) {
    const row = inventory.get(terminal.view.address);
    if (!row) return undefined;
    try { terminal.verifyTerminal(row); return row; }
    catch { return undefined; }
  }

  async terminals(input: TargetSelection, signal?: AbortSignal) {
    const { target, space } = await this.target(input, signal, false);
    const { client } = target.binding;
    const current = targetLayoutDocument.parse(await client.call("doc.get", { name: this.docKey(space) }, signal));
    if (!current.value) return [];
    const ids = current.value.tabs.flatMap(({ pane }) => leaves(pane).flatMap(({ sessionId }) => sessionId ? [sessionId] : []));
    const inventory = await this.inventory(client, signal);
    const rows = await Promise.all(ids.map(async (id) => {
      const facts = await this.workspaceTerminal(space, id, signal).catch(() => undefined);
      if (!facts) return undefined;
      const row = this.verifiedRow(facts, inventory);
      const status = row?.status?.state;
      const attention = facts.state === "finished" ? `finished:${facts.identity.processGeneration}`
        : status === "blocked" || status === "error" || status === "done" ? `${status}:${row?.status_ms ?? facts.identity.processGeneration}` : undefined;
      return { ...facts.view, ...(attention && { attention }) };
    }));
    signal?.throwIfAborted();
    return rows.filter((item) => item !== undefined);
  }

  private async selectedEffects(input: CloseRequest, current: WorkspaceView, signal?: AbortSignal) {
    const selected = closeSelection(current.layout, input.selection);
    if (!selected) throw errors.versionConflict(String(current.version));
    const { target, space } = await this.target(input, signal, false);
    const client = target.binding.client;
    const ids = new Set(selected.leaves.flatMap(({ sessionId }) => sessionId ? [sessionId] : []));
    const index = await this.inventory(client, signal);
    const effects = new Map<string, CloseEffect>();
    const roots = new Map<string, { terminal: TerminalFacts; children: Terminal[] }>();
    for (const id of ids) {
      const terminal = await this.workspaceTerminal(space, id, signal).catch(() => undefined);
      signal?.throwIfAborted();
      const address = terminal?.view.address ?? id;
      const state = terminal?.state === "live" ? "running" : terminal?.state === "finished" ? "ended" : "unknown";
      const manual = terminal && !input.observers?.includes(id) && hasRemoteTerminalControl(this.machines, terminal, input.controls?.[id]);
      const ownership = terminal?.identity.controlled ? "task" : manual ? "manual" : "observer";
      const children = state === "running" ? affectedChildren(address, index) : [];
      const blocked = children.some((child) => {
        const childId = child.labels?.[terminalIdLabel];
        return !processBinding(child) || !!child.labels?.["huhu.session"]
          || (!!childId && !ids.has(childId))
          || (!!child.labels?.["huhu.vault"] && child.labels["huhu.vault"] !== this.vaultId);
      });
      const action = state === "ended" ? "closed"
        : terminal && state === "running" && manual && !blocked && this.verifiedRow(terminal, index)?.state === "live" ? "terminate" : "hide";
      if (action === "terminate" && terminal) roots.set(address, { terminal, children });
      effects.set(address, {
        address, name: terminal?.view.label ?? id, state, action, ownership,
        ...(terminal && { generation: terminal.identity.processGeneration }),
      });
    }
    for (const [address, root] of roots) {
      if (root.children.some((child) => child.labels?.[terminalIdLabel] && !roots.has(child.address))) {
        effects.get(address)!.action = "hide";
        roots.delete(address);
      }
    }
    const cascaded = new Set<string>();
    for (const [address, root] of roots) {
      for (const child of root.children) {
        cascaded.add(child.address);
        const parent = scopedParent(child) ?? address;
        const existing = effects.get(child.address);
        if (existing) existing.parent = parent;
        else effects.set(child.address, { address: child.address, name: child.name ?? child.address, state: "running", action: "terminate", ownership: "manual", parent, generation: launchHash(processBinding(child)) });
      }
    }
    const impacts = [...effects.values()].sort((a, b) => a.address.localeCompare(b.address));
    const preview = {
      confirmation: launchHash({ spaceId: input.spaceId, spaceRevision: input.spaceRevision, version: current.version, selection: input.selection, impacts }),
      terminals: impacts,
      closesTab: selected.layout.tabs.length !== current.layout.tabs.length,
      closesSpace: selected.layout.tabs.length === 0,
    };
    return { client, space, layout: selected.layout, preview, roots: [...roots].filter(([address]) => !cascaded.has(address)) };
  }

  async previewClose(input: CloseRequest, signal?: AbortSignal) {
    return (await this.selectedEffects(input, await this.atVersion(input, signal), signal)).preview;
  }

  async close(input: LayoutBasis & z.infer<typeof closeInput>, signal?: AbortSignal) {
    const current = await this.atVersion(input, signal);
    if (!input.terminate) {
      const selected = closeSelection(current.layout, input.selection);
      if (!selected) throw errors.versionConflict(String(current.version));
      return this.publishLayout(input, current.version, selected.layout, signal);
    }
    const plan = await this.selectedEffects(input, current, signal);
    if (input.confirmation !== plan.preview.confirmation) throw errors.versionConflict(String(current.version));
    const workspace = await this.publishLayout(input, current.version, plan.layout, signal);
    for (const [address, root] of plan.roots) {
      try {
        const inventory = await this.inventory(plan.client, signal);
        const children = affectedChildren(address, inventory);
        const terminal = await this.workspaceTerminal(plan.space, root.terminal.view.id, signal);
        if (terminal.state !== "live" || terminal.identity.processGeneration !== root.terminal.identity.processGeneration
          || this.verifiedRow(terminal, inventory)?.state !== "live"
          || !isDeepStrictEqual(children.map(childImpact), root.children.map(childImpact))
          || !hasRemoteTerminalControl(this.machines, terminal, input.controls?.[terminal.view.id])) throw errors.permissionDenied("远端进程或控制权已变化");
        for (const child of children) {
          const id = child.labels?.[terminalIdLabel];
          if (!id) continue;
          const verified = await this.workspaceTerminal(plan.space, id, signal);
          if (verified.view.address !== child.address || !hasRemoteTerminalControl(this.machines, verified, input.controls?.[id])) throw errors.permissionDenied("远端子终端的控制权已变化");
        }
        if (!hasRemoteTerminalControl(this.machines, terminal, input.controls?.[terminal.view.id])) throw errors.permissionDenied("远端控制权已变化");
        const result = await plan.client.call<Terminal>("terminal.kill", { terminal: address }, signal);
        if (result.state !== "finished") throw errors.permissionDenied("远端终止结果尚未核实");
      } catch {
        throw new HuhuError("RUN_UNKNOWN", `分栏已关闭，远端终端 ${address} 的退出尚未核实。`);
      }
    }
    return workspace;
  }

  async parked(input: TargetSelection, signal?: AbortSignal): Promise<MachineTerminalView[]> {
    const { target, space } = await this.target(input, signal, false);
    const document = this.docKey(space);
    const view = await this.layout(input, signal);
    const { terminals } = await target.binding.client.call<{ terminals: Terminal[] }>("terminal.list", { labels: { [parkedLabel]: document } }, signal);
    const result: MachineTerminalView[] = [];
    for (const candidate of terminals) {
      const id = machineTerminalId.safeParse(candidate.labels?.[terminalIdLabel]);
      if (!id.success || candidate.labels?.[parkedLabel] !== document || sessionPlacement(view.layout, id.data)) continue;
      const terminal = await this.workspaceTerminal(space, id.data, signal).catch(() => undefined);
      signal?.throwIfAborted();
      if (terminal?.state === "live" && terminal.view.address === candidate.address) result.push(terminal.view);
    }
    return result;
  }

  async place(input: LayoutBasis & z.infer<typeof placementInput>, signal?: AbortSignal) {
    const current = await this.atVersion(input, signal);
    const { target, space } = await this.target(input, signal, false);
    const { client } = target.binding;
    const terminal = await this.workspaceTerminal(space, input.sessionId, signal);
    const existing = sessionPlacement(current.layout, input.sessionId);
    const position = input.position;
    const keep = position.kind === "keep";
    const document = this.docKey(space);
    const verify = async () => {
      const facts = await this.workspaceTerminal(space, input.sessionId, signal);
      const actual = await client.call<Terminal>("terminal.get", { terminal: facts.view.address }, signal);
      facts.verifyTerminal(actual);
      if (facts.state !== "live" || facts.identity.processGeneration !== terminal.identity.processGeneration
        || !hasRemoteTerminalControl(this.machines, facts, input.controlId)) throw errors.permissionDenied("原终端的控制权或进程无法核实");
      return actual;
    };
    const actual = await verify();
    if (keep && actual.labels?.[parkedLabel] !== document) throw errors.permissionDenied("只能放回此工作区收起的终端");
    const next = position.kind === "keep" ? !existing && placeSession(current.layout, position.target, input.sessionId, position.placementId)?.layout
      : existing?.tab === position.tab && existing.leaf === position.leaf ? closeSelection(current.layout, { kind: "pane", tab: position.tab, leaf: position.leaf })?.layout : null;
    if (!next || !SpaceLayoutSchema.safeParse(next).success) throw errors.versionConflict(String(current.version));
    const workspace = await this.publishLayout(input, current.version, next, signal, keep ? input.sessionId : undefined);
    try {
      const verified = await verify();
      await client.call("terminal.label", { terminal: verified.address, labels: { [parkedLabel]: keep ? "" : document } }, signal);
      await verify();
      await client.call("terminal.keep", { terminal: verified.address, keep }, signal);
    } catch {
      throw new HuhuError("RUN_UNKNOWN", "布局已保存，远端终端的保留状态尚未核实。");
    }
    return workspace;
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
    const status = await this.gitStatus(git, root);
    const ignored = (await git(["ls-files", "--others", "--ignored", "--exclude-standard", "-z"], root)).split("\0").filter(Boolean);
    const dirty = [...new Set([...status.map(({ path }) => path), ...ignored])].sort();
    const indexed = await git(["diff", "--cached", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "-z"], root);
    const upstream = await target.run(["git", "rev-parse", "--verify", "@{upstream}"], root);
    const refs = upstream.code === 0 ? ["@{upstream}..HEAD"] : ["HEAD", "--not", "--remotes"];
    const unpushed = (await git(["log", "--format=%h %s", "--max-count=101", ...refs], root)).split(/\r?\n/u).filter(Boolean);
    const head = (await git(["rev-parse", "HEAD"], root)).trim();
    const content = await worktreeContent(target, space.os, root, dirty);
    return { root, dirty, unpushed, revision: launchHash([space.coreId, space.machineId, space.root, root, head, status, dirty, indexed, content, unpushed]) };
  }

  async removeWorktree(input: TargetSelection, root: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git, space: source } = await this.gitContext(input, signal);
    const preview = await this.removePreview(input, root, signal);
    if (preview.revision !== revision) throw errors.versionConflict(preview.revision);
    signal?.throwIfAborted();
    await git(["worktree", "remove", ...(preview.dirty.length ? ["--force"] : []), "--", root]);
    const owned = this.spaces.listRemote(source.machineId).filter((space) => space.root === root);
    for (const space of owned) if (this.spaces.remote(space.id, space.revision).coreId === source.coreId) this.spaces.deleteRemote(space.id, space.revision);
    return { removed: true as const };
  }
}
