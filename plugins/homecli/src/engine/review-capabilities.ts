import { errors, HuhuError, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type HuhuApi } from "@huhu/kernel";
import { protectedKindOf } from "@huhu/vault";
import type { Space } from "../shared/space.js";
import { mainAgentDescriptors } from "./capabilities.js";
import { launchHash } from "./launch-binding.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import { reviewDiff } from "./review.js";
import type { SessionCapabilityAccess } from "./session-capabilities.js";
import type { SessionsService } from "./sessions.js";
import { isAgentTool, vaultWorkspaceDirectory, workspaceStamp } from "./tool-access.js";
import type { SpaceStore } from "./spaces.js";

/** The review snapshot and its comment operations belong to this plugin instance. */
export function registerReviewCapabilities(
  api: HuhuApi,
  {
    sessions,
    spaces,
    spaceOf,
    writable,
    access,
  }: {
    sessions: SessionsService;
    spaces: SpaceStore;
    spaceOf: (id: string) => Space;
    writable: () => void;
    access: SessionCapabilityAccess;
  },
): void {
  const { checkedSession } = access;
  const diffs = new Map<
    string,
    { stamp: string; view: Awaited<ReturnType<typeof reviewDiff>> & { observedAt: string; diffRevision: string } }
  >();
  const reviewSnapshot = (space: ReturnType<typeof spaceOf>) => {
    const snapshot = diffs.get(space.id);
    if (!snapshot || snapshot.stamp !== workspaceStamp(space))
      throw new HuhuError("GIT_OFFLINE", "当前 Space 没有可核实的 Git 变更快照");
    return snapshot.view;
  };
  api.defineCapability(
    bindCapability(
      mainAgentDescriptors.reviewDiff,
      async ({ caller, signal }, { spaceId, spaceRevision, checkoutRoot }) => {
        const space = spaceOf(spaceId);
        if (checkoutRoot) {
          if (caller !== "desktop" || spaceRevision === undefined)
            throw errors.permissionDenied("请在本机桌面选择工作树审查变更");
          spaces.validateForLaunch(spaceId, spaceRevision);
          const tree = await verifyLocalCheckout(space.root, checkoutRoot, signal);
          spaces.validateForLaunch(spaceId, spaceRevision);
          const diff = await reviewDiff(tree.root);
          signal.throwIfAborted();
          return diff;
        }
        if (isAgentTool(caller)) {
          if (spaceRevision !== space.revision) throw errors.versionConflict(String(space.revision));
          vaultWorkspaceDirectory(space.root, space.root);
          return reviewSnapshot(space);
        }
        const stamp = workspaceStamp(space);
        const diff = await reviewDiff(space.root);
        signal.throwIfAborted();
        if (workspaceStamp(spaceOf(spaceId)) === stamp) {
          const files = diff.files.filter(
            ({ path, oldPath }) => !protectedKindOf(path) && (!oldPath || !protectedKindOf(oldPath)),
          );
          const snapshot = { ...diff, files };
          diffs.set(spaceId, {
            stamp,
            view: { ...snapshot, observedAt: new Date().toISOString(), diffRevision: launchHash([stamp, snapshot]) },
          });
        }
        return diff;
      },
    ),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.reviewComments, (c, i) => {
      checkedSession(c, i.sessionId, i, "space");
      return sessions.comments(i.sessionId);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.reviewCommentAdd, (c, i) => {
      writable();
      const selected = checkedSession(c, i.sessionId, i, "version");
      if (selected) {
        const snapshot = reviewSnapshot(spaceOf(selected.spaceId));
        if (snapshot.diffRevision !== i.diffRevision) throw errors.versionConflict(snapshot.diffRevision);
        const file = snapshot.files.find(({ path }) => path === i.path);
        if (
          !file?.hunks.some(({ lines }) =>
            lines.some((line) => (i.side === "old" ? line.oldLine : line.newLine) === i.line),
          )
        )
          throw errors.notFound("快照中没有选定的文件行");
      }
      const comment = sessions.addComment(i.sessionId, { path: i.path, side: i.side, line: i.line, text: i.text });
      const { text: _text, ...receipt } = comment;
      return receipt;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.reviewCommentDelete, (c, i) => {
      writable();
      const selected = checkedSession(c, i.sessionId, i, "version");
      if (selected?.reviewComments?.find(({ id }) => id === i.commentId)?.sending)
        throw errors.invalidInput("请先核实这条意见的发送状态");
      sessions.deleteComment(i.sessionId, i.commentId);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.reviewSend, async (c, i) => {
      if (!i.dryRun) writable();
      const selected = checkedSession(c, i.sessionId, i, i.dryRun ? "version" : "binding");
      if (selected && (!i.commentIds?.length || launchHash(selected) !== i.expectedRevision))
        throw errors.invalidInput("请选择原会话版本和要发送的意见");
      const { text, sent } = await sessions.sendComments(
        i.sessionId,
        i.commentIds,
        i.dryRun,
        selected && i.generation,
        isWorkbenchCaller(c.caller) ? i.controlId : undefined,
      );
      return selected || c.parentOperationId || !i.dryRun ? { sent } : { sent, text };
    }),
  );
}
