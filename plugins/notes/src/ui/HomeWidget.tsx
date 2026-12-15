import { ContentButton } from "@huhu/ui/controls";
import type { Settings } from "@huhu/contracts";
import { Button, EmptyState } from "@huhu/ui";
import { requestOpenPath, useCapability, useEngine, useQuickActions, WidgetReadStatus, type HomeWidgetContribution } from "@huhu/workbench";
import { ArrowRight, FileText, NotebookPen, Plus } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";

interface RecentNote {
  path: string;
  title: string;
  folder: string;
  updatedAt: string;
  snippet: string;
}

export function RecentNotesHomeWidget({ onNavigate }: ComponentProps<HomeWidgetContribution["component"]>) {
  const engine = useEngine();
  const create = useQuickActions().find((action) => action.id === "notes.new");
  const recent = useCapability<RecentNote[]>("home.notes.recent");
  const settings = useCapability<Pick<Settings, "dateTime">>("settings.get");
  const opening = useRef<AbortController | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => opening.current?.abort(), []);

  async function open(note: RecentNote) {
    if (opening.current) return;
    const controller = new AbortController();
    opening.current = controller;
    setPending(true);
    setError(null);
    try {
      await engine.call("notes.read", { path: note.path }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      requestOpenPath(note.path, true);
      onNavigate("notes");
    } catch (error) {
      if (!controller.signal.aborted) setError(`无法打开「${note.title}」。${error instanceof Error ? error.message : ""}`);
    } finally {
      if (opening.current === controller) {
        opening.current = null;
        if (!controller.signal.aborted) setPending(false);
      }
    }
  }

  return (
    <div data-testid="card-recent">
      {error ? (
        <div>
          <p role="alert" className="hu-field-error">
            {error}
          </p>
          <ContentButton
            variant="footer"
            onClick={() => {
              setError(null);
              void recent.refetch();
            }}
          >
            刷新最近笔记
          </ContentButton>
        </div>
      ) : null}
      {recent.isError || !recent.data ? (
        <WidgetReadStatus failed={recent.isError} retry={() => void recent.refetch()} />
      ) : recent.data.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="还没有笔记"
          action={
            create && (
              <Button controlSize="compact" icon={Plus} onClick={(event) => create.open(event.currentTarget)}>
                写下第一篇笔记
              </Button>
            )
          }
        />
      ) : (
        <div className="notes-home-widget-list">
          {recent.data.slice(0, 4).map((note) => (
            <article className="notes-home-widget-note" key={note.path}>
              <ContentButton variant="link" title={note.path} disabled={pending} onClick={() => void open(note)}>
                <FileText size={16} aria-hidden /> <span>{note.title}</span>
              </ContentButton>
              <p>{note.snippet}</p>
              <div className="row">
                <span title={note.path}>{note.folder || note.path}</span>
                <time dateTime={note.updatedAt}>{new Date(note.updatedAt).toLocaleDateString("zh-CN", { timeZone: settings.data?.dateTime.zone })}</time>
              </div>
            </article>
          ))}
        </div>
      )}
      <ContentButton variant="footer" onClick={() => onNavigate("notes")}>
        全部笔记 <ArrowRight size={14} aria-hidden />
      </ContentButton>
    </div>
  );
}
