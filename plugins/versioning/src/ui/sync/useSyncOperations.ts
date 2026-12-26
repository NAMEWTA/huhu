import { useLayoutEffect, useRef, type RefObject } from "react";
import { t } from "../i18n.js";
import { useCall } from "../useCall.js";
import type { PushHeadPreview, PushHeadResult, SyncPreview } from "../../engine/sync.js";
import type { syncView } from "./sync-view.js";

interface RunResult {
  pulled: boolean;
  pushed: boolean;
  committed: boolean;
}

export function useSyncOperations(
  view: ReturnType<typeof syncView>,
  writable: boolean,
  revision: string | undefined,
  scopeOpenRef: RefObject<boolean>,
  active: boolean,
) {
  const call = useCall();
  type Mode = NonNullable<SyncPreview["confirmation"]>["mode"];
  const epoch = useRef(0);
  useLayoutEffect(() => {
    return () => {
      epoch.current++;
      if (view.getSnapshot().preview?.confirmation) view.update({ preview: null });
    };
    // A write invalidates queries, temporarily disabling the controls while sync.status refreshes.
    // Only loss of the active authorized scope invalidates the request itself.
  }, [view, active]);
  async function doPreview(mode?: Mode) {
    if (!active || !writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown)
      return;
    const current = epoch.current;
    view.update({ operation: "preview", msg: null, preview: null, headPreview: null });
    const r = await call<SyncPreview>("sync.preview", mode ? { mode } : {});
    if (mode && epoch.current !== current) {
      view.update({ operation: null });
      return;
    }
    if (!r.ok) view.update({ operation: null, msg: { tone: "error", text: describe(r.code, r.message) } });
    else if ((revision && r.data.comparison.revision !== revision) || r.data.confirmation?.mode !== mode)
      view.update({ operation: null, msg: { tone: "error", text: "同步配置已变化，请重新预览。" } });
    else
      view.update({
        operation: null,
        preview: r.data,
        ...(mode && { group: mode === "pull" ? "pull" : "push", paths: {} }),
      });
  }

  async function doRun(id: string) {
    const current = view.getSnapshot();
    const preview = current.preview;
    const confirmation = preview?.confirmation;
    if (
      !active ||
      !writable ||
      scopeOpenRef.current ||
      current.operation ||
      current.headUnknown ||
      !confirmation ||
      confirmation.id !== id ||
      (revision && revision !== preview.comparison.revision)
    )
      return;
    const { mode } = confirmation;
    view.update({ operation: mode, msg: null, preview: null, headPreview: null, group: "push", paths: {} });
    const r = await call<RunResult>("sync.run", { mode, confirmationId: id });
    if (r.ok) {
      view.update({
        operation: null,
        msg: {
          tone: "ok",
          text: [
            t.sync.done,
            r.data.committed ? "已在本地提交" : "未产生本地提交",
            t.sync.pulledPushed(r.data.pulled, r.data.pushed),
          ].join(" · "),
        },
      });
    } else {
      const commit = r.details?.localCommit;
      const local =
        typeof commit === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)
          ? "已在本地提交 " + commit + "。"
          : "";
      const outcome =
        mode === "pull" ? "" : r.code === "GIT_CONFLICT" ? "未推送到远端。" : "远端结果未确认，请重新预览核对。";
      view.update({
        operation: null,
        msg: { tone: "error", text: local + describe(r.code, r.message) + " " + outcome },
      });
    }
  }

  async function previewHead() {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: "push-head-preview", msg: null, headPreview: null, preview: null });
    const result = await call<PushHeadPreview>("sync.pushHead.preview");
    if (!result.ok)
      view.update({ operation: null, msg: { tone: "error", text: describe(result.code, result.message) } });
    else if (revision && result.data.approval.revision !== revision)
      view.update({ operation: null, msg: { tone: "error", text: "同步配置已变化，请重新预览。" } });
    else view.update({ operation: null, headPreview: result.data });
  }

  async function confirmHead() {
    const current = view.getSnapshot();
    if (!writable || scopeOpenRef.current || current.operation || !current.headPreview?.commits.length) return;
    view.update({ operation: "push-head", msg: null });
    const result = await call<PushHeadResult>("sync.pushHead", { approval: current.headPreview.approval });
    if (result.ok)
      view.update({
        operation: null,
        headPreview: null,
        headUnknown: false,
        msg: { tone: "ok", text: "已只推送核准的提交；远端已回读 " + result.data.remoteHead.slice(0, 12) },
      });
    else {
      // Lost transport responses are also unknown. Never offer a new send for that intent.
      const unknown =
        result.details?.outcome !== "not-sent" &&
        (current.headUnknown ||
          result.details?.outcome === "unknown" ||
          result.code === "INTERNAL" ||
          result.code === "GIT_OFFLINE");
      view.update({
        operation: null,
        headUnknown: unknown,
        headPreview: unknown ? current.headPreview : null,
        msg: {
          tone: "error",
          text: unknown ? "推送结果尚未确认，请回查原推送。" : describe(result.code, result.message),
        },
      });
    }
  }

  return { doPreview, doRun, previewHead, confirmHead };
}
function describe(code: string, message: string): string {
  if (code === "GIT_OFFLINE") return t.sync.offline;
  if (code === "GIT_AUTH_FAILED") return t.sync.authFailed;
  return message;
}
