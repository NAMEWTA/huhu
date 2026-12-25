import path from "node:path";
import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type CapabilityContext, type HuhuApi } from "@huhu/kernel";
import { protectedKindOf } from "@huhu/vault";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { sessionPlacement } from "../shared/workspace-layout.js";
import { mainAgentDescriptors } from "./capabilities.js";
import type { AgentDetector } from "./detect.js";
import type { HerdrCore } from "./herdr-core.js";
import { isUuidHistoryId, nativeHistoryProfile, readSelectedHistory, type HistoryEntry } from "./history/scanner.js";
import { readTranscript } from "./history/transcript.js";
import type { LocalHistoryActions } from "./local-history-actions.js";
import type { PinStore } from "./pins.js";
import type { SessionCapabilityAccess } from "./session-capabilities.js";
import type { OnSessionCreated, SessionRecord, SessionsService } from "./sessions.js";
import type { SpaceStore } from "./spaces.js";
import { isAgentTool } from "./tool-access.js";
import type { WorkspaceLayoutService } from "./workspace-layout.js";

/** Local history reads, pins, launches and location share the same history owner. */
export function registerLocalHistoryCapabilities(
  api: HuhuApi,
  {
    opts,
    actions,
    spaces,
    sessions,
    detector,
    core,
    pins,
    workspaceLayout,
    onLaunch,
    spaceOf,
    writable,
    access,
  }: {
    opts: { history?: { home?: string; env?: NodeJS.ProcessEnv } };
    actions: LocalHistoryActions;
    spaces: SpaceStore;
    sessions: SessionsService;
    detector: AgentDetector;
    core: HerdrCore;
    pins: PinStore;
    workspaceLayout: WorkspaceLayoutService;
    onLaunch: (context: CapabilityContext) => OnSessionCreated | undefined;
    spaceOf: (id: string) => Space;
    writable: () => void;
    access: SessionCapabilityAccess;
  },
): void {
  const {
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
  } = actions;
  const { replayableSession } = access;
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyList, async ({ caller, signal }, i) => {
      const external = isAgentTool(caller);
      if (external && i.allSpaces) throw errors.invalidInput("请选择一个 Space 来查询历史");
      const roots = await historyReadRoots(i, caller, signal);
      const live = new Map<string, SessionRecord[]>();
      const records =
        isWorkbenchCaller(caller) && !api.vault.files.readOnly ? sessions.listWithHistoryIdentities() : sessions.list();
      for (const session of records) {
        const id = session.nativeSessionId ?? session.historyLaunch?.history.nativeId;
        if (!blocksHistoryLaunch(session) || !id) continue;
        const key = liveHistoryKey(session.provider, id);
        const matches = live.get(key) ?? [];
        matches.push(session);
        live.set(key, matches);
      }
      const env = historyScanEnvironment();
      const r = await historyProjection.scan({
        ...historyScope(roots, env),
        ...(i.provider && { providers: [i.provider] }),
      });
      signal.throwIfAborted();
      const pinned = pins.list(i.spaceId);
      const available =
        !external &&
        r.entries.some(
          (entry) => entry.provider === "pi" || entry.provider === "agy" || isUuidHistoryId(entry.nativeSessionId),
        )
          ? await detector.detect()
          : detector.snapshot();
      if (JSON.stringify(await historyReadRoots(i, caller, signal)) !== JSON.stringify(roots))
        throw errors.notFound("工作树目录已变化，请重新查询历史");
      const targetRoot = i.checkoutRoot ?? spaceOf(i.spaceId).root;
      const profiles = {
        claude: nativeHistoryProfile("claude", env, opts.history?.home),
        codex: nativeHistoryProfile("codex", env, opts.history?.home),
        agy: nativeHistoryProfile("agy", env, opts.history?.home),
      };
      const counts = new Map<string, number>();
      for (const entry of r.entries) counts.set(nativeKey(entry), (counts.get(nativeKey(entry)) ?? 0) + 1);
      const query = i.query.normalize("NFC").toLowerCase();
      const matching = r.entries
        .filter(({ cwd }) => !external || !protectedKindOf(cwd.split(path.sep).join("/")))
        .filter(
          (e) =>
            !query ||
            [e.title, e.nativeSessionId, e.cwd].some((text) => text.normalize("NFC").toLowerCase().includes(query)),
        );
      const liveMatches = (e: HistoryEntry) => live.get(liveHistoryKey(e.provider, e.nativeSessionId)) ?? [];
      const isActive = (e: HistoryEntry) =>
        !external &&
        liveMatches(e).filter((session) => session.state === "running" && matchesHistory(session, e)).length === 1;
      const isPinned = (e: HistoryEntry) =>
        pinned.has(e.historyId) ||
        pinned.has(e.legacyHistoryId) ||
        (counts.get(nativeKey(e)) === 1 && pinned.has(nativeKey(e)));
      const ordered = [...matching.filter(isPinned), ...matching.filter((e) => !isPinned(e))];
      const noCandidates = new Map<string, string | null>();
      const view = (entry: HistoryEntry) => {
        const { file: _file, legacyHistoryId: _legacy, ...e } = entry;
        const active = isActive(entry);
        const possiblyActive = !active && historyBusy(entry, liveMatches(entry));
        const profile = e.provider === "pi" ? undefined : profiles[e.provider];
        const files = r.candidates.get(e.provider) ?? noCandidates;
        const detected = available.find(({ id }) => id === e.provider);
        const commonBlock = active
          ? "此会话正在运行，可前往原分栏"
          : possiblyActive
            ? "可能已在运行，请从会话列表核对"
            : historySourceBlocked(entry, profile, files);
        const resumeBlocked = commonBlock ?? historyActionBlocked(entry, "resume", targetRoot, detected, profile);
        const forkBlocked = commonBlock ?? historyActionBlocked(entry, "fork", targetRoot, detected, profile);
        return {
          ...e,
          active,
          possiblyActive,
          canResume: resumeBlocked === null,
          canFork: forkBlocked === null,
          resumeBlocked,
          forkBlocked,
          pinned: isPinned(entry),
        };
      };
      const end = i.offset + i.limit;
      const page = (entries: ReturnType<typeof view>[], total: number) => ({
        entries,
        skipped: r.skipped,
        total,
        nextOffset: end < total ? end : null,
        limitedProviders: r.limitedProviders,
      });
      signal.throwIfAborted();
      if (i.filter === "resumable") {
        const resumable = ordered.map(view).filter(({ canResume }) => canResume);
        return page(resumable.slice(i.offset, end), resumable.length);
      }
      const visible = i.filter === "active" ? ordered.filter(isActive) : ordered;
      return page(visible.slice(i.offset, end).map(view), visible.length);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyRead, async (c, i) => {
      const { selected: hit } = await historyReference(c, i);
      if (hit.provider === "agy" && hit.partial) return { messages: [], truncated: true };
      const transcript = readSelectedHistory(
        hit.provider,
        hit.file,
        hit.nativeSessionId,
        hit.historyId,
        (fd) => readTranscript(hit.provider, fd),
        hit.revision,
        hit.cwd,
      );
      if (!transcript) throw errors.notFound("历史文件已变化，请重新选择");
      return transcript;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyPin, async (c, i) => {
      writable();
      const { selected, unique } = await historyReference(c, i, undefined, true);
      const legacyKeys = [selected.legacyHistoryId];
      if (unique) legacyKeys.push(nativeKey(selected));
      pins.set(i.spaceId, selected.historyId, i.pinned, legacyKeys);
      return { pinned: i.pinned };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyResume, (c, i) =>
      launchHistory(c, i, "direct", async (input) =>
        replayableSession(c, await sessions.launch(input, c.signal, onLaunch(c)), i.requestId),
      ),
    ),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyWorkspaceLaunch, (c, i) =>
      launchHistory(c, i, "workspace", (input) =>
        workspaceLayout.launch(input, i.target, i.baseVersion, c.signal, onLaunch(c)),
      ),
    ),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.historyLocate, async (c, i) => {
      const { selected } = await historyReference(c, i);
      const external = isAgentTool(c.caller);
      const observer = external ? core.connected : undefined;
      if (observer === null) throw new HuhuError("HERDR_UNAVAILABLE", "当前连接无法核对原历史会话的分栏");
      const bound = sessions
        .list(external ? i.spaceId : undefined)
        .filter((s) => s.state === "running" && matchesHistory(s, selected));
      const session = bound.length === 1 ? bound[0] : undefined;
      if (!session?.terminalId || !spaceCanLaunch(spaces.list().find((s) => s.id === session.spaceId)))
        throw errors.notFound("原会话已关闭或无法核对");
      const execution = await sessions.executionSession(session.id, observer);
      if (!execution || execution.finished || execution.binding.coreAddress !== session.terminalId)
        throw errors.notFound("原会话已关闭或无法核对");
      const view = await workspaceLayout.read(session.spaceId, !external);
      const placement = sessionPlacement(view.layout, session.id);
      if (!placement && !isWorkbenchCaller(c.caller)) throw errors.notFound("原会话的分栏已变化，请重新查询");
      return {
        spaceId: session.spaceId,
        sessionId: session.id,
        terminalId: session.terminalId,
        generation: execution.binding.processGeneration,
        tab: placement?.tab ?? null,
        leaf: placement?.leaf ?? null,
      };
    }),
  );
}
