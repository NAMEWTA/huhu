import type { WorkbenchAgentsText } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { useEngine, useEngineEvents, useEngineEventStreamState } from "@huhu/workbench";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { documentSessions } from "../documents/useDocumentSession.js";

const AgentsOwnedTextEditor = lazy(() =>
  import("./TextFileView.js").then((m) => ({ default: m.AgentsOwnedTextEditor })),
);

type Result = { engine: ReturnType<typeof useEngine>; path: string; attempt: number; streamRevision: number } & (
  | { kind: "ready"; value: WorkbenchAgentsText }
  | { kind: "error" }
);

/** Tree-only plain read surface: no rich editor, link resolution, attachments,
 * background indexing, generic protected read, or mutation affordance.
 * Reopening and every refresh request the current authenticated owner again. */
export function AgentsTextViewer({ path }: { path: string }) {
  const engine = useEngine();
  const stream = useEngineEventStreamState();
  const streamScope = useRef({ stream, revision: 0 });
  if (streamScope.current.stream !== stream)
    streamScope.current = { stream, revision: streamScope.current.revision + 1 };
  const streamRevision = streamScope.current.revision;
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<{ engine: typeof engine; path: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  useEngineEvents((event) => {
    if (
      event.type === "knowledge.policyChanged" ||
      event.type === "plugin.stateChanged" ||
      event.type === "engine.closing" ||
      (event.type === "vault.fileChanged" && "path" in event.payload && event.payload.path === path)
    )
      setAttempt((value) => value + 1);
  });
  useEffect(() => {
    if (stream === "reconnecting") return;
    const controller = new AbortController();
    const identity = { engine, path, attempt, streamRevision };
    void engine
      .call<WorkbenchAgentsText>("vault.agents.readText", { path }, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted && value.path === path) setResult({ ...identity, kind: "ready", value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ ...identity, kind: "error" });
      });
    return () => controller.abort();
  }, [engine, path, attempt, stream, streamRevision]);
  const current =
    stream !== "reconnecting" &&
    result?.engine === engine &&
    result.path === path &&
    result.attempt === attempt &&
    result.streamRevision === streamRevision
      ? result
      : null;
  const value = current?.kind === "ready" ? current.value : undefined;
  const editable = value?.origin === "created-local" && !value.readOnly;
  const retained = opened?.engine === engine && opened.path === path;
  const showEditor = (editable || retained) && current?.kind !== "error";
  useEffect(() => {
    if (editable) setOpened({ engine, path });
  }, [editable, engine, path]);
  useEffect(() => {
    // An explicit refresh of the opened document checks the real persisted
    // bytes through the session, never replaces its local buffer.
    if (retained && value) documentSessions.get(engine.vaultId, path)?.notifyExternalChange();
  }, [engine, path, retained, value]);

  return (
    <section className="notes-document-area" data-testid="agents-text-view">
      <header data-control-toolbar>
        <h3>{path.split("/").at(-1)}</h3>
        <Button variant="ghost" onClick={() => setAttempt((value) => value + 1)}>
          刷新内容
        </Button>
      </header>
      {value ? (
        <>
          <p role="status">
            {value.origin === "created-local"
              ? value.readOnly
                ? "本机创建 · 当前只读"
                : "本机创建 · 可编辑"
              : value.origin === "bundled"
                ? "随包维护 · 只读"
                : value.origin === "unmanaged"
                  ? "未列入当前随包清单 · 可只读预览，暂不可写"
                  : "来源暂不能核对 · 可只读预览，暂不可写"}
          </p>
          {!showEditor && <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value.text}</pre>}
        </>
      ) : current?.kind === "error" ? (
        <p role="alert">当前技能文本不可访问或不支持读取。</p>
      ) : (
        <p role="status">正在核对技能文件…</p>
      )}
      {showEditor && (
        <div
          hidden={!value}
          style={{ flex: 1, minHeight: 0, display: value ? "flex" : "none", flexDirection: "column" }}
        >
          <Suspense fallback={<p role="status">正在加载文本编辑器…</p>}>
            <AgentsOwnedTextEditor path={path} readOnly={!editable} />
          </Suspense>
        </div>
      )}
    </section>
  );
}
