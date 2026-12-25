import { lstatSync, statSync } from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { filesystemIdentity } from "@huhu/vault";
import type { z } from "zod";
import { agentById } from "../shared/catalog.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { entryOf } from "../shared/settings.js";
import type { HistoryLaunchInput, HistoryReference, HistoryScope } from "./capabilities.js";
import type { CodexDispatch } from "./codex-dispatch.js";
import type { DetectInfo } from "./detect.js";
import type { ResumeTarget } from "./dispatch.js";
import type { AgentDispatchStore } from "./dispatch-store.js";
import {
  HistoryProjection,
  historyProfileKey,
  isUuidHistoryId,
  isValidNativeId,
  isWithin,
  nativeHistoryCandidates,
  nativeHistoryProfile,
  nativeHistorySourceMatches,
  readHistoryEntry,
  type HistoryEntry,
} from "./history/scanner.js";
import { resolveAgentLaunch, type HistoryLaunch } from "./launch.js";
import { launchHash } from "./launch-binding.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import type { SessionCapabilityAccess } from "./session-capabilities.js";
import type { LaunchInput, SessionRecord, SessionsService } from "./sessions.js";
import type { AgentSettingsStore } from "./settings.js";
import type { SpaceStore } from "./spaces.js";
import { isAgentTool, vaultWorkspaceDirectory } from "./tool-access.js";

export function historySupportMessage(provider: HistoryEntry["provider"], action: HistoryLaunch["mode"]): string {
  const operation = action === "resume" ? "恢复" : "分支";
  return `当前 ${agentById(provider)?.displayName ?? provider} CLI 未报告支持原生历史${operation}`;
}

