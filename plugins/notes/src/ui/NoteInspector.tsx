import type { OutlineHeading } from "@huhu/editor/rich";
import {
  Button,
  ChoiceSegmented,
  controlMotion,
  CrossfadeSwitch,
  useCrossfadePaneActive,
  EmptyState,
  FileIcon,
  IconButton,
} from "@huhu/ui";
import { requestOpenTask, useCapability } from "@huhu/workbench";
import { ArrowUpRight, FileText, ListChecks, X } from "lucide-react";
import { CommentsHost } from "./comments/CommentsHost.js";
import { KnowledgeSources } from "./KnowledgeSources.js";
import type { DocumentSession } from "./documents/DocumentSession.js";
import { ComparisonFocus } from "./documents/comparison-focus.js";
import { NoteSavedTimeline } from "./NoteSavedTimeline.js";
import { n } from "./i18n.js";

export type InspectorTab = "outline" | "links" | "comments" | "sources" | "history";

/** 文档详情抽屉（原型 knowledge-inspector）：大纲 / 关联（反向链接）/ 历史（由版本历史模块提供）。 */
export function NoteInspector({
  id,
  path,
  open,
  active = true,
  headings,
  tab,
  onTab,
  notePaths,
  flush,
  readOnly,
  onClose,
  onOpen,
  onJump,
  onOpenHistory,
  getHistoryBuffer,
  getHistoryFocus,
  historyGeneration = 0,
  onNavigate,
}: {
  id: string;
  path: string;
  open: boolean;
  /** The drawer can remain mounted in a parked Notes module. */
  active?: boolean;
  headings: readonly OutlineHeading[];
  tab: InspectorTab;
  onTab(t: InspectorTab): void;
  /** Vault 里已知的笔记路径（批注的 docName ↔ 路径解析） */
  notePaths: readonly string[];
  /** 批注创建 / 重新选择位置之前把编辑落盘 */
  flush(): Promise<boolean>;
  readOnly: boolean;
  onClose(): void;
  onOpen(path: string): void;
  onJump(line: number): void;
  onOpenHistory(entryId?: string): void;
  getHistoryBuffer?: (() => DocumentSession | undefined) | undefined;
  historyGeneration?: number;
  getHistoryFocus?: (() => HTMLElement | null) | undefined;
  /** 跳到其他模块（关联任务 / 档案）。 */
  onNavigate?(module: string): void;
}) {
  const setTab = onTab;
  const labels = { ...n.props.tabs, sources: "来源", history: "历史" };
  const title = labels[tab];
  // Only the active section is listed: the one that just left stays as an inert picture for 200ms, and nothing else is mounted.
  const panel = (
    <div className="notes-inspector-scroll" role="tabpanel" aria-label={title} tabIndex={0}>
      {tab === "outline" ? (
        headings.length ? (
          <div className="notes-outline">
            {headings.map((h) => (
              <div key={`${h.line}-${h.title}`} style={{ paddingInlineStart: (h.level - 1) * 12 }}>
                <Button variant="ghost" layout="item" controlSize="compact" onClick={() => onJump(h.line)}>
                  {h.title}
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={FileText} title={n.outlineEmpty} hint={n.outlineEmptyHint} />
        )
      ) : tab === "links" ? (
        open && active ? (
          <InspectorLinks path={path} onOpen={onOpen} onNavigate={onNavigate} />
        ) : null
      ) : tab === "history" ? (
        <ComparisonFocus.Provider value={getHistoryFocus}>
          <NoteSavedTimeline
            key={historyGeneration}
            open={open && active}
            path={path}
            getHistoryBuffer={getHistoryBuffer}
            onOpenHistory={onNavigate ? onOpenHistory : undefined}
          />
        </ComparisonFocus.Provider>
      ) : tab === "sources" ? (
        <KnowledgeSources key={path} path={path} writable={!readOnly} />
      ) : (
        <CommentsHost path={path} paths={notePaths} flush={flush} readOnly={readOnly} />
      )}
    </div>
  );
  return (
    <aside
      id={id}
      className={`notes-inspector ${controlMotion.fadeIn}`}
      aria-label={title}
      aria-hidden={!open || undefined}
      inert={!open}
      data-open={open}
      hidden={!open}
      data-region="detail"
      data-testid="note-inspector"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
        event.stopPropagation();
        onClose();
      }}
    >
      <header>
        <h3>{n.props.title}</h3>
        <Button variant="ghost" onClick={() => setTab("history")}>
          版本历史
        </Button>
        {onNavigate && tab === "history" && (
          <Button variant="ghost" onClick={() => onOpenHistory()}>
            在全局查看此文件或恢复
          </Button>
        )}
        <IconButton icon={X} label="关闭文档详情" data-testid="note-inspector-close" onClick={onClose} />
      </header>
      <div className="notes-inspector-nav">
        <ChoiceSegmented
          label="详情分区"
          value={tab}
          onChange={(id) => setTab(id as InspectorTab)}
          items={(Object.keys(labels) as InspectorTab[]).map((id) => ({ id, label: labels[id] }))}
        />
      </div>
      <CrossfadeSwitch
        className="notes-inspector-switch"
        paneClassName="notes-inspector-pane"
        activeKey={tab}
        panes={[{ key: tab, node: panel }]}
      />
    </aside>
  );
}

function InspectorLinks({
  path,
  onOpen,
  onNavigate,
}: {
  path: string;
  onOpen: (path: string) => void;
  onNavigate: ((module: string) => void) | undefined;
}) {
  // A peer that is leaving remains mounted for its picture, not its reads.
  const visible = useCrossfadePaneActive();
  const backlinks = useCapability<{ path: string; title: string }[]>("notes.backlinks", { path }, { enabled: visible });
  return (
    <section className="notes-inspector-detail">
      <h4>{n.backlinksN((backlinks.data ?? []).length)}</h4>
      {(backlinks.data ?? []).map((b) => (
        <Button key={b.path} variant="ghost" layout="item" title={b.title} onClick={() => onOpen(b.path)}>
          <FileIcon name={b.path} size={15} />
          <span className="hu-flex-fill">{b.title}</span>
          <ArrowUpRight size={13} aria-hidden />
        </Button>
      ))}
      {(backlinks.data ?? []).length === 0 ? <p className="small muted">{n.noBacklinks}</p> : null}
      <RelatedSections path={path} active={visible} onNavigate={onNavigate} />
    </section>
  );
}

/** 关联任务：只在“关联”分区打开时才查询（Vault 很大时 notes.list 不便宜）；插件停用时对应查询失败，分区不显示。 */
function RelatedSections({
  path,
  active,
  onNavigate,
}: {
  path: string;
  active: boolean;
  onNavigate?: ((module: string) => void) | undefined;
}) {
  const tasks = useCapability<
    { id: string; title: string; status: string; references: { kind: string; path: string }[] }[]
  >("tasks.list", { category: "all" }, { enabled: active });
  const relatedTasks = (tasks.data ?? []).filter((x) =>
    x.references.some(
      (r) =>
        r.path === path ||
        (r.kind === "folder" && r.path !== "" && path.startsWith(r.path.endsWith("/") ? r.path : `${r.path}/`)),
    ),
  );
  return (
    <>
      {!tasks.isError ? (
        <>
          <h4>{n.relatedTasksN(tasks.data ? relatedTasks.length : null)}</h4>
          {relatedTasks.map((x) => (
            <Button
              key={x.id}
              variant="ghost"
              layout="item"
              data-testid="related-task"
              disabled={!onNavigate}
              onClick={() => {
                requestOpenTask(x.id);
                onNavigate?.("tasks");
              }}
            >
              <ListChecks size={15} aria-hidden />
              <span>{x.status === "completed" ? `✓ ${x.title}` : x.title}</span>
              <ArrowUpRight size={13} aria-hidden />
            </Button>
          ))}
          {relatedTasks.length === 0 ? <p className="small muted">{n.noRelatedTasks}</p> : null}
        </>
      ) : null}
    </>
  );
}
