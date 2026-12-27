import { pluginUninstallTarget, type PluginSelectionResult, type PluginStatus } from "@huhu/contracts";
import { useRetainedValue, useWorkbenchFeedback } from "@huhu/ui";
import { useLayoutEffect, useRef, useState } from "react";
import { CapabilityError, type EngineClient } from "../engine-client/client.js";
import { type useCapability, useQueryClient } from "../engine-client/react.js";
import { uncertainPackage } from "../settings/package-receipts.js";
import { runExternalCommand, type ExternalCommandRef } from "./run-command.js";

export type PluginCenterRead<T> = ReturnType<typeof useCapability<T>>;
type PluginPreferences = { state: "ready" | "missing" | "unrecognized"; revision: number };
type PluginIdentity = Pick<PluginStatus, "id" | "version" | "origin" | "installationId" | "contentDigest">;
type Change = {
  id: string;
  expectedVersion: string;
  enabled?: boolean;
  alsoEnabled?: string[];
  alsoDisabled?: string[];
  trustContent?: string;
};
type Review =
  | { kind: "restore"; change: Change; plugin: PluginStatus }
  | { kind: "dependencies"; change: Change; alsoEnabled: string[]; alsoDisabled: string[] }
  | { kind: "trust"; change: Change; plugin: PluginStatus; changed: boolean };

export const requiresTrust = (reason: unknown): boolean => reason === "untrusted" || reason === "hash-mismatch";
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
const uninstallChanged = "扩展已变化，请核对后重新确认卸载。";
const matchesSelection = (selection: PluginIdentity) => (plugin: PluginStatus) =>
  plugin.id === selection.id &&
  plugin.version === selection.version &&
  plugin.origin === selection.origin &&
  plugin.installationId === selection.installationId &&
  plugin.contentDigest === selection.contentDigest;

type PluginCenterActionInputs = {
  engine: EngineClient;
  list: PluginCenterRead<PluginStatus[]>;
  preferences: PluginCenterRead<PluginPreferences>;
  plugins: PluginStatus[];
  writeBlocked: boolean;
  onUninstalled(): void;
};

