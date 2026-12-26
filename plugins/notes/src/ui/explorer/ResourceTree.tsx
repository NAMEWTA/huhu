import { DisplayRulePreferences, noteNamePrefix, type VaultIndexSnapshot } from "@huhu/contracts";
import { copyText, Dialog, useWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import {
  host,
  queryKey,
  useQueryClient,
  useEngine,
  useEngineEvents,
  useCapability,
  useWorkbenchTimeZone,
} from "@huhu/workbench";
import { EyeOff, Eye } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createFilesDeps,
  folderFileCounts,
  indexedFolderCounts,
  type ListedDirState,
  type HostFsEntry,
} from "./filesDeps.js";
import { compileDisplayIgnore } from "../../shared/display-ignore.js";
import {
  appendDisplayLiteral,
  displayHidden,
  displayRuleLines,
  removeDisplayLine,
  showAllDisplayEntries,
} from "./displayRules.js";
import { checkedTreePaths, isAgentsCopyMarker, treePathText } from "./tree-path-actions.js";
import { r } from "./i18n.js";
import { useKnowledgeEditorLocale } from "../useKnowledgeLocale.js";

// vendor 编辑器闭包很大：经 package exports 懒加载，notes 模块入口不静态引用（design §12）。
const OkExplorer = lazy(() => import("@huhu/editor/ok-explorer").then((m) => ({ default: m.OkExplorer })));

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