/** One lifecycle-owned local history projection and shared resume claim set. */
export function createLocalHistoryActions({
  opts,
  files,
  spaces,
  sessions,
  settingsStore,
  codex,
  codexHistoryRuntime,
  vaultId,
  mid,
  dispatchStore,
  resumeAbandoned,
  spaceOf,
  writable,
  launchKey,
  signal,
}: {
  opts: { history?: { home?: string; env?: NodeJS.ProcessEnv } };
  files: HuhuApi["vault"]["files"];
  spaces: SpaceStore;
  sessions: SessionsService;
  settingsStore: AgentSettingsStore;
  codex: CodexDispatch;
  codexHistoryRuntime: { node: string; helper: string };
  vaultId: string;
  mid: string;
  dispatchStore: AgentDispatchStore;
  resumeAbandoned: (dispatchId: string) => boolean;
  spaceOf: (id: string) => Space;
  writable: () => void;
  launchKey: SessionCapabilityAccess["launchKey"];
  signal: AbortSignal;
}) {
  const resuming = new Map<string, { requestId: string; count: number }>();
  const historyProjection = new HistoryProjection(signal);
  const historyRoots = (i: z.infer<typeof HistoryScope>) => {
    const sp = spaceOf(i.spaceId);
    return i.allSpaces
      ? [
          ...new Set(
            spaces
              .list()
              .filter(spaceCanLaunch)
              .map((space) => space.root),
          ),
        ].sort()
      : [sp.root];
  };
  async function historyReadRoots(
    i: z.infer<typeof HistoryScope>,
    caller: CapabilityContext["caller"],
    signal: AbortSignal,
  ) {
    if (!i.checkoutRoot) return historyRoots(i);
    if (caller !== "desktop" || i.allSpaces) throw errors.permissionDenied("请在本机桌面选择一个工作树读取历史");
    const space = spaceOf(i.spaceId);
    const selected = await verifyLocalCheckout(space.root, i.checkoutRoot, signal);
    spaces.validateForLaunch(i.spaceId, space.revision);
    return [selected.root];
  }
  function historyScanEnvironment() {
    const settings = settingsStore.get();
    const env = { ...(opts.history?.env ?? process.env) };
    for (const provider of ["claude", "codex", "agy"] as const) {
      const key = historyProfileKey(provider);
      const configured = entryOf(settings, provider).env?.[key];
      if (configured !== undefined) env[key] = configured;
    }
    for (const key of ["PI_CODING_AGENT_DIR", "PI_CODING_AGENT_SESSION_DIR"]) {
      const configured = entryOf(settings, "pi").env?.[key];
      if (configured !== undefined) env[key] = configured;
    }
    return env;
  }
  const historyScope = (roots: string[], env = historyScanEnvironment()) => ({
    roots,
    ...(opts.history?.home ? { home: opts.history.home } : {}),
    env,
  });
  const nativeKey = (e: Pick<HistoryEntry, "provider" | "nativeSessionId">) => `${e.provider}:${e.nativeSessionId}`;
  const liveHistoryKey = (provider: SessionRecord["provider"], id: string) =>
    `${provider}:${provider === "codex" ? id.toLowerCase() : id}`;
  const matchesHistory = (session: SessionRecord, e: HistoryEntry) =>
    session.provider === e.provider &&
    session.nativeSessionId === e.nativeSessionId &&
    session.historyId === e.historyId;
  const mayBeSameHistory = (session: SessionRecord, e: HistoryEntry, fileIdentity: string | null) => {
    if (session.provider !== e.provider) return false;
    const source = session.historyLaunch?.history;
    const id = session.nativeSessionId ?? source?.nativeId;
    if (e.provider === "codex") {
      if (id?.toLowerCase() !== e.nativeSessionId.toLowerCase()) return false;
      if (source?.mode === "fork") return session.historyId === e.historyId;
      return source?.file
        ? path.relative(source.file, e.file) === ""
        : !session.historyId || session.historyId === e.historyId;
    }
    if (id !== e.nativeSessionId) return false;
    if (e.provider === "pi" && source?.mode === "resume" && source.file) {
      return (
        path.relative(source.file, e.file) === "" ||
        (fileIdentity !== null && piFileIdentity(source.file) === fileIdentity)
      );
    }
    return path.relative(session.cwd, e.cwd) === "";
  };
  const blocksHistoryLaunch = (session: SessionRecord) =>
    session.state === "running" || session.state === "launching" || session.state === "unknown";
  function historySourceBlocked(
    entry: HistoryEntry,
    profile?: string,
    candidates?: ReadonlyMap<string, string | null>,
  ): string | null {
    try {
      if (statSync(entry.cwd).isDirectory()) {
        if (entry.provider === "pi") return null;
        if (entry.provider === "agy")
          return candidates || nativeHistorySourceMatches(entry, profile) ? null : "Antigravity 原生会话来源已变化";
        if (!isUuidHistoryId(entry.nativeSessionId)) return "当前记录没有有效的原生会话 UUID，仅可预览";
        const matches = candidates
          ? candidates.get(entry.nativeSessionId.toLowerCase()) === entry.file
          : nativeHistorySourceMatches(entry, profile);
        return matches ? null : "原生会话来源已变化、资料目录不可访问或标识不唯一，请重新查询";
      }
    } catch {
      // The directory can disappear after the scan.
    }
    return "历史会话的原工作目录不存在或不可访问";
  }
  function historyArgs(
    entry: HistoryEntry,
    action: HistoryLaunch["mode"],
    requestId: string,
    profile?: string,
  ): NonNullable<LaunchInput["history"]> {
    const source = {
      sourceId: entry.historyId,
      nativeId: entry.nativeSessionId,
      file: entry.file,
      revision: entry.revision,
      ...(entry.provider !== "pi" && { sourceCwd: entry.cwd }),
      ...(profile && { profile }),
    };
    if (action === "resume") return { ...source, mode: "resume" };
    const hash = launchHash([vaultId, mid, requestId]);
    const forkId =
      entry.provider === "pi"
        ? `huhu-${hash}`
        : entry.provider === "claude"
          ? `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
          : undefined;
    return { ...source, mode: "fork", ...(forkId && { forkId }) };
  }
  function inDispatchSpace(space: Space, entry: HistoryEntry): boolean {
    try {
      return isUuidHistoryId(entry.nativeSessionId) && vaultWorkspaceDirectory(space.root, entry.cwd) === entry.cwd;
    } catch {
      return false;
    }
  }
  function resumeLaunchInput(space: Space, profile: string, entry: HistoryEntry, dispatchId: string) {
    return {
      spaceId: space.id,
      spaceRevision: space.revision,
      provider: "codex" as const,
      controlled: "codex" as const,
      cwd: entry.cwd,
      history: historyArgs(entry, "resume", "", profile),
      resumeDispatchId: dispatchId,
    };
  }
  async function resumeTargets(space: Space, snapshot: boolean) {
    const profile = files.readOnly ? undefined : codex.historyProfile;
    if (!profile || !spaceCanLaunch(space)) return [];
    // Selecting a cold dispatch target must see history written since the last browse snapshot.
    const projected = await historyProjection.scan(
      { roots: [space.root], env: { CODEX_HOME: profile }, providers: ["codex"] },
      { fresh: !snapshot },
    );
    const rows = projected.entries.filter((entry) => inDispatchSpace(space, entry));
    if (rows.length === 0) return [];
    const candidates = projected.candidates.get("codex") ?? new Map();
    const local = sessions
      .list()
      .filter((session) => session.provider === "codex" && (session.nativeSessionId || session.historyLaunch));
    const records = snapshot || files.readOnly ? local : await sessions.observeHistorySessions(local);
    return Promise.all(
      rows.map(async (entry) => {
        let reason: string | null = historySourceBlocked(entry, profile, candidates)
          ? "history_selection_changed"
          : null;
        let configurationId: string | null = null;
        if (!reason && snapshot) reason = "binding_unverified";
        if (!reason) {
          try {
            configurationId = await sessions.freezeLaunch(
              resumeLaunchInput(space, profile, entry, "catalog"),
              candidates,
            );
            if (historyBusy(entry, records)) reason = "input_owned";
            else if (recentWriterConflict(entry, records)) reason = "history_writer_busy";
          } catch (error) {
            reason =
              error instanceof HuhuError
                ? String(error.details?.reason ?? error.code)
                : "native_resume_evidence_unavailable";
          }
        }
        return {
          mode: "resume" as const,
          provider: "codex" as const,
          spaceId: space.id,
          spaceRevision: space.revision,
          history: {
            machineId: mid,
            spaceId: space.id,
            spaceRevision: space.revision,
            historyId: entry.historyId,
            historyRevision: entry.revision,
          },
          nativeSessionId: entry.nativeSessionId,
          historyTitle: entry.title,
          configurationId,
          binding: null,
          available: !reason,
          reason,
        };
      }),
    );
  }
  async function launchDispatchResume(
    target: ResumeTarget,
    requestId: string,
    dispatchId: string,
    prepare: boolean,
    signal: AbortSignal,
  ): Promise<string | null> {
    const history = target.history;
    const configurationId = target.configurationId;
    if (!history || !configurationId || target.spaceRevision !== history.spaceRevision)
      throw errors.invalidInput("请重新选择原生历史");
    const selection = launchHash(target);
    const replay = sessions.historyLaunchReplay(requestId, selection);
    if (replay) {
      const original = await sessions.launch(replay, signal);
      if (sessions.resumeWriterBusy(original))
        throw new HuhuError("RUN_UNKNOWN", "原生历史已有活动写入者", { details: { reason: "history_writer_busy" } });
      if (original.state === "exited" || original.state === "failed") throw errors.notFound("原受控恢复进程已退出");
      return original.id;
    }
    if (!prepare) return null;
    const sp = spaces.validateForLaunch(target.spaceId, history.spaceRevision);
    const profile = files.readOnly ? undefined : codex.historyProfile;
    if (!profile) throw new HuhuError("HEADLESS_UNSUPPORTED", "当前没有受控 Codex 历史资料目录");
    const source = nativeHistoryCandidates("codex", profile)?.get(target.nativeSessionId.toLowerCase());
    const entry =
      source && isWithin(path.join(profile, "sessions"), source) ? readHistoryEntry("codex", source) : undefined;
    if (
      !entry ||
      entry.nativeSessionId !== target.nativeSessionId ||
      entry.historyId !== history.historyId ||
      entry.revision !== history.historyRevision ||
      !inDispatchSpace(sp, entry)
    ) {
      throw errors.notFound("原生历史来源已变化，请重新选择");
    }
    await sessions.reconcile();
    signal.throwIfAborted();
    const id = await claimHistory<string | null>(
      entry,
      requestId,
      null,
      async () =>
        (
          await sessions.launch(
            {
              ...resumeLaunchInput(sp, profile, entry, dispatchId),
              requestId,
              historySelection: selection,
              expectedConfigurationId: configurationId,
            },
            signal,
          )
        ).id,
    );
    if (!id) throw new HuhuError("RUN_UNKNOWN", "原生历史正在使用", { details: { reason: "input_owned" } });
    return id;
  }
  function piFileIdentity(file: string): string | null {
    try {
      const stat = lstatSync(file, { bigint: true });
      return stat.isFile() ? filesystemIdentity(stat) : null;
    } catch {
      return null;
    }
  }
  function historyKeys(
    { provider, nativeSessionId, historyId, file }: HistoryEntry,
    fileIdentity: string | null,
  ): string[] {
    const key = JSON.stringify([
      provider,
      provider === "codex" ? historyId : provider === "pi" ? file : nativeSessionId.toLowerCase(),
    ]);
    // Keep the path claimed even when a later lookup cannot read the inode.
    return fileIdentity === null ? [key] : [key, JSON.stringify([provider, "inode", fileIdentity])];
  }
  function recentWriterConflict(entry: HistoryEntry, records: SessionRecord[]): boolean {
    const now = Date.now();
    return records.some(({ state, historyLaunch }) => {
      const dispatchId = historyLaunch?.dispatch?.id;
      if (
        state !== "exited" ||
        !dispatchId ||
        historyLaunch.history.sourceId !== entry.historyId ||
        historyLaunch.history.revision !== entry.revision
      )
        return false;
      const record = dispatchStore.read(dispatchId);
      return (
        record?.write === "not_sent" && (record.resumeWriterRetry?.after ?? 0) > now && !resumeAbandoned(dispatchId)
      );
    });
  }
  function historyBusy(
    entry: HistoryEntry,
    records: SessionRecord[],
    requestId?: string,
    fileIdentity = entry.provider === "pi" && (resuming.size > 0 || records.length > 0)
      ? piFileIdentity(entry.file)
      : null,
  ): boolean {
    return (
      historyKeys(entry, fileIdentity).some((key) => {
        const pending = resuming.get(key);
        return pending !== undefined && pending.requestId !== requestId;
      }) ||
      records.some(
        (s) => s.requestId !== requestId && blocksHistoryLaunch(s) && mayBeSameHistory(s, entry, fileIdentity),
      )
    );
  }
  async function claimHistory<T>(
    entry: HistoryEntry,
    requestId: string,
    busy: T,
    launch: () => Promise<T>,
  ): Promise<T> {
    const fileIdentity = entry.provider === "pi" ? piFileIdentity(entry.file) : null;
    if (historyBusy(entry, sessions.list(), requestId, fileIdentity)) return busy;
    const claims = historyKeys(entry, fileIdentity).map((key) => {
      const claim = resuming.get(key) ?? { requestId, count: 0 };
      claim.count++;
      resuming.set(key, claim);
      return [key, claim] as const;
    });
    try {
      return await launch();
    } finally {
      for (const [key, claim] of claims) {
        if (--claim.count === 0) resuming.delete(key);
      }
    }
  }
  function historyActionBlocked(
    entry: HistoryEntry,
    action: HistoryLaunch["mode"],
    targetRoot: string,
    detected: DetectInfo | undefined,
    profile?: string,
  ): string | null {
    if ((action === "resume" || entry.provider !== "pi") && !isWithin(targetRoot, entry.cwd))
      return "请在原 Space 中打开此历史会话";
    if (detected?.skipped) return `${detected.displayName} CLI 已停用`;
    if (!detected?.path) return `未找到 ${agentById(entry.provider)?.displayName ?? entry.provider} CLI`;
    if (detected.history?.[action] === false) return historySupportMessage(entry.provider, action);
    try {
      if (entry.provider === "codex" && !statSync(codexHistoryRuntime.helper, { throwIfNoEntry: false })?.isFile())
        return "本机 Codex 历史启动程序不可用";
      resolveAgentLaunch(
        { settings: settingsStore.get(), locatedCommand: detected.path },
        { agentId: entry.provider, mode: "interactive", history: historyArgs(entry, action, entry.historyId, profile) },
      );
      return null;
    } catch (error) {
      return error instanceof HuhuError ? error.message : "原生历史启动配置无效";
    }
  }
  async function historyReference(
    c: CapabilityContext,
    i: z.infer<typeof HistoryReference>,
    launch?: { sent: boolean },
    fresh = false,
  ) {
    const external = isAgentTool(c.caller);
    if (external && (!i.historyId || !i.historyRevision || i.allSpaces))
      throw errors.invalidInput("请选择指定 Space 内的历史记录及其版本");
    if (!isValidNativeId(i.nativeSessionId)) throw errors.invalidInput("会话 id 无效");
    const roots = await historyReadRoots(i, c.caller, c.signal);
    const { selected, matches } = await historyProjection.resolve(historyScope(roots), i, fresh);
    c.signal.throwIfAborted();
    if (!selected)
      throw errors.notFound(
        matches > 1 ? "会话标识不唯一，请重新选择历史记录" : "历史文件或其原工作目录已不可用，请重新查询",
      );
    if (!(await historyReadRoots(i, c.caller, c.signal)).some((root) => isWithin(root, selected.cwd)))
      throw errors.notFound("历史会话已不在所选工作树，请重新查询");
    if (!launch?.sent && i.historyRevision !== undefined && selected.revision !== i.historyRevision)
      throw errors.versionConflict(selected.revision);
    if (external) vaultWorkspaceDirectory(spaceOf(i.spaceId).root, selected.cwd);
    return { selected, unique: matches === 1 };
  }
  async function launchHistory<T>(
    c: CapabilityContext,
    input: z.infer<typeof HistoryLaunchInput>,
    operation: "direct" | "workspace",
    launch: (input: LaunchInput) => Promise<T>,
  ): Promise<T> {
    writable();
    if (isAgentTool(c.caller) && input.allSpaces) throw errors.invalidInput("请选择指定 Space 内的历史记录及其版本");
    const i = { ...input, requestId: launchKey(c, input.requestId) };
    const selection = launchHash({ operation, input });
    const replay = sessions.historyLaunchReplay(i.requestId, selection);
    if (replay) return launch(replay);
    const sp = spaceOf(i.spaceId);
    const sent = sessions.hasLaunchAttempt(i.requestId);
    const { selected: hit } = await historyReference(c, i, { sent });
    const profile =
      hit.provider !== "pi"
        ? nativeHistoryProfile(hit.provider, historyScanEnvironment(), opts.history?.home)
        : undefined;
    const sourceBlocked = historySourceBlocked(hit, profile);
    if (sourceBlocked) throw errors.invalidInput(sourceBlocked);
    const root = i.checkoutRoot ?? sp.root;
    const cwd = i.action === "fork" && hit.provider === "pi" ? root : hit.cwd;
    const history = { ...historyArgs(hit, i.action, i.requestId, profile), revision: i.historyRevision };
    const launchInput = {
      spaceId: sp.id,
      spaceRevision: i.spaceRevision,
      provider: hit.provider,
      requestId: i.requestId,
      history,
      cwd,
      ...(i.checkoutRoot && { checkoutRoot: i.checkoutRoot }),
      ...(!sent && { historySelection: selection }),
    };
    if (sent) return launch(launchInput); // Legacy Pi launch records predate the frozen history reference.
    spaces.validateForLaunch(i.spaceId, i.spaceRevision);
    if (!isWithin(root, cwd)) throw errors.invalidInput("原目录不在目标工作树内，请选择原工作树");
    await sessions.reconcile();
    c.signal.throwIfAborted();
    const result = await claimHistory<T | null>(hit, i.requestId, null, () => launch(launchInput));
    if (result === null) throw errors.invalidInput("这个原生会话可能已在运行或正在打开，请从会话列表核对");
    return result;
  }
  return {
    historyProjection,
    historyReadRoots,
    historyScanEnvironment,
    historyScope,
    nativeKey,
    liveHistoryKey,
    matchesHistory,
    blocksHistoryLaunch,
    historySourceBlocked,
    historyBusy,
    historyActionBlocked,
    historyReference,
    launchHistory,
    resumeTargets,
    launchDispatchResume,
  };
}
export type LocalHistoryActions = ReturnType<typeof createLocalHistoryActions>;
