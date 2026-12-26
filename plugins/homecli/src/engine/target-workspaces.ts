import { protectedKindOf } from "@huhu/vault";
import {
  gitHistoryEnvironment,
  GitHistoryPager,
  gitHistoryProjectScope,
  readGitHistory,
  type GitHistoryRequest,
} from "@huhu/contracts/git-history";
import type { CapabilityContext } from "@huhu/kernel";
import { agentById, type AgentId } from "../shared/catalog.js";
import { worktreeContent } from "./worktree-content.js";
import { isDeepStrictEqual } from "node:util";
import { HuhuError, errors } from "@huhu/contracts";
import { HerdrError, type HerdrClient, type HerdrCore } from "@huhu/herdr-client";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import {
  leaves,
  placeSession,
  sessionPlacement,
  SpaceLayoutSchema,
  type SpaceLayout,
  type WorkspaceTarget,
  type WorkspaceView,
} from "../shared/workspace-layout.js";
import { machineTerminalId, type MachineTerminalView } from "../shared/machines.js";
import { spaceCanLaunch } from "../shared/space.js";
import { interruptTerminal, launchHash, processBinding, type Terminal } from "./launch-binding.js";
import { workspaceParkedLabel as parkedLabel, type HcMachines } from "./hc-machines.js";
import { hasRemoteTerminalControl } from "./terminal-bridge.js";
import {
  affectedChildren,
  childImpact,
  closeResults,
  closeSelection,
  checkClose,
  verifiedLayout,
  type TaskStop,
  scopedParent,
  type CloseEffect,
  type closeInput,
  type closePreview,
  type placementInput,
} from "./workspace-layout.js";
import type { SpaceStore } from "./spaces.js";
import {
  assertInside,
  selectTargetMachine,
  TargetMachine,
  targetGit,
  targetRelative,
  targetPath,
  type TargetPlatform,
} from "./target-machine.js";

import { resolveAgentLaunch, type ResolveInput } from "./launch.js";
import { emptyAgentSettings } from "../shared/settings.js";
import { workbenchGit, workbenchGitStatus, workbenchGitSummary } from "./workbench-git.js";
import { containsTerminalDirectory, terminalDirectory } from "./workbench-spaces.js";
import { gitProject, gitWorktrees, registrationProject, verifyGitCheckout } from "./project-worktrees.js";
import { targetTemplates } from "./workbench-templates.js";

const providers = ["codex", "claude", "pi", "agy"] as const satisfies readonly AgentId[];
export const TargetProvider = z.enum(["shell", ...providers]);
export const targetLayoutDocument = z.strictObject({
  version: z.int().nonnegative(),
  value: SpaceLayoutSchema.nullable(),
});
const accepted = z.strictObject({ document: z.string(), revision: z.int().nonnegative(), layout: SpaceLayoutSchema });
const cachedPath = (device: string, document: string) => `.huhu/runtime/${device}/homecli-layout/${document}.json`;
// HC uses its 32-character terminal name limit for documents as well.
export const targetDocument = (vault: string, host: string, core: string, space: string) =>
  `h-${launchHash(["homecli", vault, host, core, space]).slice(0, 30)}`;
export type TargetSelection = { spaceId: string; spaceRevision: number };
type CheckoutSelection = TargetSelection & { checkoutRoot?: string | undefined };
type TerminalFacts = Awaited<ReturnType<HcMachines["terminal"]>>;
type LayoutBasis = TargetSelection & { baseVersion: number };
type TargetLaunch = LayoutBasis &
  CheckoutSelection & {
    provider: z.infer<typeof TargetProvider> | "template";
    id: string;
    target: WorkspaceTarget;
    name?: string | undefined;
    template?: string | undefined;
    options?: Pick<ResolveInput, "model" | "effort" | "fast" | "prompt" | "args"> | undefined;
  };
type TargetLaunchResult = NonNullable<Awaited<ReturnType<HcMachines["recoverWorkspaceLaunch"]>>> & {
  workspace: WorkspaceView;
};
type CloseRequest = LayoutBasis & z.infer<typeof closePreview>;
type RemoteRow = Terminal & { status?: { state?: string; app?: string }; status_ms?: number };
const terminalIdLabel = "huhu.hc-terminal";

export function readAcceptedTargetLayout(files: VaultFiles, device: string, document: string) {
  const entry = files.read(cachedPath(device, document));
  return entry ? accepted.parse(JSON.parse(entry.bytes.toString("utf8"))) : undefined;
}

export class TargetWorkspaces {
  private readonly historyPager = new GitHistoryPager();
  private readonly launching = new Map<string, { intent: string; result: Promise<TargetLaunchResult> }>();

  constructor(
    private readonly core: HerdrCore,
    private readonly machines: HcMachines,
    private readonly spaces: SpaceStore,
    private readonly files: VaultFiles,
    private readonly vaultId: string,
    private readonly restored: (spaceId: string) => SpaceLayout | undefined = () => undefined,
    private readonly taskStop?: (id: string, generation: string, spaceId: string) => TaskStop | undefined,
  ) {}

  list(machineId?: string) {
    if (!machineId) return this.spaces.listRemote();
    return this.spaces
      .listRemote()
      .filter((space) => space.machineId === machineId || space.binding?.status === "needs-binding");
  }