/** 文件资源管理器：OK 文件树（真实文件系统）+ Huhu 的隐藏 / 计数。隐藏只作用于这里，`@` / 双链 / 搜索 / 标签不使用它。 */
export function ResourceTree(p: ResourceTreeProps) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback();
  const qc = useQueryClient();
  const pathLifetime = useRef<object | null>(null);
  const pathEpoch = useRef(0);
  useEffect(() => {
    const alive = {};
    pathLifetime.current = alive;
    return () => {
      if (pathLifetime.current === alive) pathLifetime.current = null;
    };
  }, [engine]);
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
  const prefs = parsed?.success && matcher ? parsed.data : undefined;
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
  const [token, setToken] = useState(0);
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
  const folderCount = useMemo(() => {
    const counts = folderFileCounts(indexed, loaded, rules, p.visibleFilePaths);
    return (dir: string) => {
      const text = counts(dir);
      if (!text) return;
      const description = locale === "en" ? `${text} files including subfolders` : `${text} 个文件（含子目录）`;
      return { text, description };
    };
  }, [indexed, rules, loaded, locale, p.visibleFilePaths]);
  const mode = useThemeMode();

  const hiddenRef = useRef(predicate);
  hiddenRef.current = predicate;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const readableRef = useRef(false);
  readableRef.current = !!prefs && !readFailed;
  const writeAllowedRef = useRef(false);
  writeAllowedRef.current = readableRef.current && !location.isError && location.data?.readOnly === false;
  const writingRules = useRef(false);
  const showRef = useRef(showHidden);
  showRef.current = showHidden;
  const rootRef = useRef("");
  rootRef.current = location.data?.root ?? "";
  const cb = useRef(p);
  cb.current = p;

  // 外部 / 内部写入都会发 entity.changed / vault.dirChanged：树重新列举
  useEngineEvents((e) => {
    if (e.type === "engine.closing") {
      pathEpoch.current++;
      setLoaded(new Map());
      return;
    }
    if (
      e.type === "entity.changed" ||
      e.type === "vault.dirChanged" ||
      e.type === "vault.fileChanged" ||
      e.type === "knowledge.policyChanged" ||
      e.type === "plugin.stateChanged"
    ) {
      pathEpoch.current++;
      setLoaded(new Map());
      setToken((t) => t + 1);
    }
  });
  useEffect(() => {
    setLoaded(new Map());
    setToken((t) => t + 1);
  }, [prefs?.version, showHidden]);

  const deps = useMemo(
    () =>
      createFilesDeps({
        engine,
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
    [engine],
  );

  const native = host();
  const hostPathActions = {
    copyFull: native != null,
    canCopyRestrictedPath: (path: string) => {
      if (!pathLifetime.current || !readableRef.current) return false;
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
        epoch = pathEpoch.current,
        vaultId = engine.vaultId;
      const current = () =>
        !!life &&
        readableRef.current &&
        pathLifetime.current === life &&
        pathEpoch.current === epoch &&
        engine.vaultId === vaultId;
      const allowed = (entry: HostFsEntry) =>
        (showRef.current || !hiddenRef.current(entry.path, entry.kind)) &&
        (entry.kind === "dir" || !cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(entry.path));
      try {
        if (!paths.length || !current()) throw new Error("选区已失效。");
        let local: { root: string; platform: string } | undefined;
        if (kind === "full") {
          if (!native) throw new Error("当前宿主不能提供完整路径。");
          const [location, info, state] = await Promise.all([
            engine.call<{ root: string }>("vault.location", {}),
            native.appInfo(),
            native.vault.state(),
          ]);
          if (!state.path || !current()) throw new Error("原 Vault 已切换。");
          local = { root: location.root, platform: info.platform };
        }
        // With the native root resolved, make the authoritative selected
        // parents check the last asynchronous read before clipboard write.
        const selected = await checkedTreePaths(paths, { list: deps.list, allowed, current, allowAgentsCopy: true });
        const count = selected.length;
        const text = treePathText(selected, kind, local);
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
              ? "Paths were copied from the previous vault. Check your clipboard."
              : "原资料库路径已写入剪贴板，资料库或选区已变化，请核对。",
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
        const allowed = (entry: HostFsEntry) =>
          (showRef.current || !hiddenRef.current(entry.path, entry.kind)) &&
          (entry.kind === "dir" || !cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(entry.path));
        try {
          await checkedTreePaths([path], { list: deps.list, allowed, current });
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
        const key = queryKey(engine.vaultId, "notes.hidden.get", {});
        await qc.cancelQueries({ queryKey: key, exact: true });
        qc.setQueryData(key, result);
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return pathLifetime.current === life;
      } catch (e) {
        if (pathLifetime.current === life) {
          feedback(e instanceof Error ? e.message : String(e), "error");
          void hiddenQ.refetch();
        }
        return false;
      } finally {
        writingRules.current = false;
      }
    },
    [engine, qc, feedback, hiddenQ],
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
      const serial = ++openSequence.current;
      if (t.kind === "folder") return cb.current.onOpenFolder(t.path);
      const parent = t.path.includes("/") ? t.path.slice(0, t.path.lastIndexOf("/")) : "";
      const listed = loadedRef.current.get(parent)?.entries.find((entry) => entry.path === t.path);
      if (
        !t.restricted ||
        (listed?.agentsAccess !== "text" && listed?.agentsAccess !== "metadata") ||
        !cb.current.onOpenAgentsFile
      )
        return cb.current.onOpenFile(t.path, t.restricted);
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
        .list(parent)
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
    [deps, feedback],
  );

  // An explicit desktop-only creation in a currently listed protected-tree
  // directory. Arbitrary existing files never gain an editing entitlement.
  const [newSkill, setNewSkill] = useState<{
    kind: "text" | "skill";
    folder: string;
    name: string;
    engine: typeof engine;
  } | null>(null);
  const [newSkillError, setNewSkillError] = useState<string | null>(null);
  const [creatingSkill, setCreatingSkill] = useState(false);
  const creationBusy = useRef(false);
  useEffect(() => {
    setNewSkill(null);
    setCreatingSkill(false);
    setNewSkillError(null);
  }, [engine]);
  const folder = p.selectedFolder?.replace(/\/+$/, "");
  const folderParent = folder?.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
  const knownFolder =
    folder &&
    loaded.get(folderParent)?.entries.some((entry) => entry.path === folder && entry.agentsAccess === "directory");
  const personalFolder =
    folder &&
    (folder === ".agents" ||
      (folder.startsWith(".agents/") && folder.split("/")[1]?.normalize("NFKC").toLowerCase() !== "skills"));
  const offerCreate =
    !!knownFolder &&
    !!personalFolder &&
    engine.endpoint.host.kind === "desktop" &&
    writeAllowedRef.current &&
    !!p.onOpenAgentsFile;
  const offerCreateSkill =
    !!knownFolder &&
    folder === ".agents/skills" &&
    engine.endpoint.host.kind === "desktop" &&
    writeAllowedRef.current &&
    !!p.onOpenAgentsFile;
  const submitSkill = async () => {
    const draft = newSkill;
    const life = pathLifetime.current;
    if (
      !draft ||
      draft.engine !== engine ||
      !life ||
      creationBusy.current ||
      !(draft.kind === "skill" ? offerCreateSkill : offerCreate) ||
      folder !== draft.folder
    )
      return;
    const name = draft.name.trim();
    if (!name || /[\\/]/.test(name)) {
      setNewSkillError(
        draft.kind === "skill" ? "请输入一个全新的个人技能目录名，例如 自建" : "请输入一个文件名，例如 SKILL.md",
      );
      return;
    }
    const parent = draft.kind === "skill" ? `${draft.folder}/${name}` : draft.folder;
    const path = draft.kind === "skill" ? `${parent}/SKILL.md` : `${parent}/${name}`;
    creationBusy.current = true;
    setCreatingSkill(true);
    setNewSkillError(null);
    let committed = false;
    try {
      const created = await engine.call<{ path: string; version: string }>(
        draft.kind === "skill" ? "vault.agents.createSkill" : "vault.agents.createText",
        { path },
        { write: true },
      );
      if (pathLifetime.current !== life) return;
      committed = created.path === path;
      if (!committed) throw new Error("创建回执与请求不匹配");
      setNewSkill(null);
      setToken((token) => token + 1);
      let listed = await deps.list(draft.folder);
      if (draft.kind === "skill") {
        if (pathLifetime.current !== life || cb.current.selectedFolder?.replace(/\/+$/, "") !== draft.folder) return;
        const newFolder = listed.entries.find((entry) => entry.path === parent);
        if (
          newFolder?.protected !== "agents" ||
          newFolder.kind !== "dir" ||
          newFolder.agentsAccess !== "directory" ||
          newFolder.linkOutside ||
          newFolder.linkCycle ||
          (!showRef.current && hiddenRef.current(parent, "dir"))
        ) {
          feedback("技能已创建；暂不能自动打开，请刷新该目录。", "error");
          return;
        }
        listed = await deps.list(parent);
      }
      if (pathLifetime.current !== life || created.path !== path) return;
      const entry = listed.entries.find((entry) => entry.path === path);
      if (
        entry?.protected === "agents" &&
        entry.kind === "file" &&
        entry.agentsAccess === "text" &&
        !entry.linkOutside &&
        !entry.linkCycle &&
        cb.current.selectedFolder?.replace(/\/+$/, "") === draft.folder &&
        (showRef.current || !hiddenRef.current(path, "file")) &&
        (!cb.current.visibleFilePaths || cb.current.visibleFilePaths.has(path))
      ) {
        cb.current.onOpenAgentsFile?.(path);
        feedback(draft.kind === "skill" ? "本机个人技能已创建。" : "本机个人技能文本已创建。", "success");
      } else {
        feedback("文件已创建；暂不能自动打开，请刷新该目录。", "error");
      }
    } catch (error) {
      if (pathLifetime.current === life) {
        if (committed) feedback("文件已创建；暂不能自动打开，请刷新该目录。", "error");
        else setNewSkillError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      creationBusy.current = false;
      if (pathLifetime.current === life) setCreatingSkill(false);
    }
  };

  const menuItems = useCallback((path: string, kind: "file" | "folder") => {
    const isNote = kind === "file" && /\.md$/i.test(path);
    const act = (a: "move" | "favorite" | "version") => () => cb.current.onMenuAction(a, path, kind);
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

  return (
    <div className="notes-resource-tree" data-testid="notes-resource-tree">
      {readFailed ? (
        <div className="hu-callout" role="alert">
          无法读取显示规则。<Button onClick={() => void hiddenQ.refetch()}>重试</Button>
        </div>
      ) : null}
      {loaded.get("")?.entries.some((entry) => entry.path === ".agents" && entry.agentsAccess === "directory") && (
        <div className="notes-resource-actions">
          <Button variant="ghost" controlSize="micro" onClick={() => setToken((value) => value + 1)}>
            {locale === "en" ? "Refresh files" : "刷新文件目录"}
          </Button>
        </div>
      )}
      {offerCreate && folder && (
        <div className="notes-resource-actions">
          <Button
            variant="ghost"
            controlSize="micro"
            data-testid="agents-create-text"
            onClick={() => {
              setNewSkillError(null);
              setNewSkill({ kind: "text", folder, name: "SKILL.md", engine });
            }}
          >
            新建个人技能文本
          </Button>
        </div>
      )}
      {offerCreateSkill && folder && (
        <div className="notes-resource-actions">
          <Button
            variant="ghost"
            controlSize="micro"
            data-testid="agents-create-skill"
            onClick={() => {
              setNewSkillError(null);
              setNewSkill({ kind: "skill", folder, name: "自建", engine });
            }}
          >
            新建个人技能
          </Button>
        </div>
      )}
      <Dialog
        open={!!newSkill && newSkill.engine === engine}
        title={newSkill?.kind === "skill" ? "新建个人技能" : "新建个人技能文本"}
        onClose={() => {
          if (!creatingSkill) setNewSkill(null);
        }}
        actions={
          <>
            <Button disabled={creatingSkill} onClick={() => setNewSkill(null)}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={
                creatingSkill ||
                !(newSkill?.kind === "skill" ? offerCreateSkill : offerCreate) ||
                newSkill?.folder !== folder
              }
              onClick={() => void submitSkill()}
            >
              创建
            </Button>
          </>
        }
      >
        {newSkill && (
          <>
            <p>
              {newSkill.kind === "skill"
                ? "创建全新目录和空白 SKILL.md。仅新建正文拥有本机编辑来源，已有目录和随包技能不会被覆盖。"
                : "仅在当前目录新建；已有文件和随包技能不会被覆盖。"}
            </p>
            <p>{newSkill.folder}</p>
            <label>
              {newSkill.kind === "skill" ? "目录名" : "文件名"}
              <input
                aria-label={newSkill.kind === "skill" ? "目录名" : "文件名"}
                value={newSkill.name}
                disabled={creatingSkill}
                onChange={(event) => setNewSkill({ ...newSkill, name: event.target.value })}
              />
            </label>
            {newSkillError && <p role="alert">{newSkillError}</p>}
          </>
        )}
      </Dialog>
      {ruleLines.length > 0 && (
        <div className="notes-resource-actions">
          <Button
            variant="ghost"
            controlSize="micro"
            data-testid="notes-hidden-manage"
            aria-expanded={managing}
            onClick={() => setManaging((v) => !v)}
          >
            {r.manageDisplayRules(ruleLines.length)}
          </Button>
          <Button
            variant="ghost"
            controlSize="micro"
            data-testid="notes-hidden-toggle"
            aria-pressed={showHidden}
            aria-label={showHidden ? r.hideAgain : r.showHidden}
            title={showHidden ? r.hideAgain : r.showHidden}
            onClick={() => setShowHidden((v) => !v)}
          >
            {showHidden ? <Eye size={13} aria-hidden /> : <EyeOff size={13} aria-hidden />}
          </Button>
        </div>
      )}
      {managing && ruleLines.length > 0 && prefs ? (
        <ul className="notes-hidden-list" data-testid="notes-hidden-list" aria-label={r.displayRulesTitle}>
          {ruleLines.map(({ raw, line }) => (
            <li key={line}>
              <span title={raw}>
                {line}. {raw}
              </span>
              <Button
                variant="ghost"
                controlSize="compact"
                data-testid="notes-hidden-restore"
                disabled={!writeAllowedRef.current}
                onClick={async () => {
                  if (await writeHidden(removeDisplayLine(prefs.displayIgnore, line), prefs.version))
                    feedback("已移除该行；仍受其他规则匹配的项目继续隐藏。", "success");
                }}
              >
                {r.removeRule}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="notes-resource-body" data-testid="notes-resource-body">
        {!prefs ? (
          <div className="notes-resource-loading" role="status">
            {readFailed ? "显示规则暂不可用" : "读取显示规则…"}
          </div>
        ) : (
          <Suspense fallback={<div className="notes-resource-loading">{r.loading}</div>}>
            <OkExplorer
              newNotePrefix={newNotePrefix}
              treeCommand={p.treeCommand}
              visibleFilePaths={p.visibleFilePaths}
              folderCount={folderCount}
              onDelete={p.onDelete}
              deps={deps}
              hostPathActions={hostPathActions}
              onOpen={onOpen}
              onHide={onHide}
              menuItems={menuItems}
              locale={chosenLocale}
              refreshToken={token}
              mode={mode}
              activePath={p.selected}
              activeFolderPath={p.selectedFolder}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
