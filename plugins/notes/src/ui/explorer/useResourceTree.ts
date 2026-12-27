import { DisplayRulePreferences, noteNamePrefix, type VaultIndexSnapshot } from "@huhu/contracts";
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
import { useKnowledgeEditorLocale } from "../useKnowledgeLocale.js";

export interface ResourceTreeProps {
  treeCommand?: { kind: "collapse" | "locate" } | undefined;
  visibleFilePaths: ReadonlySet<string> | null;
  indexEntries: VaultIndexSnapshot["entries"] | undefined;
  /** 当前打开的文件路径（树据此高亮）。 */
  selected: string | null;
  selectedFolder?: string | null | undefined;
  onOpenFile(path: string, restricted?: boolean): void;
  onOpenAgentsFile?(path: string): void;
  onOpenFolder(path: string): void;
  /** A08：移动 / 重命名 / 复制 / 删除之前，先把打开着的相关文档落盘；false = 失败，操作取消。 */
  beforeMutate(paths: string[]): Promise<boolean>;
  holdOpenPaths<T>(from: string, move: () => Promise<T>): Promise<T>;
  /** 内部改名 / 移动完成后的重定位（标签、选中项、展开状态）。 */
  onMoved(moved: Record<string, string>): void;
  onDelete(paths: string[]): void;
  /** 右键菜单里 Huhu 既有能力（移动到… / 星标 / 保存版本…）：交给宿主打开既有对话框或调用既有能力。 */
  onMenuAction(action: "move" | "favorite" | "version", path: string, kind: "file" | "folder"): void;
  isFavorite(path: string): boolean;
}

function useThemeMode(): "light" | "dark" {
  const read = () => (document.documentElement.dataset.mode === "dark" ? "dark" : "light");
  const [mode, setMode] = useState<"light" | "dark">(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setMode(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
    return () => mo.disconnect();
  }, []);
  return mode;
}

