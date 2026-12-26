import {
  AnchoredPopover,
  Badge,
  Button,
  CompactTabs,
  EmptyState,
  IconButton,
  SearchBox,
  VirtualRowGroups,
  useStableRowGroups,
} from "@huhu/ui";
import { deferredUi } from "@huhu/ui/deferred";
import { ContentButton } from "@huhu/ui/controls";
import {
  FoldVertical,
  UnfoldVertical,
  LocateFixed,
  FilePlus2,
  FileText,
  FolderPlus,
  Hash,
  ListFilter,
  MoreHorizontal,
  Search,
  Star,
  Upload,
  X,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ResourceTree, type ResourceTreeProps } from "./explorer/ResourceTree.js";
import { n } from "./i18n.js";

const { component: MonthCalendar } = deferredUi("日记日历", () =>
  import("@huhu/ui/month-calendar").then(({ MonthCalendar }) => MonthCalendar),
);

export interface NoteRef {
  path: string;
  id: string | null;
  title: string;
  favorite?: boolean;
  tags?: string[];
  /** 文件夹（只在文件资源管理器的菜单里用，path 是文件夹路径）。 */
  folder?: boolean;
  /** 非 Markdown 文件（图片、日志……）：只显示元信息，不当作文本加载。 */
  file?: { size: number; mtimeMs: number };
}
export type Section = "all" | "favorites" | "daily" | "tags";
const SECTIONS: Section[] = ["all", "favorites", "daily"];

export type FileTreeCommand = { kind: "collapse" } | { kind: "locate"; path: string };
type ArchiveTreeCommand = { kind: "collapse" | "expand" | "locate" };

export interface ExplorerProps {
  section: Section;
  onSection(s: Section): void;
  notes: NoteRef[];
  indexEntries: ResourceTreeProps["indexEntries"];
  allCount: number;
  tags: { tag: string; count: number }[];
  tag: string | null;
  onTag(t: string | null): void;
  query: string;
  onQuery(q: string): void;
  onFullText?(): void;
  searchStatus?: string | undefined;
  searchError?: string | undefined;
  /** 当前文档与临时显示的文件可以不同，定位按钮始终使用当前文档。 */
  selected: string | null;
  /** Explicit folder cursor is separate from the open document used by Locate. */
  selectedFolder?: string | null | undefined;
  fileCommand: FileTreeCommand | undefined;
  onFileCommand(command: FileTreeCommand): void;
  onOpen(path: string, restricted?: boolean): void;
  onOpenAgentsFile?(path: string): void;
  /** 点击文件夹名称（没有 index.md 的文件夹）：宿主可据此打开文件夹视图（例如档案首页）。 */
  onFolderClick?(path: string): void;
  /** 点击顶部“档案”分区：打开 / 聚焦档案首页标签（S6）。 */
  onOpenArchives?(): void;
  /** 活动标签属于档案时侧栏切到档案上下文（S6，E02）：分区条高亮“档案”，树区域换成 `archivesPanel`。 */
  archivesActive?: boolean;
  archivesPanel?: (command: ArchiveTreeCommand | undefined) => React.ReactNode;
  archiveSelected?: boolean;
  canCreate: boolean;
  onNewFromTemplate(): void;
  onNewNote(folder?: string): void;
  /** A08：树里的移动 / 重命名 / 复制 / 删除之前，先落盘打开着的相关文档；false = 取消。 */
  beforeMutate(paths: string[]): Promise<boolean>;
  holdOpenPaths<T>(from: string, move: () => Promise<T>): Promise<T>;
  /** 树里的内部改名 / 移动完成：标签、选中项重定位。 */
  onMoved(moved: Record<string, string>): void;
  onDelete(paths: string[]): void;
  onMenuAction(action: "move" | "favorite" | "version", path: string, kind: "file" | "folder"): void;
  isFavorite(path: string): boolean;
  onNewFolder(parent?: string): void;
  onMenu(note: NoteRef, anchor: HTMLElement, point?: { x: number; y: number }): void;
  menuAnchor?: HTMLElement | null | undefined;
  onOpenDaily(date: string): void;
  onImport(files: FileList): void;
  calendarDate: string;
  calendarToday: string;
  calendarLanguage: string;
  calendarWeekStart: 0 | 1;
  calendarAvailableDates: ReadonlySet<string>;
}

