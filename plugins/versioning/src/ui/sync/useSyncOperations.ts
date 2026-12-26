import type { RefObject } from "react";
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
) {
  const call = useCall();
  async function doPreview() {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: "preview", msg: null, headPreview: null });
    const r = await call<SyncPreview>("sync.preview", {});
    if (!r.ok) view.update({ operation: null, msg: { tone: "error", text: describe(r.code, r.message) } });
    else if (revision && r.data.comparison.revision !== revision)
      view.update({ operation: null, msg: { tone: "error", text: "同步配置已变化，请重新预览。" } });
    else view.update({ operation: null, preview: r.data });
  }

  async function doRun(m: "pull" | "push" | "sync") {
    if (!writable || scopeOpenRef.current || view.getSnapshot().operation || view.getSnapshot().headUnknown) return;
    view.update({ operation: m, msg: null, preview: null, headPreview: null, group: "push", paths: {} });
    const r = await call<RunResult>("sync.run", { mode: m });
    if (r.ok)
      view.update({
        operation: null,
        msg: { tone: "ok", text: `${t.sync.done}：${t.sync.pulledPushed(r.data.pulled, r.data.pushed)}` },
      });
    else
      view.update({
        operation: null,
        msg: r.code === "GIT_CONFLICT" ? null : { tone: "error", text: describe(r.code, r.message) },
      });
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
