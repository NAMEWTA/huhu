import type { PluginStatus, Settings } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, useCrossfadePaneActive } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { History } from "lucide-react";
import { NoteProjectTimeline } from "./NoteProjectTimeline.js";
import { Fragment, useState } from "react";
import type { DocumentSession } from "./documents/DocumentSession.js";
import { NoteTimelineCompare, type NoteVersionSelection } from "./NoteTimelineCompare.js";

interface Entry {
  id: string;
  at: string;
  source: string;
  title: string | null;
  path: string;
}

type TimelineProps = {
  path: string;
  getHistoryBuffer?: (() => DocumentSession | undefined) | undefined;
  onOpenHistory?: ((entryId?: string) => void) | undefined;
};
const sourceLabels: Record<string, string> = {
  edit: "编辑",
  restore: "恢复",
  checkpoint: "命名版本",
  sync: "同步拉入",
  external: "外部修改",
};

/** A read-only list of saved HUHU revisions, never a history body or an editor/save operation. */
export function NoteSavedTimeline({ open, ...props }: TimelineProps & { open: boolean }) {
  const active = useCrossfadePaneActive();
  return open && active ? <TimelineStatus {...props} /> : null;
}

function TimelineStatus({ path, onOpenHistory, getHistoryBuffer }: TimelineProps) {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const plugin = plugins.data?.find((item) => item.id === "versioning");
  return (
    <section className="notes-inspector-detail" data-testid="note-saved-timeline">
      <p className="small muted">项目 Git 提交与 HUHU 保存版本分开显示。选择记录，在原文稿旁比较，不会保存当前编辑。</p>
      {plugins.isError ? (
        <>
          <p role="alert">无法确认版本历史是否可用。</p>
          <Button variant="ghost" onClick={() => void plugins.refetch()}>
            重试读取
          </Button>
        </>
      ) : plugins.isFetching || !plugins.isSuccess ? (
        <p role="status">正在读取版本历史状态…</p>
      ) : !plugin ? (
        <p role="status">版本历史插件不可用。</p>
      ) : !plugin.desiredEnabled ? (
        <p role="status">版本历史插件已停用。</p>
      ) : plugin.runtimeState !== "active" ? (
        <p role="status">版本历史插件暂不可用。</p>
      ) : (
        <>
          <NoteProjectTimeline key={"project:" + path} path={path} getHistoryBuffer={getHistoryBuffer} />
          <h4>HUHU 保存版本</h4>
          <SavedVersions key={path} path={path} getHistoryBuffer={getHistoryBuffer} onOpenHistory={onOpenHistory} />
        </>
      )}
    </section>
  );
}

function SavedVersions(props: TimelineProps) {
  const timeline = useCapability<Entry[]>("history.timeline", { path: props.path });
  if (timeline.isError)
    return (
      <>
        <p role="alert">无法读取此文件的保存版本。</p>
        <Button variant="ghost" onClick={() => void timeline.refetch()}>
          重试读取
        </Button>
      </>
    );
  if (timeline.isFetching || !timeline.isSuccess) return <p role="status">正在读取此文件的保存版本…</p>;
  return (
    <>
      <Button variant="ghost" onClick={() => void timeline.refetch()}>
        刷新保存版本
      </Button>
      <SavedVersionEntries {...props} entries={timeline.data ?? []} />
    </>
  );
}

// A failed or interrupted list read retires its selection, even if the same entry returns later.
function SavedVersionEntries({ path, onOpenHistory, getHistoryBuffer, entries }: TimelineProps & { entries: Entry[] }) {
  const [chosen, choose] = useState<{ version: NoteVersionSelection; session: DocumentSession } | null>(null);
  const [notice, setNotice] = useState("");
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
  return (
    <>
      {!entries.length ? <p className="small muted">此文件暂无 HUHU 保存版本。</p> : null}
      {entries.map((entry) => {
        const at = formatVaultInstant(entry.at, zone);
        const title = entry.title || at;
        const source = sourceLabels[entry.source] ?? entry.source;
        return (
          <Fragment key={entry.id}>
            {getHistoryBuffer && (
              <Button
                type="button"
                variant="ghost"
                layout="history"
                icon={History}
                aria-label={"原位比较保存版本 " + title + " " + source}
                onClick={() => {
                  const session = getHistoryBuffer();
                  if (!session || session.id.path !== path || !session.getComparisonSnapshot()) {
                    setNotice("当前文稿暂不可比较，请结束输入或等待文稿就绪。");
                    return;
                  }
                  setNotice("");
                  choose({ version: { kind: "saved", id: entry.id, label: title + " · " + source }, session });
                }}
              >
                {title} · 与当前文稿比较
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              layout="history"
              icon={History}
              data-testid="note-saved-version"
              disabled={!onOpenHistory}
              aria-label={"在全局查看保存版本 " + title + " " + source + " " + entry.id.slice(0, 8)}
              onClick={() => onOpenHistory?.(entry.id)}
            >
              <strong title={title}>{title}</strong>
              <small>
                {entry.title ? at + " · " : ""}
                {source}
              </small>
              {entry.path !== path ? <small title={entry.path}>历史路径：{entry.path}</small> : null}
            </Button>
          </Fragment>
        );
      })}
      {notice && <p role="status">{notice}</p>}
      {chosen && getHistoryBuffer?.() === chosen.session && entries.some((e) => e.id === chosen.version.id) && (
        <NoteTimelineCompare
          key={chosen.version.id}
          path={path}
          selection={chosen.version}
          session={chosen.session}
          onClose={() => choose(null)}
        />
      )}
    </>
  );
}