function FlatResults({
  notes,
  selected,
  renderRow,
}: {
  notes: ExplorerProps["notes"];
  selected: ExplorerProps["selected"];
  renderRow(note: NoteRef): React.ReactNode;
}) {
  // A note ID can be absent for files. The explorer and its selection are keyed by path.
  const keys = useMemo(() => notes.map(({ path }) => ({ id: path })), [notes]);
  const batches = useStableRowGroups(keys, 12, 18);
  if (notes.length <= 80) return notes.map(renderRow);
  return (
    <VirtualRowGroups
      batches={batches}
      windowed
      containerRole="presentation"
      groupClassName=""
      selectedIndex={notes.findIndex((note) => note.path === selected)}
      estimatedRowHeight={44}
      scrollSelector=".notes-explorer-tree"
      rowSelector=".notes-search-tree-line"
      renderBatch={({ start, end }) => notes.slice(start, end).map(renderRow)}
    />
  );
}

/** 左侧资源栏（原型 knowledge-note-list）：文件资源管理器（树操作 / 搜索 / 分类）→ 文件树 / 日记选择 → 底部标签筛选和导入。 */
export function NoteExplorer(p: ExplorerProps) {
  const sections: (Section | "archives")[] = p.onOpenArchives ? [...SECTIONS, "archives"] : SECTIONS;
  const fileInput = useRef<HTMLInputElement>(null);
  const [archiveCommand, setArchiveCommand] = useState<ArchiveTreeCommand>();
  const command = p.archivesActive ? setArchiveCommand : p.onFileCommand;
  const inTree = !p.archivesActive && p.section === "all" && !p.query.trim();
  useEffect(() => {
    if (!p.archivesActive) setArchiveCommand(undefined);
  }, [p.archivesActive]);
  const locate = () => {
    if (p.archivesActive) {
      p.onQuery("");
      setArchiveCommand({ kind: "locate" });
      return;
    }
    if (p.selected) p.onFileCommand({ kind: "locate", path: p.selected });
  };
  const caption = p.query ? n.caption.search(p.notes.length) : n.caption[p.section];

  const visibleFilePaths = useMemo(
    () => (p.section === "all" && p.tag ? new Set(p.notes.map((note) => note.path)) : null),
    [p.notes, p.section, p.tag],
  );
  const tagList = p.section === "tags";
  const fileRow = (note: NoteRef) => (
    <div key={note.path} className="hu-knowledge-tree-line notes-search-tree-line" data-row-actions="">
      <Button
        variant="ghost"
        layout="item"
        controlSize="compact"
        icon={FileText}
        title={note.path}
        aria-current={note.path === p.selected ? "true" : undefined}
        data-testid={note.file ? "file-item" : "note-item"}
        onClick={() => p.onOpen(note.path)}
        onContextMenu={(event) => {
          event.preventDefault();
          p.onMenu(
            note,
            event.currentTarget,
            event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined,
          );
        }}
      >
        <span className="hu-flex-fill notes-result-name">
          <span>{note.title}</span>
          <small>{note.path}</small>
        </span>
        {note.favorite ? <Star size={11} aria-label="已星标" /> : null}
      </Button>
      {p.section === "tags" && note.tags?.length ? (
        <span className="notes-row-tags">
          {note.tags.map((tag) => (
            <Badge key={tag}>{tag}</Badge>
          ))}
        </span>
      ) : null}
      <IconButton
        icon={MoreHorizontal}
        controlSize="compact"
        rowAction="on-interaction"
        label={`文件操作 ${note.title}`}
        aria-haspopup="menu"
        aria-expanded={p.menuAnchor?.dataset["notePath"] === note.path}
        data-note-path={note.path}
        onClick={(e) => p.onMenu(note, e.currentTarget)}
      />
    </div>
  );
  return (
    <aside className="hu-resource-pane notes-note-list" aria-label="知识库">
      <div className="notes-explorer-head">
        <div className="row">
          <strong className="hu-flex-fill">{n.explorer}</strong>
          <IconButton
            icon={FoldVertical}
            label="全部收起"
            disabled={!inTree && !p.archivesActive}
            onClick={() => command({ kind: "collapse" })}
          />
          {p.archivesActive && (
            <IconButton icon={UnfoldVertical} label="全部展开" onClick={() => setArchiveCommand({ kind: "expand" })} />
          )}
          <IconButton
            icon={LocateFixed}
            label={p.archivesActive ? "定位当前档案" : "定位当前文件"}
            disabled={p.archivesActive ? !p.archiveSelected : !p.selected}
            onClick={locate}
          />
        </div>
        <search className="notes-path-filter" aria-label="资料筛选">
          <SearchBox
            label={p.archivesActive ? "搜索档案类型" : "筛选资料"}
            value={p.query}
            onChange={p.onQuery}
            placeholder={p.archivesActive ? "搜索档案类型" : n.searchPlaceholder}
          />
          {p.onFullText && !p.archivesActive && p.query.trim() && (
            <IconButton icon={Search} label="在当前分类中查找全文" controlSize="compact" onClick={p.onFullText} />
          )}
        </search>
        <CompactTabs
          label="文件分类"
          value={p.archivesActive ? "archives" : tagList ? "all" : p.section}
          items={sections.map((id) => ({
            id,
            label: n.sections[id],
            testId: id === "archives" ? "notes-open-archives" : `notes-section-${id}`,
          }))}
          onChange={(id) => (id === "archives" ? p.onOpenArchives?.() : p.onSection(id))}
        />
      </div>
      {p.archivesActive ? (
        <div className="hu-resource-list notes-explorer-tree" data-testid="notes-archives-tree">
          {p.archivesPanel?.(archiveCommand)}
        </div>
      ) : null}
      {!p.archivesActive && p.section === "daily" ? (
        <MonthCalendar
          value={p.calendarDate}
          today={p.calendarToday}
          language={p.calendarLanguage}
          weekStartsOn={p.calendarWeekStart}
          availableDates={p.calendarAvailableDates}
          onChange={p.onOpenDaily}
        />
      ) : null}

      {p.archivesActive ? null : (
        <div
          className="hu-resource-list notes-explorer-tree"
          data-testid="notes-explorer-tree"
          role={p.notes.length > 0 ? "group" : undefined}
          aria-label={p.notes.length > 0 ? caption : undefined}
        >
          {p.searchError && (
            <p role="alert" className="hu-field-error">
              {p.searchError}
            </p>
          )}
          {p.searchStatus && (
            <p className="notes-list-caption" role="status">
              {p.searchStatus}
            </p>
          )}
          {p.section === "all" && !p.query.trim() ? (
            <ResourceTree
              treeCommand={p.fileCommand}
              indexEntries={p.indexEntries}
              visibleFilePaths={visibleFilePaths}
              selected={p.fileCommand?.kind === "locate" ? p.fileCommand.path : p.selected}
              selectedFolder={p.fileCommand?.kind === "locate" ? null : p.selectedFolder}
              onOpenFile={p.onOpen}
              {...(p.onOpenAgentsFile && { onOpenAgentsFile: p.onOpenAgentsFile })}
              onOpenFolder={(path) => p.onFolderClick?.(path)}
              beforeMutate={p.beforeMutate}
              holdOpenPaths={p.holdOpenPaths}
              onMoved={p.onMoved}
              onDelete={p.onDelete}
              onMenuAction={p.onMenuAction}
              isFavorite={p.isFavorite}
            />
          ) : (
            <FlatResults notes={p.notes} selected={p.selected} renderRow={fileRow} />
          )}
          {!p.searchStatus && !p.searchError && p.notes.length === 0 && (p.query.trim() || p.section !== "all") ? (
            p.section === "tags" && !p.tags.length ? (
              <EmptyState icon={Hash} title="还没有带标签的笔记" hint="在笔记属性里添加 tags。" />
            ) : (
              <EmptyState icon={FileText} title={n.noMatch} />
            )
          ) : null}
        </div>
      )}
      {!p.archivesActive && tagList ? <TagFilter tags={p.tags} tag={p.tag} onTag={p.onTag} /> : null}
      <div className="notes-explorer-footer">
        {!p.archivesActive && (
          <TagPicker tags={p.tags} tag={p.tag} onTag={p.onTag} section={p.section} onSection={p.onSection} />
        )}
        <input
          ref={fileInput}
          type="file"
          hidden
          accept=".md,.markdown,.txt"
          multiple
          disabled={!p.canCreate}
          onChange={(e) => {
            if (e.target.files) p.onImport(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="notes-create-actions" role="group" aria-label="新建与导入">
          <IconButton
            icon={FilePlus2}
            controlSize="compact"
            label={n.newNote}
            disabled={!p.canCreate}
            onClick={() => p.onNewNote()}
          />
          <IconButton
            icon={FileText}
            controlSize="compact"
            label="从模板新建"
            disabled={!p.canCreate}
            onClick={p.onNewFromTemplate}
          />
          <IconButton
            icon={FolderPlus}
            controlSize="compact"
            label={n.newFolder}
            disabled={!p.canCreate}
            onClick={() => p.onNewFolder()}
          />
          <IconButton
            icon={Upload}
            controlSize="compact"
            label={n.import}
            disabled={!p.canCreate}
            onClick={() => fileInput.current?.click()}
          />
        </div>
        <span>{n.fileCount(p.allCount)}</span>
      </div>
    </aside>
  );
}

// The full tag view remains explicit. In the file view the same exact tag
// controls are mounted only while the anchored panel is open.
const TagFilter = memo(function TagFilter(
  p: Pick<ExplorerProps, "tags" | "tag" | "onTag"> & { focusCurrent?: boolean },
) {
  return (
    <div className="notes-tag-cloud" role="group" aria-label="按标签筛选文件">
      <ContentButton
        variant="chip"
        tone={p.tag === null ? "accent" : undefined}
        aria-pressed={p.tag === null}
        data-popover-focus={p.focusCurrent && p.tag === null ? "" : undefined}
        onClick={() => p.onTag(null)}
      >
        {n.allTags}
      </ContentButton>
      {p.tags.map(({ tag, count }) => (
        <ContentButton
          key={tag}
          variant="chip"
          tone={p.tag === tag ? "accent" : undefined}
          aria-pressed={p.tag === tag}
          data-popover-focus={p.focusCurrent && p.tag === tag ? "" : undefined}
          onClick={() => p.onTag(tag)}
          title={`${tag} · ${count} 篇`}
        >
          <Hash size={12} aria-hidden />
          <span>{tag}</span>
        </ContentButton>
      ))}
    </div>
  );
});

function TagPicker(p: Pick<ExplorerProps, "tags" | "tag" | "onTag" | "section" | "onSection">) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const label = p.tag ? `标签列表 · ${p.tag}` : "标签列表";
  useEffect(() => setOpen(false), [p.section]);
  const select = (tag: string | null) => {
    // Preserve the ordinary file tree (including its expanded branches) when
    // changing only its exact tag. Other views enter files explicitly.
    if (p.section !== "all" && p.section !== "tags") p.onSection("all");
    p.onTag(tag);
    setOpen(false);
  };
  return (
    <div className="notes-tag-picker">
      <Button
        ref={trigger}
        variant="ghost"
        controlSize="compact"
        icon={ListFilter}
        data-testid="notes-section-tags"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        <span className="notes-tag-trigger-text">{label}</span>
      </Button>
      {p.tag !== null && (
        <IconButton
          icon={X}
          label="清除标签"
          controlSize="compact"
          onClick={() => {
            trigger.current?.focus({ preventScroll: true });
            p.onTag(null);
            setOpen(false);
          }}
        />
      )}
      <AnchoredPopover
        variant="list"
        role="dialog"
        aria-label="标签筛选"
        data-notes-tag-picker=""
        anchor={trigger.current}
        open={open}
        onOpenChange={setOpen}
        returnFocus={trigger.current}
      >
        <TagFilter tags={p.tags} tag={p.tag} onTag={select} focusCurrent />
        {p.tags.length === 0 && <p className="notes-tag-empty">还没有带标签的笔记</p>}
        <Button
          variant="ghost"
          data-testid="notes-tags-full-view"
          onClick={() => {
            p.onSection(p.section === "tags" ? "all" : "tags");
            setOpen(false);
          }}
        >
          {p.section === "tags" ? "返回文件树" : "完整标签视图"}
        </Button>
      </AnchoredPopover>
    </div>
  );
}
