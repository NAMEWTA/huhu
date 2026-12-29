import { DisplayRulePreferences, noteNamePrefix } from "@huhu/contracts";
import { copyText, type useWorkbenchFeedback } from "@huhu/ui";
import {
  host,
  queryKey,
  useQueryClient,
  useDiscoveredCapabilities,
  type useEngine,
  useEngineEvents,
  useCapability,
  useWorkbenchTimeZone,
} from "@huhu/workbench";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createFilesDeps, indexedFolderCounts, type ListedDirState, type HostFsEntry } from "./filesDeps.js";
import { compileDisplayIgnore } from "../../shared/display-ignore.js";
import { appendDisplayLiteral, displayHidden, displayRuleLines, showAllDisplayEntries } from "./displayRules.js";
import { checkedTreePaths, isAgentsCopyMarker, prepareTreeCopy } from "./tree-path-actions.js";
import { treeChange } from "./tree-events.js";
import { useDirectoryRefresh, useFolderCounts } from "./useDirectoryRefresh.js";
import { r } from "./i18n.js";
import type { ResourceTreeProps } from "./ResourceTree.js";
import { useKnowledgeEditorLocale } from "../useKnowledgeLocale.js";

export function useResourceTree(
  p: ResourceTreeProps,
  engine: ReturnType<typeof useEngine>,
  feedback: ReturnType<typeof useWorkbenchFeedback>,
) {
  const qc = useQueryClient();
  const { vaultId, connectionGeneration } = engine;
  const owner = useRef<typeof engine | null>(engine);
  useLayoutEffect(() => {
    owner.current = engine;
    return () => {
      owner.current = null;
    };
  }, [engine]);
  const access = useRef(0);
  const [generation, setGeneration] = useState(0);
  const [suspended, setSuspended] = useState(false);
  const pathLifetime = useRef<object | null>(null);
  const pathEpoch = useRef(0);
  const menuEpoch = useRef(0);
  const treeChanged = useRef(false);
  useLayoutEffect(() => {
    const alive = {};
    pathLifetime.current = alive;
    return () => {
      if (pathLifetime.current === alive) pathLifetime.current = null;
    };
  }, [engine, generation, vaultId, connectionGeneration]);
  const { lastKnownZone } = useWorkbenchTimeZone();
  const newNotePrefix = useCallback(() => noteNamePrefix(new Date(), lastKnownZone), [lastKnownZone]);
  const chosenLocale = useKnowledgeEditorLocale();
  const locale = chosenLocale ?? "zh-Hans";
  const hiddenQ = useCapability<DisplayRulePreferences>("notes.hidden.get", {});
  const location = useCapability<{ root: string; readOnly: boolean }>("vault.location", {});
  const parsed = useMemo(
    () => (hiddenQ.data ? DisplayRulePreferences.safeParse(hiddenQ.data) : undefined),
    [hiddenQ.data],
  );
  const storedText = parsed?.success ? parsed.data.displayIgnore : undefined;
  const matcher = useMemo(() => {
    if (storedText === undefined) return undefined;
    try {
      return compileDisplayIgnore(storedText);
    } catch {
      return undefined;
    }
  }, [storedText]);
  const prefs = !suspended && parsed?.success && matcher ? parsed.data : undefined;
  const readFailed = hiddenQ.isError || (!!hiddenQ.data && !prefs);
  const predicate = useMemo(() => displayHidden(matcher), [matcher]);
  const ruleText = prefs?.displayIgnore;
  const ruleLines = useMemo(() => (ruleText === undefined ? [] : displayRuleLines(ruleText)), [ruleText]);
  const [showHidden, setShowHidden] = useState(false);
  const pathView = useMemo(
    () => ({ visible: p.visibleFilePaths, version: prefs?.version, readFailed, showHidden, predicate }),
    [p.visibleFilePaths, prefs?.version, readFailed, showHidden, predicate],
  );
  useLayoutEffect(() => {
    pathEpoch.current++;
  }, [pathView]);
  const [managing, setManaging] = useState(false);
  const [loaded, setLoaded] = useState(() => new Map<string, ListedDirState>());
  const loadedRef = useRef(loaded);
  const openSequence = useRef(0);
  useEffect(() => {
    if (!ruleLines.length) {
      setManaging(false);
      setShowHidden(false);
    }
  }, [ruleLines.length]);
  const rules = showHidden ? showAllDisplayEntries : predicate;
  const indexed = useMemo(
    () => p.indexEntries && indexedFolderCounts(p.indexEntries, rules, p.visibleFilePaths),
    [p.indexEntries, rules, p.visibleFilePaths],
  );

  const hiddenRef = useRef(predicate);
  const prefsRef = useRef(prefs);
  const readable = !!prefs && !readFailed;
  const readableRef = useRef(readable);
  const grants = useDiscoveredCapabilities();
  const has = (name: string) => !grants.isError && grants.data?.some((c) => c.name === name) === true;
  const relative = has("notes.hidden.get") && has("vault.list");
  const full = relative && has("vault.location");
  const pathGrants = useRef<{ relative: object | null; full: object | null }>({ relative: null, full: null });
  useLayoutEffect(() => {
    // Discovery may revoke and restore access independently of tree events.
    // A regrant authorizes new requests only. Reveal and relative copy need no local root.
    const current = pathGrants.current;
    current.relative = relative ? (current.relative ?? {}) : null;
    current.full = full ? (current.full ?? {}) : null;
  }, [relative, full]);
  const mayWrite = (name: string) => readable && !location.isError && location.data?.readOnly === false && has(name);
  const writeAllowed = mayWrite("notes.hidden.set");
  const writeAllowedRef = useRef(writeAllowed);
  const writingRules = useRef(false);
  const showRef = useRef(showHidden);
  const rootRef = useRef(location.data?.root ?? "");
  const cb = useRef(p);

  // Tree events must not observe the callbacks of a suspended render, or pick up
  // commands from a replacement engine or a later grant of the same authority.
  const maySelect = relative || (grants.data === undefined && !grants.isError);
  const commands = useMemo(
    () => ({ current: null as ResourceTreeProps | null }),
    [engine, vaultId, connectionGeneration, generation, maySelect, pathView],
  );
  useLayoutEffect(() => {
    loadedRef.current = loaded;
    hiddenRef.current = predicate;
    prefsRef.current = prefs;
    readableRef.current = readable;
    writeAllowedRef.current = writeAllowed;
    showRef.current = showHidden;
    rootRef.current = location.data?.root ?? "";
    cb.current = p;
    commands.current = maySelect ? p : null;
    return () => {
      commands.current = null;
    };
  });
  const onDelete = useCallback(
    (paths: string[]) => {
      if (pathLifetime.current && generation === access.current && readableRef.current)
        commands.current?.onDelete(paths);
    },
    [commands, generation],
  );

  const deps = useMemo(
    () =>
      createFilesDeps({
        engine,
        async initialDocuments() {
          // Loading the initial display rules advances the view epoch before
          // the tree mounts. Only a change of authority or structure retires
          // the initial list before this request starts.
          if (generation || treeChanged.current || !readableRef.current) return;
          const epoch = pathEpoch.current;
          const key = queryKey(engine.vaultId, "notes.list", { filter: "all" });
          const cache = qc.getQueryCache();
          const current = () => cache.find<{ path: string }[]>({ queryKey: key, exact: true });
          const query = current();
          if (!query?.isActive() || query.state.isInvalidated) return;
          if (query.state.fetchStatus === "fetching") await query.promise;
          if (pathEpoch.current !== epoch || current() !== query || !query.isActive()) return;
          const state = query.state;
          if (state.status === "success" && state.fetchStatus === "idle" && !state.isInvalidated) return state.data;
        },
        isCurrent: () =>
          owner.current === engine &&
          engine.vaultId === vaultId &&
          engine.connectionGeneration === connectionGeneration &&
          generation === access.current &&
          !suspended,
        isDisplayHidden: (path, kind) => hiddenRef.current(path, kind),
        getShowHidden: () => showRef.current,
        beforeMutate: (paths) => cb.current.beforeMutate(paths),
        holdOpenPaths: (from, move) => cb.current.holdOpenPaths(from, move),
        onMoved: (m) => cb.current.onMoved(m),
        onListed: (dir, state) => {
          setLoaded((previous) => new Map(previous).set(dir, state));
        },
        getRoot: () => rootRef.current || "/",
      }),
    [engine, vaultId, connectionGeneration, generation, suspended, qc],
  );

  const { folderCount, retainCounts, discardCounts } = useFolderCounts(
    deps,
    readFailed ? undefined : prefs?.version,
    indexed,
    loaded,
    rules,
    p.visibleFilePaths,
    locale,
  );
  const { token, invalidate, ...controls } = useDirectoryRefresh(deps, prefs?.version, showHidden, setLoaded);

  useEngineEvents((event) => {
    const change = treeChange(event);
    if (!change) return;
    treeChanged.current = true;
    menuEpoch.current++;
    pathEpoch.current++;
    if (change.type === "access") {
      // Discard both the host's directory receipts and the child's rendered rows. Do not let
      // an old list, skill open or clipboard request recover access after a later regrant.
      pathLifetime.current = null;
      readableRef.current = writeAllowedRef.current = false;
      loadedRef.current = new Map();
      setLoaded(loadedRef.current);
      setGeneration(++access.current);
      if (change.suspended !== undefined) setSuspended(change.suspended);
      return;
    }
    discardCounts(invalidate(change.paths));
  });

  const native = host();
  const hostPathActions = useMemo(() => {
    const allowed = (entry: HostFsEntry) =>
      (showRef.current || !hiddenRef.current(entry.path, entry.kind)) &&
      (entry.kind === "dir" || !cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(entry.path));
    const beginPathAction = (kind: "full" | "relative") => {
      const life = pathLifetime.current,
        grant = pathGrants.current[kind],
        epoch = pathEpoch.current,
        vaultId = engine.vaultId;
      const current = () =>
        !!life &&
        !!grant &&
        pathGrants.current[kind] === grant &&
        owner.current === engine &&
        generation === access.current &&
        readableRef.current &&
        pathLifetime.current === life &&
        pathEpoch.current === epoch &&
        engine.vaultId === vaultId;
      return { current, vaultId };
    };
    return {
      copyFull: native != null,
      canCopyRestrictedPath: (path: string) => {
        if (owner.current !== engine || generation !== access.current) return false;
        if (!pathLifetime.current || !readable || !relative || !pathGrants.current.relative) return false;
        const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
        const entry = loaded.get(parent)?.entries.find((item) => item.path === path);
        const { visible, showHidden, predicate } = pathView;
        return (
          !!entry &&
          isAgentsCopyMarker(entry) &&
          (showHidden || !predicate(path, entry.kind)) &&
          (entry.kind === "dir" || !visible || visible.has(path))
        );
      },
      revealLabel: (name: string, onlyAnchor: boolean) => {
        if (locale === "en")
          return onlyAnchor ? `Show only “${name}” in file manager` : `Show “${name}” in file manager`;
        return onlyAnchor ? `在系统文件管理器中显示（仅「${name}」）` : `在系统文件管理器中显示「${name}」`;
      },
      copy: async (paths: readonly string[], kind: "full" | "relative") => {
        const { current, vaultId } = beginPathAction(kind);
        try {
          const { count, text } = await prepareTreeCopy(paths, kind, {
            engine,
            native,
            list: deps.inspectDirectory,
            allowed,
            current,
          });
          if (!current()) throw new Error("原 Vault 已切换。");
          const result = await copyText(
            text,
            native
              ? async (value) => {
                  if (!current()) throw new Error("原 Vault 已切换。");
                  await native.copyText(value, { vaultId });
                }
              : undefined,
          );
          if (result !== "copied") throw new Error("剪贴板不可用。");
          if (!current()) {
            feedback(
              locale === "en"
                ? "Paths were copied, but the vault, permissions or selection changed. Check your clipboard."
                : "路径已写入剪贴板，但资料库、权限或选区已变化，请核对。",
              "warning",
            );
            return;
          }
          feedback(
            locale === "en" ? `Copied ${count} paths` : `已复制 ${count} 项${kind === "full" ? "完整" : "相对"}路径`,
            "success",
          );
        } catch {
          feedback(
            locale === "en"
              ? "Path copy failed. Check the selection and clipboard permission."
              : "路径未复制，请确认选区及剪贴板权限后重试。",
            "error",
          );
        }
      },
      ...(native?.openVaultFile && {
        reveal: async (path: string) => {
          const { current, vaultId } = beginPathAction("relative");
          try {
            await checkedTreePaths([path], { list: deps.inspectDirectory, allowed, current });
            if (!current() || (await native.openVaultFile!(path, true, vaultId)) !== "revealed")
              throw new Error("定位失败。");
          } catch {
            feedback(locale === "en" ? "Could not reveal this item." : "无法在系统文件管理器中显示当前项。", "error");
          }
        },
      }),
    };
  }, [engine, generation, native, deps, locale, feedback, relative, full, readable, loaded, pathView]);

  const refetchRules = hiddenQ.refetch;
  const writeHidden = useCallback(
    async (next: string, expectedVersion: string) => {
      if (
        owner.current !== engine ||
        generation !== access.current ||
        !pathLifetime.current ||
        !writeAllowedRef.current ||
        writingRules.current ||
        prefsRef.current?.version !== expectedVersion
      ) {
        feedback("显示规则不可写或已变化，请重新读取后重试。", "warning");
        return false;
      }
      const life = pathLifetime.current;
      writingRules.current = true;
      try {
        const result = DisplayRulePreferences.parse(
          await engine.call(
            "notes.hidden.set",
            {
              kind: "displayRules",
              displayIgnore: next,
              expectedVersion,
            },
            { write: true },
          ),
        );
        const active = () => pathLifetime.current === life && writeAllowedRef.current;
        if (!active()) return false;
        const key = queryKey(engine.vaultId, "notes.hidden.get", {});
        const current = () => qc.getQueryData<DisplayRulePreferences>(key)?.version === expectedVersion;
        if (current()) await qc.cancelQueries({ queryKey: key, exact: true });
        if (!active()) return false;
        if (current()) qc.setQueryData(key, result);
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return pathLifetime.current === life;
      } catch (e) {
        if (pathLifetime.current === life && writeAllowedRef.current) {
          feedback(e instanceof Error ? e.message : String(e), "error");
          void refetchRules();
        }
        return false;
      } finally {
        writingRules.current = false;
      }
    },
    [engine, generation, qc, feedback, refetchRules],
  );
  const onHide = useCallback(
    async (path: string, kind: "file" | "folder") => {
      const current = prefsRef.current;
      if (!current) return;
      try {
        if (!hiddenRef.current(path, kind === "folder" ? "dir" : "file")) {
          const next = appendDisplayLiteral(current.displayIgnore, path, kind === "folder" ? "dir" : "file");
          if (await writeHidden(next, current.version)) feedback("已添加文件显示规则。", "success");
        }
      } catch (e) {
        feedback(e instanceof Error ? e.message : String(e), "error");
      }
    },
    [writeHidden, feedback],
  );
  const onOpen = useCallback(
    (t: { kind: "file" | "folder" | "asset"; path: string; restricted?: boolean }) => {
      if (!commands.current || !pathLifetime.current || generation !== access.current || !readableRef.current) return;
      const serial = ++openSequence.current;
      if (t.kind === "folder") return commands.current.onOpenFolder(t.path);
      if (!t.path.startsWith(".agents/")) return commands.current.onOpenFile(t.path, t.restricted);
      const parent = t.path.includes("/") ? t.path.slice(0, t.path.lastIndexOf("/")) : "";
      const listed = loadedRef.current.get(parent)?.entries.find((entry) => entry.path === t.path);
      if (
        !t.restricted ||
        (listed?.agentsAccess !== "text" && listed?.agentsAccess !== "metadata") ||
        !commands.current.onOpenAgentsFile
      ) {
        feedback("当前技能文件不可用，请刷新目录。", "error");
        return;
      }
      // Only a currently authorized ordinary skill file row opened by this real tree gets
      // the special viewer. Never infer a readable file from a path string.
      const lifetime = pathLifetime.current;
      const epoch = pathEpoch.current;
      const current = () =>
        !!lifetime &&
        pathLifetime.current === lifetime &&
        pathEpoch.current === epoch &&
        openSequence.current === serial &&
        readableRef.current;
      void deps
        .inspectDirectory(parent)
        .then(({ entries }) => {
          if (!current()) return;
          const entry = entries.find((entry) => entry.path === t.path);
          if (
            (entry?.agentsAccess === "text" || entry?.agentsAccess === "metadata") &&
            entry.kind === "file" &&
            entry.protected === "agents" &&
            !entry.linkOutside &&
            !entry.linkCycle &&
            (showRef.current || !hiddenRef.current(entry.path, entry.kind)) &&
            (!cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(entry.path))
          ) {
            commands.current?.onOpenAgentsFile?.(entry.path);
          } else feedback("当前技能文件不可用，请刷新目录。", "error");
        })
        .catch(() => {
          if (current()) feedback("当前技能文件不可用，请刷新目录。", "error");
        });
    },
    [deps, feedback, generation, commands],
  );

  const { isFavorite } = p;
  const menuItems = useMemo(
    () => ({
      capture() {
        const epoch = menuEpoch.current;
        return () => !!commands.current && epoch === menuEpoch.current;
      },
      items(path: string, kind: "file" | "folder", current: () => boolean) {
        const act = (action: "move" | "favorite" | "version") => () => {
          if (!commands.current || !pathLifetime.current || !readableRef.current) return;
          if (current()) commands.current.onMenuAction(action, path, kind);
          else
            feedback(
              locale === "en" ? "Files changed. Reopen the menu." : "文件列表已变化，请重新打开菜单。",
              "warning",
            );
        };
        const move = { id: "move", label: r.move, onSelect: act("move") };
        if (kind !== "file" || !/\.md$/i.test(path)) return [move];
        return [
          move,
          { id: "favorite", label: isFavorite(path) ? r.unfavorite : r.favorite, onSelect: act("favorite") },
          { id: "version", label: r.saveVersion, onSelect: act("version") },
        ];
      },
    }),
    [commands, feedback, isFavorite, locale],
  );

  const explorer = {
    onDelete,
    newNotePrefix,
    folderCount,
    hostPathActions,
    onOpen,
    onHide,
    menuItems,
    locale: chosenLocale,
    refreshToken: token,
    watchDirectories: deps.watchDirectories,
  };
  return {
    generation,
    pathLifetime,
    writeAllowed,
    mayWrite,
    loaded,
    cb,
    deps,
    hiddenRef,
    showRef,
    ...controls,
    locale,
    showHidden,
    setShowHidden(update: Parameters<typeof setShowHidden>[0]) {
      retainCounts();
      setShowHidden(update);
    },
    hiddenQ,
    readFailed,
    prefs,
    ruleLines,
    managing,
    setManaging,
    writeHidden,
    explorer,
  };
}