  async save(
    input: { id?: string; revision?: number; name: string; machineId: string; directory: string },
    signal?: AbortSignal,
    discoveredCoreId?: string,
  ) {
    this.files.assertWritable();
    const target = new TargetMachine(await selectTargetMachine(this.core, input.machineId, signal), signal);
    if (discoveredCoreId && target.binding.coreId !== discoveredCoreId)
      throw errors.versionConflict("原 Core 已变化，请重新核对目录");
    const { os, arch } = await target.platform();
    this.machines.rememberPlatform(target, { os, arch });
    if (!targetPath(os).isAbsolute(input.directory)) throw errors.invalidInput("请使用目标机上的绝对目录");
    const root = await target.directory(os, input.directory);
    const existing = input.id && this.spaces.listRemote().find(({ id }) => id === input.id);
    if (existing && existing.binding?.status !== "needs-binding" && existing.machineId !== input.machineId) {
      const listing = await this.machines.list(false, signal, false);
      if (listing.machines.some(({ id }) => id === existing.machineId))
        throw errors.invalidInput("请在原机器编辑 Space 目录");
    }
    const project = await registrationProject(targetGit(target), root, targetPath(os), undefined, signal);
    const projectRoot = targetPath(os).relative(root, project.root) ? await target.directory(os, project.root) : root;
    signal?.throwIfAborted();
    const saved = this.spaces.saveRemote(
      input,
      { machineId: input.machineId, coreId: target.binding.coreId, root: projectRoot, os, arch },
      !input.id,
    );
    return { ...saved, ...(project.worktree && { worktree: project.worktree }) };
  }

