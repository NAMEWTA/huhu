import type { PluginStatus, Settings } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, useCrossfadePaneActive } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { History } from "lucide-react";

interface Entry {
  id: string;
  at: string;
  source: string;
  title: string | null;
  path: string;
}

type TimelineProps = { path: string; onOpenHistory?: ((entryId?: string) => void) | undefined };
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

function TimelineStatus({ path, onOpenHistory }: TimelineProps) {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const plugin = plugins.data?.find((item) => item.id === "versioning");
  return (
    <section className="notes-inspector-detail" data-testid="note-saved-timeline">
      <h4>HUHU 保存版本</h4>
      <p className="small muted">此处只显示已保存版本。项目 Git 历史请在全局版本历史中查看。</p>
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
        <SavedVersions key={path} path={path} onOpenHistory={onOpenHistory} />
      )}
    </section>
  );
}

function SavedVersions({ path, onOpenHistory }: TimelineProps) {
  const timeline = useCapability<Entry[]>("history.timeline", { path });
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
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
  const entries = timeline.data ?? [];
  return (
    <>
      <Button variant="ghost" onClick={() => void timeline.refetch()}>
        刷新保存版本
      </Button>
      {!entries.length ? <p className="small muted">此文件暂无 HUHU 保存版本。</p> : null}
      {entries.map((entry) => {
        const at = formatVaultInstant(entry.at, zone);
        const title = entry.title || at;
        const source = sourceLabels[entry.source] ?? entry.source;
        return (
          <Button
            key={entry.id}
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
        );
      })}
    </>
  );
}
