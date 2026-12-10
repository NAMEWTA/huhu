import { Badge, Button, controlMotion, EmptyState, IconButton, MonthCalendar, SearchBox } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { Archive, CalendarDays, FilePlus2, FileText, Folder, FolderPlus, Hash, MoreHorizontal, Star, Upload } from "lucide-react";
import { useRef } from "react";
import { ResourceTree } from "./explorer/ResourceTree.js";
import { n } from "./i18n.js";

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
const SECTIONS: Section[] = ["all", "favorites", "daily", "tags"];
const SECTION_ICON = { all: Folder, favorites: Star, daily: CalendarDays, tags: Hash } as const;

export interface ExplorerProps {
  section: Section;
  onSection(s: Section): void;
  notes: NoteRef[];
  allCount: number;
  tags: { tag: string; count: number }[];
  tag: string | null;
  onTag(t: string | null): void;
  query: string;
  onQuery(q: string): void;
  selected: string | null;
  onOpen(path: string, restricted?: boolean): void;
  /** 点击文件夹名称（没有 index.md 的文件夹）：宿主可据此打开文件夹视图（例如档案首页）。 */
  onFolderClick?(path: string): void;
  /** 点击顶部“档案”分区：打开 / 聚焦档案首页标签（S6）。 */
  onOpenArchives?(): void;
  /** 活动标签属于档案时侧栏切到档案上下文（S6，E02）：分区条高亮“档案”，树区域换成 `archivesPanel`。 */
  archivesActive?: boolean;
  archivesPanel?: React.ReactNode;
  visible: boolean;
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

function SectionIcon({ section }: { section: Section }) {
  const Icon = SECTION_ICON[section];
  return <Icon size={13} aria-hidden />;
}

/** 左侧资源栏（原型 knowledge-note-list）：文件资源管理器（新建 / 搜索 / 分类）→ 文件树 / 标签云 / 日记选择 → 底部导入。 */
export function NoteExplorer(p: ExplorerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const caption = p.query ? n.caption.search(p.notes.length) : n.caption[p.section];

  const fileRow = (note: NoteRef, depth: number) => (
    <div
      key={note.path}
      className={`hu-knowledge-tree-line notes-search-tree-line${note.path === p.selected ? " is-selected" : ""}`}
      data-control-toolbar=""
      style={{ ["--tree-depth" as string]: depth }}
      onContextMenu={(event) => {
        const anchor = event.target instanceof Element ? event.target.closest<HTMLElement>('button[data-testid="note-item"]') : null;
        if (note.file || !anchor) return;
        event.preventDefault();
        p.onMenu(note, anchor, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined);
      }}
    >
      <ContentButton variant="row" aria-current={note.path === p.selected ? "true" : undefined} data-testid={note.file ? "file-item" : "note-item"} onClick={() => p.onOpen(note.path)}>
        <span className="notes-tree-item">
          <span className="notes-tree-spacer" />
          <FileText size={15} aria-hidden />
          <span className="notes-tree-label">{note.title}</span>
          {note.favorite ? <Star size={11} className="notes-star" aria-label="已星标" /> : null}
        </span>
      </ContentButton>
      {p.section === "tags" && note.tags?.length ? (
        <span className="notes-row-tags">
          {note.tags.map((tag) => (
            <Badge key={tag}>{tag}</Badge>
          ))}
        </span>
      ) : null}
      {note.file ? null : (
        <span className={`notes-tree-actions ${controlMotion.opacity}`} data-open={p.menuAnchor?.dataset["notePath"] === note.path || undefined}>
          <IconButton
            icon={MoreHorizontal}
            controlSize="compact"
            label={`文件操作 ${note.title}`}
            aria-haspopup="menu"
            aria-expanded={p.menuAnchor?.dataset["notePath"] === note.path}
            data-note-path={note.path}
            onClick={(e) => p.onMenu(note, e.currentTarget)}
          />
        </span>
      )}
    </div>
  );
  return (
    <aside className="hu-resource-pane notes-note-list" aria-label="知识库" aria-hidden={!p.visible || undefined} inert={!p.visible}>
      <div className="hu-resource-head hu-knowledge-explorer-head">
        <div className="row">
          <strong className="hu-flex-fill">{n.explorer}</strong>
          <IconButton icon={FilePlus2} label={n.newNote} disabled={!p.canCreate} onClick={() => p.onNewNote()} />
          <IconButton icon={FileText} label="从模板新建" disabled={!p.canCreate} onClick={p.onNewFromTemplate} />
          <IconButton icon={FolderPlus} label={n.newFolder} onClick={() => p.onNewFolder()} />
        </div>
        <SearchBox value={p.query} onChange={p.onQuery} placeholder={n.searchPlaceholder} />
        <div className="notes-explorer-filters" role="tablist" aria-label="文件分类">
          {SECTIONS.map((s) => {
            const on = !p.archivesActive && p.section === s;
            return (
              <Button key={s} variant={on ? "secondary" : "ghost"} controlSize="micro" role="tab" aria-selected={on} data-testid={`notes-section-${s}`} onClick={() => p.onSection(s)}>
                <SectionIcon section={s} />
                <span>{n.sections[s]}</span>
              </Button>
            );
          })}
          {p.onOpenArchives ? (
            <Button variant={p.archivesActive ? "secondary" : "ghost"} controlSize="micro" role="tab" aria-selected={p.archivesActive === true} data-testid="notes-open-archives" onClick={p.onOpenArchives}>
              <Archive size={13} aria-hidden />
              <span>{n.sections.archives}</span>
            </Button>
          ) : null}
        </div>
      </div>
      {p.archivesActive ? (
        <div className="hu-resource-list notes-explorer-tree" data-testid="notes-archives-tree">
          {p.archivesPanel}
        </div>
      ) : null}
      {!p.archivesActive && p.section === "daily" ? (
        <MonthCalendar value={p.calendarDate} today={p.calendarToday} language={p.calendarLanguage} weekStartsOn={p.calendarWeekStart} availableDates={p.calendarAvailableDates} onChange={p.onOpenDaily} />
      ) : null}
      {!p.archivesActive && p.section === "tags" ? (
        <div className="notes-tag-cloud">
          <ContentButton variant="chip" tone={p.tag === null ? "accent" : undefined} aria-pressed={p.tag === null} onClick={() => p.onTag(null)}>
            {n.allTags}
          </ContentButton>
          {p.tags.map((t) => (
            <ContentButton key={t.tag} variant="chip" tone={p.tag === t.tag ? "accent" : undefined} aria-pressed={p.tag === t.tag} onClick={() => p.onTag(t.tag)}>
              <Hash size={11} aria-hidden /> {t.tag}
            </ContentButton>
          ))}
        </div>
      ) : null}
      {p.archivesActive ? null : (
        <div className="hu-resource-list notes-explorer-tree" data-testid="notes-explorer-tree" role={p.notes.length > 0 ? "group" : undefined} aria-label={p.notes.length > 0 ? caption : undefined}>
          {p.section === "all" && !p.query ? (
            <ResourceTree
              selected={p.selected}
              onOpenFile={p.onOpen}
              onOpenFolder={(path) => p.onFolderClick?.(path)}
              beforeMutate={p.beforeMutate}
              holdOpenPaths={p.holdOpenPaths}
              onMoved={p.onMoved}
              onDelete={p.onDelete}
              onMenuAction={p.onMenuAction}
              isFavorite={p.isFavorite}
            />
          ) : (
            p.notes.map((note) => fileRow(note, 0))
          )}
          {p.notes.length === 0 && (p.query || p.section !== "all") ? (
            p.section === "tags" && !p.tags.length ? (
              <EmptyState icon={Hash} title="还没有带标签的笔记" hint="在笔记属性里添加 tags。" />
            ) : (
              <EmptyState icon={FileText} title={n.noMatch} />
            )
          ) : null}
        </div>
      )}
      <div className="hu-knowledge-resource-footer">
        <input ref={fileInput} type="file" hidden accept=".md,.markdown,.txt" multiple onChange={(e) => e.target.files && p.onImport(e.target.files)} />
        <Button variant="ghost" icon={Upload} onClick={() => fileInput.current?.click()}>
          {n.import}
        </Button>
        <span>{n.fileCount(p.allCount)}</span>
      </div>
    </aside>
  );
}