export function useResourceTree(
  p: ResourceTreeProps,
  engine: ReturnType<typeof useEngine>,
  feedback: ReturnType<typeof useWorkbenchFeedback>,
) {
  const qc = useQueryClient();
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
  const treeChanged = useRef(false);
  useLayoutEffect(() => {
    const alive = {};
    pathLifetime.current = alive;
    return () => {
      if (pathLifetime.current === alive) pathLifetime.current = null;
    };
  }, [engine, generation]);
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
  const pathView = useRef({ visible: p.visibleFilePaths, version: prefs?.version, readFailed, showHidden });
  if (
    pathView.current.visible !== p.visibleFilePaths ||
    pathView.current.version !== prefs?.version ||
    pathView.current.readFailed !== readFailed ||
    pathView.current.showHidden !== showHidden
  ) {
    pathEpoch.current++;
    pathView.current = { visible: p.visibleFilePaths, version: prefs?.version, readFailed, showHidden };
  }
  const [managing, setManaging] = useState(false);
  const [loaded, setLoaded] = useState(() => new Map<string, ListedDirState>());
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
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
  const mode = useThemeMode();

  const hiddenRef = useRef(predicate);
  hiddenRef.current = predicate;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const readableRef = useRef(false);
  readableRef.current = !!prefs && !readFailed;
  const grants = useDiscoveredCapabilities();
  const has = (name: string) => !grants.isError && grants.data?.some((c) => c.name === name) === true;
  const relative = has("notes.hidden.get") && has("vault.list");
  const full = relative && has("vault.location");
  const copyGrants = useRef<{ relative: object | null; full: object | null }>({ relative: null, full: null });
  useLayoutEffect(() => {
    // Discovery may revoke and restore access independently of tree events.
    // A regrant authorizes new copies only. Relative paths need no local root.
    const current = copyGrants.current;
    current.relative = relative ? (current.relative ?? {}) : null;
    current.full = full ? (current.full ?? {}) : null;
  }, [relative, full]);
  const mayWrite = (name: string) =>
    readableRef.current && !location.isError && location.data?.readOnly === false && has(name);
  const writeAllowedRef = useRef(false);
  writeAllowedRef.current = mayWrite("notes.hidden.set");
  const writingRules = useRef(false);
  const showRef = useRef(showHidden);
  showRef.current = showHidden;
  const rootRef = useRef("");
  rootRef.current = location.data?.root ?? "";
  const cb = useRef(p);
  cb.current = p;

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
        isCurrent: () => owner.current === engine && generation === access.current && !suspended,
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
    [engine, generation, suspended, qc],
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
  const allowed = (entry: HostFsEntry) =>
    (showRef.current || !hiddenRef.current(entry.path, entry.kind)) &&
    (entry.kind === "dir" || !cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(entry.path));
  const hostPathActions = {
    copyFull: native != null,
    canCopyRestrictedPath: (path: string) => {
      if (!pathLifetime.current || !readableRef.current || !copyGrants.current.relative) return false;
      const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
      const entry = loadedRef.current.get(parent)?.entries.find((item) => item.path === path);
      return (
        !!entry &&
        isAgentsCopyMarker(entry) &&
        (showRef.current || !hiddenRef.current(path, entry.kind)) &&
        (entry.kind === "dir" || !cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(path))
      );
    },
    revealLabel: locale === "en" ? "Show in file manager" : "在系统文件管理器中显示",
    copy: async (paths: readonly string[], kind: "full" | "relative") => {
      const life = pathLifetime.current,
        grant = copyGrants.current[kind],
        epoch = pathEpoch.current,
        vaultId = engine.vaultId;
      const current = () =>
        !!life &&
        !!grant &&
        copyGrants.current[kind] === grant &&
        owner.current === engine &&
        generation === access.current &&
        readableRef.current &&
        pathLifetime.current === life &&
        pathEpoch.current === epoch &&
        engine.vaultId === vaultId;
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
        const life = pathLifetime.current,
          epoch = pathEpoch.current,
          vaultId = engine.vaultId;
        const current = () =>
          !!life &&
          readableRef.current &&
          pathLifetime.current === life &&
          pathEpoch.current === epoch &&
          engine.vaultId === vaultId;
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
          void hiddenQ.refetch();
        }
        return false;
      } finally {
        writingRules.current = false;
      }
    },
    [engine, generation, qc, feedback, hiddenQ],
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
      if (!pathLifetime.current || generation !== access.current || !readableRef.current) return;
      const serial = ++openSequence.current;
      if (t.kind === "folder") return cb.current.onOpenFolder(t.path);
      const parent = t.path.includes("/") ? t.path.slice(0, t.path.lastIndexOf("/")) : "";
      const listed = loadedRef.current.get(parent)?.entries.find((entry) => entry.path === t.path);
      if (!t.path.startsWith(".agents/")) return cb.current.onOpenFile(t.path, t.restricted);
      if (
        !t.restricted ||
        (listed?.agentsAccess !== "text" && listed?.agentsAccess !== "metadata") ||
        !cb.current.onOpenAgentsFile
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
            cb.current.onOpenAgentsFile?.(entry.path);
          } else feedback("当前技能文件不可用，请刷新目录。", "error");
        })
        .catch(() => {
          if (current()) feedback("当前技能文件不可用，请刷新目录。", "error");
        });
    },
    [deps, feedback, generation],
  );

  const menuItems = useCallback((path: string, kind: "file" | "folder") => {
    const isNote = kind === "file" && /\.md$/i.test(path);
    const epoch = pathEpoch.current;
    const act = (a: "move" | "favorite" | "version") => () => {
      if (pathLifetime.current && epoch === pathEpoch.current && readableRef.current)
        cb.current.onMenuAction(a, path, kind);
    };
    return [
      { id: "move", label: r.move, onSelect: act("move") },
      ...(isNote
        ? [
            {
              id: "favorite",
              label: cb.current.isFavorite(path) ? r.unfavorite : r.favorite,
              onSelect: act("favorite"),
            },
            { id: "version", label: r.saveVersion, onSelect: act("version") },
          ]
        : []),
    ];
  }, []);

  const explorer = {
    newNotePrefix,
    folderCount,
    hostPathActions,
    onOpen,
    onHide,
    menuItems,
    locale: chosenLocale,
    refreshToken: token,
    watchDirectories: deps.watchDirectories,
    mode,
  };
  return {
    generation,
    pathLifetime,
    writeAllowedRef,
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
