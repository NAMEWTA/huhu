import type { Settings } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { useCrossfadePaneActive, useNarrowNavigation } from "@huhu/ui";
import { prepareTextReview } from "@huhu/ui/diff-model";
import { useCapability } from "@huhu/workbench";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAct } from "./useVersioningAction.js";
import { useHistoryPages, type HistoryEntry as Entry } from "./useHistoryPages.js";

// A checkpoint advances the private history HEAD shared by all file pages.
// The project Git index, other plugins and other Vaults are independent.
const checkpointReads = new Set([
  "history.timelinePage",
  "history.timeline",
  "history.read",
  "notes.list",
  "notes.read",
]);

interface NoteRef {
  path: string;
  title: string;
}
export type VersionSelection = { writable: boolean; pathTarget: string | null; onTarget(path: string): void };
export function useFileHistory({ writable, pathTarget, onTarget }: VersionSelection) {
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
  const entryName = (entry: Entry) => entry.title || formatVaultInstant(entry.at, zone);
  const { engine, qc, act, error, pending, clearError } = useAct();
  const active = useCrossfadePaneActive();
  const narrow = useNarrowNavigation();
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const notes = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const parts = pathTarget?.split("/") ?? [];
  const sel = parts[1] === "revision" ? (parts[2] ?? null) : null;
  const path = parts.slice(sel ? 3 : 2).join("/");
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [confirmation, setConfirmation] = useState<{ file: string; entry: Entry; version: string } | null>(null);
  const keepVersion = useRef<HTMLButtonElement>(null);
  const restoreTrigger = useRef<HTMLButtonElement>(null);
  const diffHeading = useRef<HTMLDivElement>(null);
  const chosenRow = useRef<HTMLButtonElement>(null);
  const file = path ? (notes.data?.find((note) => note.path === path)?.path ?? null) : (notes.data?.[0]?.path ?? null);
  const timeline = useHistoryPages(file, sel, active);
  const entries = file ? timeline.data : [];
  const chosen = (sel ? entries.find((e) => e.id === sel) : entries[0]) ?? null;
  const content = useCapability<{ text: string }>(
    "history.read",
    { path: chosen?.path, entryId: chosen?.id },
    { enabled: chosen !== null },
  );
  const current = useCapability<{ text: string; version: string }>(
    "notes.read",
    { path: file },
    { enabled: file !== null },
  );
  const [comparePrevious, setComparePrevious] = useState(false);
  const chosenIndex = chosen ? entries.findIndex((e) => e.id === chosen.id) : -1;
  const previous = chosenIndex >= 0 ? (entries[chosenIndex + 1] ?? null) : null;
  const base = comparePrevious && previous ? "previous" : "current";
  const previousContent = useCapability<{ text: string }>(
    "history.read",
    { path: previous?.path, entryId: previous?.id },
    { enabled: !!previous && active },
  );
  const comparison = base === "current" ? current : previousContent;
  const failedRead = notes.isError
    ? notes
    : timeline.isError
      ? timeline
      : content.isError
        ? content
        : comparison.isError
          ? comparison
          : null;
  const baseText = comparison.data?.text ?? null;
  // 与当前比：历史版本 → 当前内容；与前一版比：前一版 → 所选版本（这一版改了什么）。头部的 +n −m 与下面的差异视图同一份数据
  const diffBefore = base === "current" ? (content.data?.text ?? null) : baseText;
  const diffAfter = base === "current" ? baseText : (content.data?.text ?? null);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const readyForReview = !!chosen && notes.isSuccess && timeline.isSuccess && content.isSuccess;
  const selectedText = content.data?.text;
  const currentText = current.data?.text;
  // Switching to a historical base must not grant permission to replace an
  // unreviewable current file. Keep its exact comparison across base changes.
  const currentReview = useMemo(
    () =>
      readyForReview && current.isSuccess && selectedText !== undefined && currentText !== undefined
        ? prepareTextReview(selectedText, currentText)
        : null,
    [readyForReview, current.isSuccess, selectedText, currentText],
  );
  const exactReview = useMemo(() => {
    if (!readyForReview || !comparison.isSuccess || failedRead) return null;
    if (base === "current") return currentReview;
    return diffBefore !== null && diffAfter !== null ? prepareTextReview(diffBefore, diffAfter) : null;
  }, [readyForReview, comparison.isSuccess, failedRead, base, currentReview, diffBefore, diffAfter]);
  const prepared = useMemo(
    () =>
      exactReview && ignoreWhitespace ? prepareTextReview(exactReview.before, exactReview.after, true) : exactReview,
    [exactReview, ignoreWhitespace],
  );
  const stats = prepared && !("error" in prepared.result) ? prepared.result : null;
  // A whitespace view is presentation only. It cannot make a real comparison
  // that failed the exact review budget eligible for a restoration.
  const exactStats = exactReview && !("error" in exactReview.result) ? exactReview.result : null;
  const diffPanel = useRef<HTMLDivElement>(null);
  const scroll = useRef<{ top: number; left: number; entry: string } | null>(null);
  function changeBase(id: string) {
    if (base === id) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && chosen) scroll.current = { top: body.scrollTop, left: body.scrollLeft, entry: chosen.id };
    setComparePrevious(id === "previous");
  }
  useLayoutEffect(() => {
    const saved = scroll.current;
    if (!saved || !stats) return;
    const body = diffPanel.current?.querySelector<HTMLElement>(".hu-review-body");
    if (body && saved.entry === chosen?.id) {
      body.scrollTop = saved.top;
      body.scrollLeft = saved.left;
    }
    scroll.current = null;
  }, [chosen?.id, stats, base]);

  const selection = useRef({ file, pathTarget, name, active });
  useLayoutEffect(() => {
    selection.current = { file, pathTarget, name, active };
    return () => {
      selection.current.active = false;
    };
  });
  const currentReady =
    notes.isSuccess &&
    !notes.isError &&
    !notes.isFetching &&
    !notes.isPaused &&
    current.isSuccess &&
    !current.isError &&
    !current.isFetching &&
    !current.isPaused &&
    !!current.data.version;
  const canSave = active && writable && !!file && !!name.trim() && currentReady && !pending;
  async function save() {
    if (!canSave || !file || !current.data) return;
    const before = selection.current;
    const entry = await act<Entry | null>(
      "history.checkpoint",
      { path: file, title: name.trim(), expectedVersion: current.data.version },
      {
        success: "版本已保存",
        refresh: () =>
          qc.invalidateQueries({
            predicate: ({ queryKey: [id, cap] }) =>
              id === engine.vaultId && typeof cap === "string" && checkpointReads.has(cap),
          }),
      },
    );
    const now = selection.current;
    if (!entry || !entry.id || before.file !== now.file || before.pathTarget !== now.pathTarget) return;
    if (before.name === now.name) setName("");
    if (!now.active) return;
    setOk(false);
    setComparePrevious(false);
    setReturnedFrom(null);
    onTarget(["history", "revision", entry.id, file].join("/"));
  }

  const restoring = pending === "history.restore";
  const canRestore =
    active &&
    writable &&
    currentReady &&
    !timeline.isFetching &&
    !content.isFetching &&
    !content.isPaused &&
    !comparison.isFetching &&
    !comparison.isPaused &&
    !!chosen &&
    !timeline.isError &&
    !!exactStats &&
    !!currentReview &&
    !("error" in currentReview.result) &&
    content.data?.text !== current.data?.text;
  const changed =
    confirmation &&
    (confirmation.file !== file ||
      confirmation.entry.id !== chosen?.id ||
      confirmation.version !== current.data?.version);
  function cancelRestore() {
    if (!confirmation || restoring) return;
    setConfirmation(null);
    clearError();
    // A comparison may have moved on while the confirmation was open.
    // Re-read only the original file if it still owns the visible detail.
    if (active && confirmation.file === file && (changed || error)) void current.refetch();
  }
  async function restore() {
    if (!confirmation || changed || !canRestore || pending) return;
    const result = await act<{ restored: boolean }>("history.restore", {
      path: confirmation.file,
      entryId: confirmation.entry.id,
      expectedCurrentVersion: confirmation.version,
    });
    if (result) {
      setOk(result.restored);
      setConfirmation(null);
    }
  }
  return {
    zone,
    entryName,
    error,
    pending,
    clearError,
    narrow,
    returnedFrom,
    setReturnedFrom,
    notes,
    sel,
    path,
    name,
    setName,
    ok,
    setOk,
    confirmation,
    setConfirmation,
    keepVersion,
    restoreTrigger,
    diffHeading,
    chosenRow,
    file,
    timeline,
    entries,
    chosen,
    current,
    setComparePrevious,
    previous,
    base,
    failedRead,
    diffBefore,
    diffAfter,
    setIgnoreWhitespace,
    prepared,
    stats,
    diffPanel,
    changeBase,
    canSave,
    save,
    restoring,
    canRestore,
    changed,
    cancelRestore,
    restore,
  } as const;
}