  async delete(input: TargetSelection, signal?: AbortSignal) {
    this.files.assertWritable();
    const { space, target } = await this.target(input, signal, false);
    const document = this.docKey(space);
    const view = await this.layout(input, signal);
    if (!view.writable) throw errors.invalidInput("原机器或会话状态待核对，请重连后再删除");
    const ids = new Set(
      view.layout.tabs.flatMap(({ pane }) => leaves(pane).flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))),
    );
    const inventory = await this.inventory(target.binding.client, signal);
    const rows = [...inventory.values()].filter(({ address }) => address.startsWith(`${target.binding.machine.name}/`));
    const siblings = this.spaces
      .listRemote(space.machineId)
      .filter((item) => item.id !== space.id && spaceCanLaunch(item));
    const active = rows.some((row) => {
      if (row.state === "finished" || (row.labels?.["huhu.vault"] && row.labels["huhu.vault"] !== this.vaultId))
        return false;
      const id = row.labels?.[terminalIdLabel];
      if (row.labels?.["huhu.space"] === space.id || row.labels?.[parkedLabel] === document || (id && ids.has(id)))
        return true;
      if (row.labels?.["huhu.space"]) return false;
      const cwd = terminalDirectory(space.os, row.cwd);
      return (
        cwd &&
        containsTerminalDirectory(space.os, space.root, cwd) &&
        !siblings.some(({ root }) => root.length > space.root.length && containsTerminalDirectory(space.os, root, cwd))
      );
    });
    const ended = new Set(
      rows.filter(({ state }) => state === "finished").map(({ labels }) => labels?.[terminalIdLabel]),
    );
    const launches = this.machines.workspaceLaunches(space.id, space.coreId, space.machineId);
    if (
      active ||
      [...ids].some((id) => !ended.has(id)) ||
      launches.some(({ id, binding }) => !binding || !ended.has(id))
    ) {
      throw errors.invalidInput("这个 Space 还有运行中或待核实的会话，请先核对再删除");
    }
    signal?.throwIfAborted();
    this.spaces.deleteRemote(space.id, space.revision);
    return { ok: true as const };
  }

  private async target(input: TargetSelection, signal?: AbortSignal, verifyRoot = true) {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const target = new TargetMachine(await selectTargetMachine(this.core, space.machineId, signal), signal);
    if (target.binding.coreId !== space.coreId) throw errors.versionConflict("原 Core 已变化，请重新绑定工作区");
    if (verifyRoot && (await target.directory(space.os, space.root)) !== space.root)
      throw errors.versionConflict("目标根目录已变化，请重新绑定工作区");
    return { space, target };
  }

  private docKey(space: ReturnType<SpaceStore["remote"]>) {
    return targetDocument(this.vaultId, space.machineId, space.coreId, space.id);
  }

  async layout(input: TargetSelection, signal?: AbortSignal): Promise<WorkspaceView> {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const document = this.docKey(space);
    const fallback = this.restored(space.id) ?? { tabs: [] };
    try {
      const client = await this.core.peek(signal);
      if (client && client !== "absent") {
        const hello = await client.call<{ core: { id: string } }>("hello", { generation: 1 }, signal);
        if (hello.core?.id === space.coreId) {
          const current = targetLayoutDocument.parse(await client.call("doc.get", { name: document }, signal));
          if (current.value) await this.remember(document, current.version, current.value);
          const { machines } = z
            .object({ machines: z.array(z.object({ id: z.string(), state: z.string() })) })
            .parse(await client.call("machine.list", {}, signal));
          return {
            spaceId: space.id,
            version: current.version,
            layout: current.value ?? fallback,
            writable:
              !this.files.readOnly && machines.some(({ id, state }) => id === space.machineId && state === "connected"),
          };
        }
      }
    } catch (failure) {
      signal?.throwIfAborted();
      if (!(failure instanceof HerdrError) && !(failure instanceof HuhuError && failure.code === "HERDR_UNAVAILABLE"))
        throw failure;
    }
    return this.cachedLayout(space, fallback);
  }

  private cachedLayout(
    space: ReturnType<SpaceStore["remote"]>,
    fallback = this.restored(space.id) ?? { tabs: [] },
  ): WorkspaceView {
    const document = this.docKey(space);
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

  async writeLayout(
    input: TargetSelection,
    baseVersion: number,
    layout: SpaceLayout,
    signal?: AbortSignal,
  ): Promise<WorkspaceView> {
    return this.publishLayout(input, baseVersion, layout, signal);
  }

  private async publishLayout(
    input: TargetSelection,
    baseVersion: number,
    layout: SpaceLayout,
    signal?: AbortSignal,
    launched?: string,
  ): Promise<WorkspaceView> {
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
    const sessions = next.tabs
      .flatMap(({ pane }) => leaves(pane))
      .flatMap(({ sessionId }) => (sessionId ? [sessionId] : []));
    if (sessions.some((id) => !existing.has(id))) throw errors.invalidInput("只能放置本工作区已核对的终端");
    try {
      const result = z
        .object({ version: z.int().positive() })
        .parse(await client.call("doc.set", { name: document, version: baseVersion, value: next }, signal));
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

  async cli(input: CheckoutSelection, signal?: AbortSignal) {
    const { space, target, cwd } = await this.checkout(input, signal);
    return this.detect(target, space.os, cwd);
  }

  private async checkout(input: CheckoutSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const selected = input.checkoutRoot;
    if (!selected) return { space, target, cwd: space.root };
    const tree = await verifyGitCheckout(
      targetGit(target),
      space.root,
      selected,
      targetPath(space.os),
      undefined,
      signal,
    );
    if (targetPath(space.os).relative(tree.root, await target.directory(space.os, tree.root)))
      throw errors.versionConflict("目标工作树目录已变化");
    this.spaces.remote(space.id, space.revision);
    return { space, target, cwd: tree.root };
  }

  private async detect(target: TargetMachine, os: TargetPlatform, cwd: string) {
    const raw = await target.command(
      os,
      'for p in codex claude pi agy; do command -v "$p" || printf "\\n"; done',
      "foreach($p in @('codex','claude','pi','agy')) { $c=Get-Command $p -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1; if($c) {$c.Source} else {[Console]::WriteLine('')} }",
      [],
      cwd,
    );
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

  async launch(input: TargetLaunch, signal?: AbortSignal): Promise<TargetLaunchResult> {
    this.files.assertWritable();
    const intent = launchHash(input);
    const pending = this.launching.get(input.id);
    if (pending) {
      if (pending.intent !== intent) throw errors.idempotencyMismatch();
      return pending.result;
    }
    const result = this.launchInLayout(input, intent, signal).finally(() => {
      this.launching.delete(input.id);
    });
    this.launching.set(input.id, { intent, result });
    return result;
  }

  private async launchInLayout(input: TargetLaunch, intent: string, signal?: AbortSignal): Promise<TargetLaunchResult> {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const key = { spaceId: space.id, machineId: space.machineId, coreId: space.coreId, intent };
    const recover = () => this.machines.recoverWorkspaceLaunch(input.id, key, signal);
    let launched = await recover();
    const current = launched
      ? await this.layout(input, signal).catch(() => this.cachedLayout(space))
      : await this.atVersion(input, signal);
    const existing = sessionPlacement(current.layout, input.id);
    const placement =
      !existing &&
      current.writable &&
      current.version === input.baseVersion &&
      placeSession(current.layout, input.target, input.id, input.id);
    const valid = placement && SpaceLayoutSchema.safeParse(placement.layout).success;
    if (!launched) {
      if (!valid) throw errors.invalidInput("工作区没有可用的分栏");
      const { target, cwd } = await this.checkout(input, signal);
      const program = await this.program(input, target, space.os, cwd);
      try {
        await this.machines.launchProgram(
          { id: space.machineId, name: target.binding.machine.name },
          cwd,
          input.id,
          program,
          signal,
          {
            id: space.id,
            assertCurrent: () => this.spaces.remote(space.id, space.revision),
            launch: { intent, coreId: space.coreId, document: this.docKey(space), name: input.name ?? input.template },
          },
        );
      } catch (error) {
        launched = await recover();
        if (!launched) throw error;
      }
      launched ??= await recover();
    }
    if (!launched) throw new HuhuError("RUN_UNKNOWN", "启动结果待核对，请使用原请求");
    if (!placement || !valid || !launched.live) return { ...launched, workspace: current };
    try {
      return {
        ...launched,
        workspace: await this.publishLayout(input, current.version, placement.layout, signal, launched.terminal.id),
      };
    } catch {
      return { ...launched, workspace: await this.layout(input, signal).catch(() => current) };
    }
  }

  private async program(input: TargetLaunch, target: TargetMachine, os: TargetPlatform, cwd: string) {
    if (input.provider === "shell") return undefined;
    if (input.provider === "template") {
      const templates = await targetTemplates(target, cwd);
      if (!input.template || !templates.some(({ name, error }) => name === input.template && !error))
        throw errors.notFound("所选目标的 HC 模板不可用");
      return { argv: [input.template] };
    }
    const executable = (await this.detect(target, os, cwd)).find(({ provider }) => provider === input.provider)?.path;
    if (!executable) throw errors.notFound(`目标机未安装 ${agentById(input.provider)?.displayName ?? input.provider}`);
    if (!input.options) return { argv: [executable] };
    const resolved = resolveAgentLaunch(
      {
        settings: { ...emptyAgentSettings(), agents: { [input.provider]: { args: [] } } },
        locatedCommand: executable,
        platform: os,
      },
      { agentId: input.provider, mode: "interactive", ...input.options },
    );
    return { argv: [executable, ...resolved.argv] };
  }

  async attachTerminal(input: LayoutBasis, terminalId: string, position: WorkspaceTarget, signal?: AbortSignal) {
    const current = await this.atVersion(input, signal);
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const terminal = await this.workspaceTerminal(space, terminalId, signal);
    if (terminal.state !== "live" || terminal.identity.external)
      throw errors.permissionDenied("无法将所选终端写入工作区布局");
    if (sessionPlacement(current.layout, terminalId)) return current;
    const next = placeSession(current.layout, position, terminalId, terminalId);
    if (!next || !SpaceLayoutSchema.safeParse(next.layout).success) throw errors.invalidInput("工作区没有可用的分栏");
    return this.publishLayout(input, current.version, next.layout, signal, terminalId);
  }

  async launchHistory(
    input: LayoutBasis & CheckoutSelection,
    id: string,
    directory: string,
    program: { argv: string[]; env?: Record<string, string> },
    position: WorkspaceTarget,
    signal: AbortSignal,
  ) {
    const { space, target, cwd: root } = await this.checkout(input, signal);
    const cwd = await target.directory(space.os, directory);
    assertInside(space.os, root, cwd);
    const intent = launchHash(["history", space.id, space.revision, root, cwd, program, position]);
    const recover = () =>
      this.machines.recoverWorkspaceLaunch(
        id,
        { spaceId: space.id, coreId: space.coreId, machineId: space.machineId, intent },
        signal,
      );
    const previous = await recover();
    const current = await this.layout(input, signal);
    if (previous && sessionPlacement(current.layout, previous.terminal.id))
      return { terminal: previous.terminal, workspace: current };
    if (!current.writable || current.version !== input.baseVersion)
      throw errors.versionConflict(String(current.version));
    const placement = placeSession(current.layout, position, id, id);
    if (!placement || !SpaceLayoutSchema.safeParse(placement.layout).success)
      throw errors.invalidInput("工作区没有可用的分栏");
    const terminal =
      previous?.terminal ??
      (await this.machines.launchProgram(
        { id: space.machineId, name: target.binding.machine.name },
        cwd,
        id,
        program,
        signal,
        {
          id: space.id,
          assertCurrent: () => this.spaces.remote(space.id, space.revision),
          launch: { intent, coreId: space.coreId, document: this.docKey(space) },
        },
      ));
    const workspace = await this.attachTerminal(input, terminal.id, position, signal);
    return { terminal, workspace };
  }

  private async workspaceTerminal(space: ReturnType<SpaceStore["remote"]>, id: string, signal?: AbortSignal) {
    const terminal = await this.machines.terminal(id, signal);
    if (
      terminal.identity.machineId !== space.machineId ||
      terminal.identity.coreId !== space.coreId ||
      (terminal.identity.spaceId && terminal.identity.spaceId !== space.id)
    )
      throw errors.permissionDenied("终端与目标工作区的机器绑定不一致");
    return terminal;
  }

  private async inventory(client: HerdrClient, signal?: AbortSignal) {
    const { terminals } = await client.call<{ terminals: RemoteRow[] }>("terminal.list", { all: true }, signal);
    if (terminals.length > 4096) throw new HuhuError("HERDR_UNAVAILABLE", "无法核实目标终端的完整状态");
    return new Map(terminals.map((row) => [row.address, row]));
  }

  private verifiedRow(terminal: TerminalFacts, row: RemoteRow | undefined) {
    if (!row) return undefined;
    try {
      terminal.verifyTerminal(row);
      return row;
    } catch {
      return undefined;
    }
  }

  async terminals(input: TargetSelection, signal?: AbortSignal) {
    const space = this.spaces.remote(input.spaceId, input.spaceRevision);
    const ids = (layout: SpaceLayout) => [
      ...new Set(
        layout.tabs.flatMap(({ pane }) => leaves(pane).flatMap(({ sessionId }) => (sessionId ? [sessionId] : []))),
      ),
    ];
    const cached = () => ({
      ready: false,
      terminals: ids(this.cachedLayout(space).layout).map((id) =>
        this.machines.cachedWorkspacePane(id, space.machineId, space.coreId),
      ),
    });
    try {
      const { target } = await this.target(input, signal, false);
      const { client } = target.binding;
      const current = targetLayoutDocument.parse(await client.call("doc.get", { name: this.docKey(space) }, signal));
      if (!current.value) return { ready: true, terminals: [] };
      const inventory = await this.inventory(client, signal);
      const rows = await Promise.all(
        ids(current.value).map(async (id) => {
          const { pane, terminal } = await this.machines.reviewWorkspacePane(id, target.binding, inventory, signal);
          const row = terminal ? inventory.get(terminal.address) : undefined;
          const status = row?.status?.state;
          const attention =
            pane.connection === "ended"
              ? `finished:${terminal?.created_ms ?? ""}`
              : status === "blocked" || status === "error" || status === "done"
                ? `${status}:${row?.status_ms ?? terminal?.created_ms ?? ""}`
                : undefined;
          const executable = row?.argv?.[0]
            ?.split(/[/\\]/u)
            .at(-1)
            ?.replace(/\.(exe|cmd|bat)$/iu, "");
          const provider = row?.status?.app || (executable && agentById(executable)?.id);
          return {
            ...pane,
            ...(attention && { attention }),
            ...(provider && { provider }),
            ...(terminal?.cwd && { cwd: terminal.cwd }),
          };
        }),
      );
      signal?.throwIfAborted();
      return { ready: true, terminals: rows };
    } catch (failure) {
      signal?.throwIfAborted();
      if (
        failure instanceof HerdrError ||
        (failure instanceof HuhuError && (failure.code === "HERDR_UNAVAILABLE" || failure.code === "VERSION_CONFLICT"))
      )
        return cached();
      throw failure;
    }
  }

  private async selectedEffects(input: CloseRequest, current: WorkspaceView, signal?: AbortSignal) {
    const selected = closeSelection(current.layout, input.selection);
    if (!selected) throw errors.versionConflict(String(current.version));
    const { target, space } = await this.target(input, signal, false);
    const client = target.binding.client;
    const ids = new Set(selected.leaves.flatMap(({ sessionId }) => (sessionId ? [sessionId] : [])));
    if (input.selection.kind === "session") ids.add(input.selection.id);
    const index = await this.inventory(client, signal);
    const effects = new Map<string, CloseEffect>();
    const addresses = new Map<string, string>();
    const roots = new Map<string, { terminal: TerminalFacts; children: Terminal[] }>();
    const descendants = new Map<string, Terminal[]>();
    for (const id of ids) {
      const terminal = await this.workspaceTerminal(space, id, signal).catch(() => undefined);
      signal?.throwIfAborted();
      const address = terminal?.view.address ?? id;
      addresses.set(id, address);
      if (input.generations?.[id] && input.generations[id] !== terminal?.identity.processGeneration)
        throw errors.versionConflict("远端进程代次已变化");
      const state = terminal?.state === "live" ? "running" : terminal?.state === "finished" ? "ended" : "unknown";
      const manual =
        terminal &&
        !input.observers?.includes(id) &&
        hasRemoteTerminalControl(this.machines, terminal, input.controls?.[id], true);
      const ownership = terminal?.identity.controlled ? "task" : manual ? "manual" : "observer";
      const children = state === "running" ? affectedChildren(address, index) : [];
      descendants.set(address, children);
      const blocked = children.some((child) => {
        const childId = child.labels?.[terminalIdLabel];
        return (
          !processBinding(child) ||
          !!child.labels?.["huhu.session"] ||
          (!!childId && !ids.has(childId)) ||
          (!!child.labels?.["huhu.vault"] && child.labels["huhu.vault"] !== this.vaultId)
        );
      });
      const verified =
        terminal && state === "running" && !blocked && this.verifiedRow(terminal, index.get(address))?.state === "live";
      const stop =
        terminal && verified && ownership === "task"
          ? this.taskStop?.(id, terminal.identity.processGeneration, space.id)
          : undefined;
      const action = state === "ended" ? "closed" : stop ? "stop-task" : verified && manual ? "terminate" : "blocked";
      if (action === "terminate" && terminal) roots.set(address, { terminal, children });
      effects.set(address, {
        sessionId: id,
        address,
        name: terminal?.view.label ?? id,
        state,
        action,
        ...(stop && { stop }),
        ownership,
        ...(terminal && { generation: terminal.identity.processGeneration }),
      });
    }
    for (const [address, root] of roots) {
      if (root.children.some((child) => child.labels?.[terminalIdLabel] && !roots.has(child.address))) {
        effects.get(address)!.action = "blocked";
        roots.delete(address);
      }
    }
    const cascaded = new Set<string>();
    for (const [address, children] of descendants) {
      for (const child of children) {
        const terminate = roots.has(address) || effects.get(address)?.action === "stop-task";
        if (terminate) cascaded.add(child.address);
        const parent = scopedParent(child) ?? address;
        const existing = effects.get(child.address);
        if (existing) {
          existing.parent = parent;
        } else
          effects.set(child.address, {
            address: child.address,
            name: child.name ?? child.address,
            state: "running",
            action: terminate ? "terminate" : "blocked",
            ownership: child.labels?.["huhu.session"] ? "task" : terminate ? "manual" : "observer",
            parent,
            generation: launchHash(processBinding(child)),
          });
      }
    }
    const impacts = [...effects.values()].sort((a, b) => a.address.localeCompare(b.address));
    const preview = {
      confirmation: launchHash({
        spaceId: input.spaceId,
        spaceRevision: input.spaceRevision,
        version: current.version,
        selection: input.selection,
        impacts,
      }),
      machine: target.binding.machine.name,
      tabs: current.layout.tabs.length - selected.layout.tabs.length,
      terminals: impacts,
      closesTab: selected.layout.tabs.length !== current.layout.tabs.length,
      closesSpace: selected.layout.tabs.length === 0,
    };
    return {
      client,
      space,
      selected: selected.leaves,
      addresses,
      preview,
      index,
      roots: [...roots].filter(([address]) => !cascaded.has(address)),
    };
  }

  async previewClose(input: CloseRequest, signal?: AbortSignal) {
    const current = await this.atVersion(input, signal);
    return (await this.selectedEffects(input, current, signal)).preview;
  }

  async close(input: LayoutBasis & z.infer<typeof closeInput>, signal?: AbortSignal) {
    const current = await this.atVersion(input, signal);
    const plan = await this.selectedEffects(input, current, signal);
    checkClose(input, plan.preview);
    if (!input.inspect)
      for (const [address, root] of plan.roots) {
        try {
          const inventory = await this.inventory(plan.client, signal);
          const children = affectedChildren(address, inventory);
          const terminal = await this.workspaceTerminal(plan.space, root.terminal.view.id, signal);
          if (
            terminal.state !== "live" ||
            terminal.identity.processGeneration !== root.terminal.identity.processGeneration ||
            this.verifiedRow(terminal, inventory.get(terminal.view.address))?.state !== "live" ||
            !isDeepStrictEqual(children.map(childImpact), root.children.map(childImpact)) ||
            !hasRemoteTerminalControl(this.machines, terminal, input.controls?.[terminal.view.id], true)
          )
            throw errors.permissionDenied("远端进程或控制权已变化");
          for (const child of children) {
            const id = child.labels?.[terminalIdLabel];
            if (!id) continue;
            const verified = await this.workspaceTerminal(plan.space, id, signal);
            if (
              verified.view.address !== child.address ||
              !hasRemoteTerminalControl(this.machines, verified, input.controls?.[id], true)
            )
              throw errors.permissionDenied("远端子终端的控制权已变化");
          }
          if (!hasRemoteTerminalControl(this.machines, terminal, input.controls?.[terminal.view.id], true))
            throw errors.permissionDenied("远端控制权已变化");
          const result = await plan.client.call<Terminal>("terminal.kill", { terminal: address }, signal);
          if (result.state !== "finished") throw errors.permissionDenied("远端终止结果尚未核实");
        } catch {
          break;
        }
      }
    const results = await closeResults(plan.client, plan.preview.terminals, plan.index);
    let latest = current;
    for (let attempt = 0; ; attempt++) {
      const next = verifiedLayout(latest.layout, plan.selected, plan.addresses, results);
      if (next === latest.layout) return { ...latest, results };
      try {
        return { ...(await this.publishLayout(input, latest.version, next, signal)), results };
      } catch (error) {
        if (!(error instanceof HuhuError && error.code === "VERSION_CONFLICT") || attempt >= 2) throw error;
        latest = await this.layout(input, signal);
      }
    }
  }

  async paneAction(
    input: TargetSelection & {
      sessionId: string;
      controlId: string;
      operation: { kind: "interrupt" } | { kind: "rename"; name: string };
    },
    signal?: AbortSignal,
  ) {
    this.files.assertWritable();
    const { space, target } = await this.target(input, signal);
    const terminal = await this.workspaceTerminal(space, input.sessionId, signal);
    if (terminal.state !== "live" || !hasRemoteTerminalControl(this.machines, terminal, input.controlId))
      throw errors.permissionDenied("请在持有输入控制的分栏中操作");
    if (input.operation.kind === "rename") this.machines.renameDisplay(input.sessionId, input.operation.name);
    else await interruptTerminal(target.binding.client, terminal.view.address, signal);
    return { ok: true as const };
  }

  async parked(input: TargetSelection, signal?: AbortSignal) {
    const { target, space } = await this.target(input, signal, false);
    const document = this.docKey(space);
    const view = await this.layout(input, signal);
    const { terminals } = await target.binding.client.call<{ terminals: Terminal[] }>(
      "terminal.list",
      { labels: { [parkedLabel]: document } },
      signal,
    );
    const result: (MachineTerminalView & { cwd?: string; generation: string })[] = [];
    for (const candidate of terminals) {
      const id = machineTerminalId.safeParse(candidate.labels?.[terminalIdLabel]);
      if (!id.success || candidate.labels?.[parkedLabel] !== document || sessionPlacement(view.layout, id.data))
        continue;
      const terminal = await this.workspaceTerminal(space, id.data, signal).catch(() => undefined);
      signal?.throwIfAborted();
      if (terminal?.state === "live" && terminal.view.address === candidate.address) {
        const row = this.verifiedRow(terminal, candidate);
        if (row)
          result.push({
            ...terminal.view,
            generation: terminal.identity.processGeneration,
            ...(row.cwd && { cwd: row.cwd }),
          });
      }
    }
    return result;
  }

  async place(input: LayoutBasis & z.infer<typeof placementInput>, signal?: AbortSignal) {
    const current = await this.layout(input, signal);
    if (!current.writable) throw errors.permissionDenied("目标工作区不可写");
    const { target, space } = await this.target(input, signal, false);
    const { client } = target.binding;
    const terminal = await this.workspaceTerminal(space, input.sessionId, signal);
    const existing = sessionPlacement(current.layout, input.sessionId);
    if (input.generation && terminal.identity.processGeneration !== input.generation)
      throw errors.versionConflict("远端进程代次已变化");
    if (existing) return current;
    if (current.version !== input.baseVersion) throw errors.versionConflict(String(current.version));
    if (terminal.identity.controlled && !terminal.identity.external) {
      if (!this.taskStop?.(input.sessionId, terminal.identity.processGeneration, space.id))
        throw errors.permissionDenied("无法核实任务进程");
      return this.attachTerminal(input, input.sessionId, { kind: "tab" }, signal);
    }
    const document = this.docKey(space);
    const verify = async () => {
      const facts = await this.workspaceTerminal(space, input.sessionId, signal);
      const actual = await client.call<Terminal>("terminal.get", { terminal: facts.view.address }, signal);
      facts.verifyTerminal(actual);
      if (
        facts.state !== "live" ||
        facts.identity.processGeneration !== terminal.identity.processGeneration ||
        !hasRemoteTerminalControl(this.machines, facts, input.controlId, true)
      )
        throw errors.permissionDenied("原终端的控制权或进程无法核实");
      return actual;
    };
    const actual = await verify();
    const record = this.machines.matchingLaunch(input.sessionId, space.coreId, space.machineId, actual);
    if (record?.spaceId !== space.id || (actual.labels?.[parkedLabel] && actual.labels[parkedLabel] !== document))
      throw errors.permissionDenied("终端属于其他工作区");
    const next = placeSession(current.layout, { kind: "tab" }, input.sessionId, input.placementId)?.layout;
    if (!next || !SpaceLayoutSchema.safeParse(next).success) throw errors.versionConflict(String(current.version));
    const workspace = await this.publishLayout(input, current.version, next, signal, input.sessionId);
    try {
      const verified = await verify();
      await client.call("terminal.keep", { terminal: verified.address, keep: true }, signal);
    } catch {
      throw new HuhuError("RUN_UNKNOWN", "布局已保存，可从工作区或 Agents 核对原终端的保留状态。");
    }
    return workspace;
  }

  async filesList(input: CheckoutSelection, directory: string, signal?: AbortSignal) {
    const { space, target, cwd: root } = await this.checkout(input, signal);
    const relative = directory ? targetRelative(directory) : ".";
    const cwd = await target.directory(space.os, relative, root);
    assertInside(space.os, root, cwd);
    const raw = await target.command(
      space.os,
      'n=0; for f in ./* ./.[!.]* ./..?*; do [ -e "$f" ] || continue; [ ! -L "$f" ] || continue; if [ -d "$f" ]; then k=d; elif [ -f "$f" ]; then k=f; else continue; fi; printf "%s\\0%s\\0" "$k" "${f#./}"; n=$((n+1)); [ "$n" -lt 501 ] || break; done',
      'Get-ChildItem -LiteralPath . -Force | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | Select-Object -First 501 | ForEach-Object { if($_.PSIsContainer){$k="d"}else{$k="f"}; [Console]::Write($k+[char]0+$_.Name+[char]0) }',
      [],
      cwd,
    );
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

  async file(input: CheckoutSelection, path: string, signal?: AbortSignal) {
    const { space, target, cwd } = await this.checkout(input, signal);
    return target.readFile(space.os, cwd, targetRelative(path));
  }

  private async gitContext(input: CheckoutSelection, signal?: AbortSignal) {
    const { space, target, cwd } = await this.checkout(input, signal);
    const git = (argv: string[], directory = cwd) =>
      target.expect(
        [
          "git",
          "--literal-pathspecs",
          "-c",
          "core.fsmonitor=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          ...argv,
        ],
        directory,
      );
    const root = (await git(["rev-parse", "--show-toplevel"])).trim();
    if (targetPath(space.os).relative(root, cwd) !== "") throw errors.invalidInput("请选中该 Git 仓库的根目录");
    return { space, target, cwd, git };
  }

  private async reviewedGit(input: CheckoutSelection, signal?: AbortSignal) {
    const { target, space, cwd } = await this.gitContext(input, signal);
    const git = (argv: string[], stdin?: string) =>
      target.run(
        [
          "git",
          "--literal-pathspecs",
          "-c",
          "core.fsmonitor=false",
          "-c",
          "core.quotepath=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          ...argv,
        ],
        cwd,
        30,
        stdin,
      );
    return workbenchGit(git, [space.machineId, space.coreId, cwd]);
  }

  async gitSummary(input: CheckoutSelection, signal?: AbortSignal) {
    const { target, cwd } = await this.checkout(input, signal);
    return workbenchGitSummary((argv) =>
      target.run(["git", "--no-optional-locks", "-c", "core.fsmonitor=false", ...argv], cwd),
    );
  }

  async gitHistory(input: CheckoutSelection, request: GitHistoryRequest, capability: CapabilityContext) {
    const { signal, caller, subject, requestId } = capability;
    const selected = await this.gitContext(input, signal);
    const reader =
      ({ cwd, target }: typeof selected) =>
      (args: string[], stdin?: string) =>
        target.run(["git", "-c", "core.fsmonitor=false", ...args], cwd, 15, stdin, gitHistoryEnvironment);
    const current = async () => {
      signal.throwIfAborted();
      capability.assertCapabilityCurrent?.();
      const checkout = await this.gitContext(input, signal);
      const scope = await gitHistoryProjectScope(reader(checkout), [
        "homecli-target",
        caller,
        subject ?? requestId,
        this.vaultId,
        checkout.space.id,
        checkout.space.revision,
        checkout.target.binding.coreId,
        checkout.target.machineId,
        checkout.cwd,
      ]);
      signal.throwIfAborted();
      capability.assertCapabilityCurrent?.();
      return { scope, canContinue: !!subject };
    };
    return readGitHistory(reader(selected), request, (name) => !protectedKindOf(name), {
      pager: this.historyPager,
      current,
    });
  }

  async changes(input: CheckoutSelection, signal?: AbortSignal) {
    return (await this.reviewedGit(input, signal)).status();
  }

  async diff(input: CheckoutSelection, path: string, revision: string, signal?: AbortSignal) {
    return (await this.reviewedGit(input, signal)).diff(targetRelative(path), revision);
  }

  async commit(input: CheckoutSelection, paths: string[], message: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    return (await this.reviewedGit(input, signal)).commit(paths.map(targetRelative), message, revision, signal);
  }

  async worktrees(input: TargetSelection, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const git = targetGit(target);
    const paths = targetPath(space.os);
    const project = await gitProject(git, space.root, paths, signal);
    if (!project || paths.relative(project.root, space.root)) throw errors.invalidInput("请选择 Git 仓库的根目录");
    const worktrees = await gitWorktrees(git, project.root, paths, undefined, signal);
    this.spaces.remote(space.id, space.revision);
    return { repository: project.root, worktrees };
  }

  async openWorktree(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { space, target } = await this.target(input, signal);
    const worktree = await verifyGitCheckout(
      targetGit(target),
      space.root,
      root,
      targetPath(space.os),
      undefined,
      signal,
    );
    if (targetPath(space.os).relative(worktree.root, await target.directory(space.os, worktree.root)))
      throw errors.versionConflict("目标工作树目录已变化");
    this.spaces.remote(space.id, space.revision);
    return { spaceId: space.id, spaceRevision: space.revision, worktree };
  }

  async createWorktree(input: CheckoutSelection, root: string, branch: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { space, target, cwd } = await this.checkout(input, signal);
    const paths = targetPath(space.os);
    if (
      !paths.isAbsolute(root) ||
      root.split(/[\\/]/u).includes("..") ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/u.test(branch)
    )
      throw errors.invalidInput("请选择目标机的绝对路径与有效分支");
    const git = (args: string[]) =>
      target.expect(
        [
          "git",
          "-c",
          "core.fsmonitor=false",
          "-c",
          `core.hooksPath=${space.os === "win32" ? "NUL" : "/dev/null"}`,
          "-c",
          "submodule.recurse=false",
          ...args,
        ],
        cwd,
      );
    if ((await git(["check-ref-format", "--branch", branch])).trim() !== branch)
      throw errors.invalidInput("新分支名无效");
    const directory = paths.normalize(root);
    signal?.throwIfAborted();
    this.spaces.remote(space.id, space.revision);
    await git(["worktree", "add", "-b", branch, "--", directory]);
    return this.openWorktree(input, directory, signal);
  }

  async removePreview(input: TargetSelection, root: string, signal?: AbortSignal) {
    const { git, target, space } = await this.gitContext(input, signal);
    const { worktree } = await this.openWorktree(input, root, signal);
    if (worktree.primary || targetPath(space.os).relative(space.root, worktree.root) === "")
      throw errors.invalidInput("请选择目标机的有效关联 worktree");
    root = worktree.root;
    const status = await workbenchGitStatus(async (argv) => ({ code: 0, stdout: await git(argv, root) }));
    const ignored = (await git(["ls-files", "--others", "--ignored", "--exclude-standard", "-z"], root))
      .split("\0")
      .filter(Boolean);
    const dirty = [...new Set([...status.map(({ path }) => path), ...ignored])].sort();
    const indexed = await git(
      ["diff", "--cached", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "-z"],
      root,
    );
    const upstream = await target.run(["git", "rev-parse", "--verify", "@{upstream}"], root);
    const refs = upstream.code === 0 ? ["@{upstream}..HEAD"] : ["HEAD", "--not", "--remotes"];
    const unpushed = (await git(["log", "--format=%h %s", "--max-count=101", ...refs], root))
      .split(/\r?\n/u)
      .filter(Boolean);
    const head = (await git(["rev-parse", "HEAD"], root)).trim();
    const content = await worktreeContent(target, space.os, root, dirty);
    return {
      root,
      dirty,
      unpushed,
      revision: launchHash([
        space.coreId,
        space.machineId,
        space.root,
        root,
        head,
        status,
        dirty,
        indexed,
        content,
        unpushed,
      ]),
    };
  }

  async removeWorktree(input: TargetSelection, root: string, revision: string, signal?: AbortSignal) {
    this.files.assertWritable();
    const { git, space: source } = await this.gitContext(input, signal);
    const preview = await this.removePreview(input, root, signal);
    if (preview.revision !== revision) throw errors.versionConflict(preview.revision);
    signal?.throwIfAborted();
    this.spaces.remote(source.id, source.revision);
    await git(["worktree", "remove", ...(preview.dirty.length ? ["--force"] : []), "--", preview.root]);
    return { removed: true as const };
  }
}