// The root owns the engine-generation lifetime. All mutations, review drafts,
// retained dialogs, one write lock, readback, and feedback have one owner.
export function usePluginCenterActions({
  engine,
  list,
  preferences,
  plugins,
  writeBlocked,
  onUninstalled,
}: PluginCenterActionInputs) {
  const qc = useQueryClient();
  const [reviewDraft, setReview] = useState<Review>();
  const [uninstallDraft, setUninstall] = useState<PluginIdentity & { title: string; erase: boolean }>();
  const review = useRetainedValue(reviewDraft);
  const uninstall = useRetainedValue(uninstallDraft);
  const reviewOpen = reviewDraft !== undefined;
  const toast = useWorkbenchFeedback(engine.vaultId);
  const authority = useRef(0);
  const latestChange = useRef<(input: Change) => Promise<void>>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; command?: boolean }>();
  const [dialogError, setDialogError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const uninstallCurrent = !!uninstallDraft && plugins.some(matchesSelection(uninstallDraft));
  const uninstallOpen = !!uninstallDraft && (busy || (uninstallCurrent && !writeBlocked));
  useLayoutEffect(() => {
    if (!uninstallDraft || uninstallOpen) return;
    setUninstall(undefined);
    setFeedback({ text: writeBlocked ? "暂时无法卸载扩展，请稍后重新确认。" : uninstallChanged, error: true });
  }, [uninstallDraft, uninstallOpen, writeBlocked]);
  const [saved, setSaved] = useState<{ result: PluginSelectionResult; updatedAt: number; errorCount: number }>();
  // Never publish a partial receipt to the shared catalog. A successful read
  // supersedes the receipt even when the list is structurally unchanged.
  const receipt = list.isError && saved && saved.updatedAt === list.dataUpdatedAt ? saved.result : undefined;
  useLayoutEffect(() => {
    if (saved && !receipt && list.errorUpdateCount >= saved.errorCount) setSaved(undefined);
  }, [saved, receipt, list.errorUpdateCount]);
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const cancelReview = useRef<HTMLButtonElement>(null);
  const cancelUninstall = useRef<HTMLButtonElement>(null);

  async function reread() {
    const [latest] = await Promise.all([
      list.refetch(),
      preferences.refetch(),
      qc.invalidateQueries({
        predicate: ({ queryKey: [vaultId, capability] }) =>
          vaultId === engine.vaultId &&
          typeof capability === "string" &&
          /^(?:plugins\.(?:commands|examples)|capabilities\.|health\.|home\.)/.test(capability),
      }),
    ]);
    return latest;
  }

  async function change(input: Change) {
    if (writeBlocked || lock.current) return;
    const epoch = authority.current;
    const mayUndo = () => authority.current === epoch && !!latestChange.current;
    lock.current = true;
    setBusy(true);
    setDialogError(undefined);
    setFeedback(undefined);
    try {
      const { enabled, ...options } = input;
      let result: PluginSelectionResult | undefined;
      let failure: unknown;
      try {
        result =
          enabled === undefined
            ? await engine.call<PluginSelectionResult>("plugins.resetToDefault", options, { write: true })
            : await engine.call<PluginSelectionResult>("plugins.setEnabled", { ...options, enabled }, { write: true });
      } catch (error) {
        failure = error;
      }
      const read = await reread();
      const latest = read.isError ? undefined : read.data;
      if (result) {
        setReview(undefined);
        if (read.isError) {
          if (
            result.id === input.id &&
            result.version === input.expectedVersion &&
            read.data?.some(matchesSelection(result))
          ) {
            setSaved({ result, updatedAt: read.dataUpdatedAt, errorCount: read.errorUpdateCount });
          }
          return;
        }
        setFeedback({ text: result.runtimeState === "failed" ? "选择已保存，插件启动失败。" : "已更新插件选择。" });
        const previous = plugins.find(({ id }) => id === input.id);
        if (
          input.enabled === false &&
          previous?.desiredEnabled &&
          !result.desiredEnabled &&
          mayUndo() &&
          matchesSelection(previous)(result) &&
          latest?.some(matchesSelection(previous))
        ) {
          const { id, title, version, selectionSource } = previous;
          toast(`已停用「${title}」`, "success", {
            action: {
              label: "撤销",
              onClick: () => {
                if (!mayUndo()) return;
                void list.refetch().then((fresh) => {
                  if (!mayUndo()) return;
                  if (fresh.isError) {
                    toast("无法读取最新插件状态，请刷新后重试。", "error");
                    return;
                  }
                  const plugin = fresh.data?.find(matchesSelection(previous));
                  if (!plugin) {
                    toast("插件已变化，请核对后重新启用。", "error");
                    return;
                  }
                  if (!plugin.desiredEnabled) {
                    return latestChange.current?.({
                      id,
                      expectedVersion: version,
                      ...(selectionSource === "user" && { enabled: true }),
                    });
                  }
                });
              },
            },
          });
        }
        return;
      }
      if (failure instanceof CapabilityError) {
        const reason = failure.details?.["reason"];
        if (reason === "dependency-confirmation") {
          setReview({
            kind: "dependencies",
            change: input,
            alsoEnabled: strings(failure.details?.["alsoEnabled"]),
            alsoDisabled: strings(failure.details?.["alsoDisabled"]),
          });
          return;
        }
        const changed = failure.code === "VERSION_CONFLICT" && input.trustContent !== undefined;
        if (changed || requiresTrust(reason)) {
          const refreshed = latest?.find(({ id }) => id === input.id);
          if (refreshed?.contentDigest) {
            const updated: Change = { ...input, expectedVersion: refreshed.version };
            delete updated.trustContent;
            setReview({ kind: "trust", change: updated, plugin: refreshed, changed });
            return;
          }
          setReview(undefined);
          setFeedback({ text: "暂时无法核对扩展摘要，请重新读取插件状态。", error: true });
          return;
        }
      }
      const message =
        failure instanceof CapabilityError && failure.details?.["outcome"] === "unknown"
          ? "结果仍待确认，已重新请求插件状态。"
          : errorMessage(failure);
      if (
        reviewOpen &&
        !(
          failure instanceof CapabilityError &&
          (failure.code === "VERSION_CONFLICT" || failure.details?.["outcome"] === "unknown")
        )
      )
        setDialogError(message);
      else {
        setReview(undefined);
        setFeedback({ text: message, error: true });
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  // A toast can outlive the mounted panel. Returning to a writable state
  // must not rearm undo callbacks from before a permission or engine change.
  useLayoutEffect(
    () => () => {
      authority.current++;
      latestChange.current = null;
    },
    [engine, writeBlocked],
  );
  useLayoutEffect(() => {
    latestChange.current = writeBlocked ? null : change;
  });

  function start(plugin: PluginStatus, trigger: HTMLButtonElement, enabled?: boolean) {
    returnFocus.current = trigger;
    const input: Change = { id: plugin.id, expectedVersion: plugin.version, ...(enabled !== undefined && { enabled }) };
    if (enabled === undefined) {
      setDialogError(undefined);
      setReview({ kind: "restore", change: input, plugin });
    } else if (enabled && requiresTrust(plugin.reasonCode) && plugin.contentDigest) {
      setFeedback(undefined);
      setDialogError(undefined);
      setReview({ kind: "trust", change: input, plugin, changed: false });
    } else void change(input);
  }

  function acceptReview() {
    if (!review) return;
    if (review.kind === "dependencies")
      void change({ ...review.change, alsoEnabled: review.alsoEnabled, alsoDisabled: review.alsoDisabled });
    else if (review.kind === "restore") {
      const { plugin } = review;
      if (plugin.defaultEnabled && requiresTrust(plugin.reasonCode) && plugin.contentDigest)
        setReview({ kind: "trust", change: review.change, plugin, changed: false });
      else void change(review.change);
    } else if (review.plugin.contentDigest)
      void change({ ...review.change, trustContent: review.plugin.contentDigest });
  }

  async function submitUninstall() {
    if (!uninstallDraft || !uninstallCurrent || lock.current || writeBlocked) return;
    lock.current = true;
    setBusy(true);
    setDialogError(undefined);
    try {
      const target = pluginUninstallTarget(uninstallDraft);
      await engine.call("plugins.uninstall", { ...target, eraseData: uninstallDraft.erase }, { write: true });
      await reread();
      setUninstall(undefined);
      onUninstalled();
      setFeedback({ text: "扩展已卸载。" });
    } catch (error) {
      if (uncertainPackage(error)) {
        setUninstall(undefined);
        setFeedback({ text: "卸载结果仍待确认，已重新请求插件状态。", error: true });
      } else if (
        error instanceof CapabilityError &&
        (error.code === "VERSION_CONFLICT" || error.code === "NOT_FOUND")
      ) {
        setUninstall(undefined);
        setFeedback({ text: uninstallChanged, error: true });
      } else setDialogError(errorMessage(error));
      await reread();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function openUninstall(plugin: PluginStatus, trigger: HTMLButtonElement) {
    returnFocus.current = trigger;
    setFeedback(undefined);
    setDialogError(undefined);
    const { id, title, version, origin, installationId, contentDigest } = plugin;
    setUninstall({ id, title, version, origin, installationId, contentDigest, erase: false });
  }

  function runCommand(command: ExternalCommandRef) {
    void runExternalCommand(engine, command)
      .then((text) => {
        setFeedback({ text, command: true });
        void reread();
      })
      .catch((error: unknown) => setFeedback({ text: errorMessage(error), error: true }));
  }

  const cannotChange = (plugin: PluginStatus) => busy || writeBlocked || plugin.reasonCode === "invalid-manifest";

  return {
    reread,
    hasReceipt: !!receipt,
    plugins: receipt ? plugins.map((plugin) => (matchesSelection(receipt)(plugin) ? receipt : plugin)) : plugins,
    feedback,
    setFeedback,
    busy,
    cannotChange,
    start,
    runCommand,
    openUninstall,
    review,
    reviewOpen,
    uninstall,
    uninstallOpen,
    setReview,
    setUninstall,
    acceptReview,
    submitUninstall,
    dialogError,
    returnFocus,
    cancelReview,
    cancelUninstall,
  };
}

export type PluginCenterActions = ReturnType<typeof usePluginCenterActions>;
