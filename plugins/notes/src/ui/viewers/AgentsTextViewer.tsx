import type { WorkbenchAgentsText, WorkbenchAgentsPreview } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button } from "@huhu/ui";
import { useEngine, useEngineEvents, useEngineEventStreamState, useWorkbenchTimeZone } from "@huhu/workbench";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { documentSessions } from "../documents/useDocumentSession.js";
import { humanSize } from "./dispatch.js";

const AgentsOwnedTextEditor = lazy(() =>
  import("./TextFileView.js").then((m) => ({ default: m.AgentsOwnedTextEditor })),
);

type Raster = Extract<WorkbenchAgentsPreview, { kind: "image" }>;
type Metadata = Extract<WorkbenchAgentsPreview, { kind: "metadata" }>;
type Preview = { kind: "text"; file: WorkbenchAgentsText } | Raster | Metadata;

function RasterPreview({ image }: { image: Raster }) {
  const [failed, setFailed] = useState(false);
  return (
    <div data-testid={failed ? "agents-metadata-view" : "agents-image-view"}>
      <p role="status">
        {image.origin === "bundled" ? "随包维护 · " : ""}
        {failed ? "图片无法解码 · 仅显示元信息" : "受控栅格 · 只读"}
      </p>
      <p>
        {image.name} · {humanSize(image.size)} · 编码尺寸 {image.width} × {image.height}
      </p>
      {!failed && (
        <img
          data-testid="agents-raster-preview"
          alt={image.name}
          src={`data:${image.mime};base64,${image.base64}`}
          style={{ maxWidth: "100%", maxHeight: "60vh", objectFit: "contain" }}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function MetadataPreview({ file }: { file: Metadata }) {
  const { zone } = useWorkbenchTimeZone();
  return (
    <div data-testid="agents-metadata-view">
      <p role="status">
        {file.reason === "invalid-raster" ? "图片类型或大小不支持预览 · 仅显示元信息" : "受保护非文本 · 仅显示元信息"}
      </p>
      <p>{file.path}</p>
      <p>
        {humanSize(file.size)} · {formatVaultInstant(file.mtimeMs, zone)}
      </p>
      {file.origin === "bundled" && <p>随包维护 · 只读</p>}
    </div>
  );
}

type Result = { engine: ReturnType<typeof useEngine>; path: string; attempt: number; streamRevision: number } & (
  | { kind: "ready"; value: Preview }
  | { kind: "error" }
);

/** Tree-only skill surface: exact text, inert raster or metadata. No rich
 * resource resolution, generic protected reads or background index. */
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
  const reader = useRef<AbortController | null>(null);
  const [stop, setStop] = useState<{ engine: typeof engine; permanent: boolean } | null>(null);
  const blocked = stop?.engine === engine;
  useEngineEvents((event) => {
    const payload = event.payload;
    if (event.type === "engine.closing") setStop({ engine, permanent: true });
    else if (event.type === "plugin.stateChanged") {
      if (!("id" in payload) || payload.id !== "notes" || !("state" in payload)) return;
      const enabled = payload.state === "active";
      setStop((previous) =>
        previous?.engine === engine && previous.permanent ? previous : enabled ? null : { engine, permanent: false },
      );
    } else if (
      event.type !== "knowledge.policyChanged" &&
      !(event.type === "entity.changed" && "kind" in payload && payload.kind === "tool-access") &&
      !(event.type === "vault.fileChanged" && "path" in payload && payload.path === path)
    )
      return;
    // A fulfilled inspection can resume before React commits this event.
    reader.current?.abort();
    setResult(null);
    setAttempt((value) => value + 1);
  });
  useLayoutEffect(() => {
    if (blocked || stream === "reconnecting") return;
    const controller = new AbortController();
    reader.current = controller;
    const identity = { engine, path, attempt, streamRevision };
    const read = async (): Promise<Preview> => {
      const inspected = await engine.call<WorkbenchAgentsPreview>(
        "vault.agents.inspectPreview",
        { path },
        { signal: controller.signal },
      );
      controller.signal.throwIfAborted();
      if (inspected.path !== path) throw new Error("技能文件回执不匹配");
      if (inspected.kind !== "text") return inspected;
      const file = await engine.call<WorkbenchAgentsText>(
        "vault.agents.readText",
        { path },
        { signal: controller.signal },
      );
      if (file.path !== path) throw new Error("技能文件回执不匹配");
      return { kind: "text", file };
    };
    void read()
      .then((value) => {
        if (!controller.signal.aborted) setResult({ ...identity, kind: "ready", value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ ...identity, kind: "error" });
      });
    return () => {
      controller.abort();
      reader.current = null;
    };
  }, [engine, path, attempt, stream, streamRevision, blocked]);
  const current =
    !blocked &&
    stream !== "reconnecting" &&
    result?.engine === engine &&
    result.path === path &&
    result.attempt === attempt &&
    result.streamRevision === streamRevision
      ? result
      : null;
  const preview = current?.kind === "ready" ? current.value : undefined;
  const value = preview?.kind === "text" ? preview.file : undefined;
  const editable = value?.origin === "created-local" && !value.readOnly;
  const retained = opened?.engine === engine && opened.path === path;
  const showEditor = (editable || retained) && current?.kind !== "error" && (!preview || preview.kind === "text");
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
        <Button
          disabled={blocked || stream === "reconnecting"}
          variant="ghost"
          onClick={() => setAttempt((value) => value + 1)}
        >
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
      ) : preview?.kind === "image" ? (
        <RasterPreview key={`${path}:${attempt}:${streamRevision}`} image={preview} />
      ) : preview?.kind === "metadata" ? (
        <MetadataPreview file={preview} />
      ) : blocked ? (
        <p role="status">当前技能文件不可访问。</p>
      ) : current?.kind === "error" ? (
        <p role="alert">当前技能文件不可访问或不支持读取。</p>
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
