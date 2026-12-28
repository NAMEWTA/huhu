import type { VaultIndexSnapshot } from "@huhu/contracts";
import { Dialog, useWorkbenchFeedback } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { Button } from "@huhu/ui/controls";
import { EyeOff, Eye } from "lucide-react";
import { lazy, memo, Suspense, useEffect, useRef, useState } from "react";
import { removeDisplayLine } from "./displayRules.js";
import { r } from "./i18n.js";
import { useResourceTree } from "./useResourceTree.js";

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

// vendor 编辑器闭包很大：经 package exports 懒加载，notes 模块入口不静态引用（design §12）。
const OkExplorer = memo(lazy(() => import("@huhu/editor/ok-explorer").then((m) => ({ default: m.OkExplorer }))));

/** 文件资源管理器：OK 文件树（真实文件系统）+ Huhu 的隐藏 / 计数。隐藏只作用于这里，`@` / 双链 / 搜索 / 标签不使用它。 */
export function ResourceTree(p: ResourceTreeProps) {
  const engine = useEngine();
  const mode = useThemeMode();
  const feedback = useWorkbenchFeedback();
  const {
    generation,
    pathLifetime,
    writeAllowed,
    mayWrite,
    loaded,
    cb,
    deps,
    hiddenRef,
    showRef,
    setToken,
    mountExplorer,
    locale,
    showHidden,
    setShowHidden,
    hiddenQ,
    readFailed,
    prefs,
    ruleLines,
    managing,
    setManaging,
    writeHidden,
    explorer,
  } = useResourceTree(p, engine, feedback);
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
  }, [engine, generation]);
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
    mayWrite("vault.agents.createText") &&
    !!p.onOpenAgentsFile;
  const offerCreateSkill =
    !!knownFolder &&
    folder === ".agents/skills" &&
    engine.endpoint.host.kind === "desktop" &&
    mayWrite("vault.agents.createSkill") &&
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
                disabled={!writeAllowed}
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
        ) : mountExplorer ? (
          <Suspense fallback={<div className="notes-resource-loading">{r.loading}</div>}>
            <OkExplorer
              key={JSON.stringify([engine.vaultId, engine.connectionGeneration, generation])}
              {...explorer}
              mode={mode}
              treeCommand={p.treeCommand}
              visibleFilePaths={p.visibleFilePaths}
              deps={deps}
              activePath={p.selected}
              activeFolderPath={p.selectedFolder}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
