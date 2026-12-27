import { Button } from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import type { Settings } from "@huhu/contracts";
import type { DocumentCommitsResponse } from "@huhu/contracts/git-history";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { useEffect, useState } from "react";
import type { DocumentSession } from "./documents/DocumentSession.js";
import { NoteTimelineCompare, watchHistoryAccess, type NoteVersionSelection } from "./NoteTimelineCompare.js";
const limit = 25;
export function NoteProjectTimeline({
  path,
  getHistoryBuffer,
}: {
  path: string;
  getHistoryBuffer?: (() => DocumentSession | undefined) | undefined;
}) {
  const engine = useEngine();
  const settings = useCapability<Settings>("settings.get");
  const zone = settings.isError || settings.isFetching ? null : settings.data?.dateTime?.zone;
  const [pages, setPages] = useState<(string | null)[]>([null]),
    [revision, reload] = useState(0);
  const cursor = pages[pages.length - 1] ?? null;
  const [resource, setResource] = useState<{
    owner: typeof engine;
    path: string;
    cursor: string | null;
    revision: number;
    page: DocumentCommitsResponse | null;
  } | null>(null);
  const [chosen, choose] = useState<{ version: NoteVersionSelection; session: DocumentSession } | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const key = { owner: engine, path, cursor, revision };
    choose(null);
    setNotice("");
    const unsubscribe = watchHistoryAccess(engine, abort, () => {
      choose(null);
      setNotice("");
      setResource({ ...key, page: null });
    });
    void engine
      .call<DocumentCommitsResponse>(
        "git.history",
        { request: { kind: "document-commits", path, limit, ...(cursor ? { cursor } : {}) } },
        { signal: abort.signal },
      )
      .then((page) => {
        if (!abort.signal.aborted) setResource({ ...key, page: page.kind === "document-commits" ? page : null });
      })
      .catch(() => {
        if (!abort.signal.aborted) setResource({ ...key, page: null });
      });
    return () => {
      unsubscribe();
      abort.abort();
    };
  }, [engine, engine.connectionGeneration, path, cursor, revision]);
  const active =
    resource?.owner === engine && resource.path === path && resource.cursor === cursor && resource.revision === revision
      ? resource
      : null;
  function restart() {
    choose(null);
    setPages([null]);
    reload((n) => n + 1);
  }
  return (
    <section aria-label="项目 Git 提交" data-testid="note-project-timeline">
      <h4>项目 Git 提交</h4>
      {!active ? (
        <p role="status">正在读取此文件的项目提交…</p>
      ) : !active.page ? (
        <>
          <p role="status">无法读取当前文件的项目历史。未获权限、历史变化或仓库读取失败时不会显示旧数据。</p>
          <Button variant="ghost" onClick={restart}>
            重新读取项目提交
          </Button>
        </>
      ) : (
        <>
          {active.page.state === "git-unavailable" ? (
            <p>设备未提供 Git；HUHU 保存版本另列。</p>
          ) : active.page.state === "not-repository" ? (
            <p>此知识库不是 Git 仓库；HUHU 保存版本另列。</p>
          ) : active.page.state === "unborn" ? (
            <p>此仓库尚无提交。</p>
          ) : (
            <>
              {active.page.entries.length === 0 && active.page.boundary !== "limited" && (
                <p>此文件在当前项目分支没有提交记录。</p>
              )}
              {active.page.entries.map((entry) => (
                <div key={entry.id}>
                  <Button
                    variant="ghost"
                    layout="history"
                    disabled={!getHistoryBuffer}
                    aria-label={"原位比较项目提交 " + entry.id.slice(0, 8) + " " + entry.subject}
                    onClick={() => {
                      const session = getHistoryBuffer?.();
                      const head = active.page?.head;
                      if (!session || session.id.path !== path || !session.getComparisonSnapshot() || !head) {
                        setNotice("当前文稿暂不可比较，请结束输入或等待文稿就绪。");
                        return;
                      }
                      setNotice("");
                      choose({
                        session,
                        version: {
                          kind: "git",
                          id: entry.id,
                          head,
                          limit,
                          ...(cursor ? { cursor } : {}),
                          label: "Git " + entry.id.slice(0, 8) + " · " + entry.subject,
                        },
                      });
                    }}
                  >
                    <strong>{entry.subject || "（无提交摘要）"}</strong>
                    <small>
                      {entry.id.slice(0, 8)} · {formatVaultInstant(entry.at, zone)}
                    </small>
                    {entry.oldPath ? (
                      <small>
                        改名：{entry.oldPath} → {entry.path}
                      </small>
                    ) : entry.path !== path ? (
                      <small>历史路径：{entry.path}</small>
                    ) : null}
                  </Button>
                </div>
              ))}
              {active.page.boundary === "limited" && <p>更早的路径或提交范围无法安全核实，已停止展示。</p>}
              {pages.length > 1 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    choose(null);
                    setPages((a) => a.slice(0, -1));
                  }}
                >
                  较新提交
                </Button>
              )}
              {active.page.next && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    const next = active.page?.next;
                    if (next) {
                      choose(null);
                      setPages((a) => [...a, next]);
                    }
                  }}
                >
                  较早提交
                </Button>
              )}
            </>
          )}
          <Button variant="ghost" onClick={restart}>
            刷新项目提交
          </Button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {chosen && active?.page && getHistoryBuffer?.() === chosen.session && (
        <NoteTimelineCompare
          key={chosen.version.id}
          path={path}
          session={chosen.session}
          selection={chosen.version}
          onClose={() => choose(null)}
        />
      )}
    </section>
  );
}
