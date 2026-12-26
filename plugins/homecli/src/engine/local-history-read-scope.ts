import { errors } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import type { z } from "zod";
import { entryOf } from "../shared/settings.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import type { HistoryScope } from "./capabilities.js";
import { historyProfileKey } from "./history/scanner.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import type { AgentSettingsStore } from "./settings.js";
import type { SpaceStore } from "./spaces.js";

/** Resolve each read against the live workspace and profile configuration. */
export function createLocalHistoryReadScope({
  opts,
  spaceOf,
  spaces,
  settingsStore,
}: {
  opts: { history?: { home?: string; env?: NodeJS.ProcessEnv } };
  spaceOf: (id: string) => Space;
  spaces: Pick<SpaceStore, "list" | "validateForLaunch">;
  settingsStore: Pick<AgentSettingsStore, "get">;
}) {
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
  return { historyReadRoots, historyScanEnvironment, historyScope };
}
