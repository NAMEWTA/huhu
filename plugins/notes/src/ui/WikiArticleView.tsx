import { decodeKnowledgeRef, type KnowledgeCapabilityOutput, type KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Banner, Button, Dialog, DialogPresence, type DialogPresentation, Field, Select } from "@huhu/ui";
import {
  createPlanIntentId,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  useWorkbenchTimeZone,
} from "@huhu/workbench";
import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from "react";
import { generatedBlocks, type WikiPages } from "../shared/wiki.js";
import { category, freshness, message } from "./wiki-presentation.js";

const Article = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.CompactMarkdownView })));
const Properties = lazy(() =>
  import("@huhu/editor/rich").then((module) => ({ default: module.ReadonlyPropertyPanel })),
);
const EditorRoot = lazy(() => import("@huhu/editor/rich").then((module) => ({ default: module.OkRoot })));
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Page = WikiPages["pages"][number];

export function WikiOverride({ page }: { page: Page }) {
  const result = useCapability<KnowledgeCapabilityOutput<"wiki.diff">>("wiki.diff", {
    pageId: page.id,
    fromRevision: page.revision,
    toRevision: page.revision,
  });
  if (result.error) return <Banner tone="danger">{message(result.error)}</Banner>;
  if (!result.data) return <p role="status">读取三方差异…</p>;
  const parts = result.data.diff.match(
    /^--- 共同底稿\r?\n([\s\S]*?)\r?\n--- 人工版本\r?\n([\s\S]*?)\r?\n\+\+\+ 最新生成\r?\n([\s\S]*)$/,
  );
  return (
    <>
      {parts ? (
        <div className="notes-kn-three-columns">
          {["共同底稿", "人工版本", "新生成"].map((label, index) => (
            <section className="notes-kn-card" key={label}>
              <h3>{label}</h3>
              <pre className="notes-knowledge-memory-text">{parts[index + 1]}</pre>
            </section>
          ))}
        </div>
      ) : (
        <pre className="notes-knowledge-memory-text">{result.data.diff}</pre>
      )}
      {result.data.truncated && <p className="notes-kn-meta">差异已达到默认读取上限。</p>}
    </>
  );
}

export function WikiArticle({
  page,
  pages,
  writable,
  select,
  open,
}: {
  page: Page;
  pages: Page[];
  writable: boolean;
  select(id: string | null): void;
  open(path: string, locate?: string): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const [ref, setRef] = useState<KnowledgeRef | undefined>();
  const engine = useEngine();
  const cache = useQueryClient();
  const fieldId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const [compare, setCompare] = useState(false);
  const [selectedRevision, setRevision] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const versions = useCapability<KnowledgeCapabilityOutput<"wiki.history">>(
    "wiki.history",
    { pageId: page.id },
    { enabled: compare },
  );
  const older =
    versions.data?.find(({ revision, current }) => !current && revision === selectedRevision) ??
    versions.data?.find(({ current }) => !current);
  const historical = page.freshness.state !== "current";
  const [showHistory, setShowHistory] = useState(false);
  const document = useCapability<Read>(
    "knowledge.read",
    {
      ref: page.ref,
      freshness: historical ? "allow_stale" : "required",
    },
    { enabled: !historical || showHistory },
  );
  const article = (!historical || showHistory) && !document.error && !document.isFetching ? document.data : undefined;
  const articleRoot = useRef<HTMLElement>(null);
  const scrollTop = useRef(0);
  useLayoutEffect(() => {
    const pane = articleRoot.current?.closest<HTMLElement>(".notes-wiki-content");
    if (!pane) return;
    if (!article) return;
    // Reading permission and freshness may temporarily remove the body. Restore
    // only the position, never the old content, once the new body has layout.
    const restore = () => {
      pane.scrollTop = scrollTop.current;
      if (pane.scrollTop >= scrollTop.current) observer.disconnect();
    };
    const observer = new ResizeObserver(restore);
    if (scrollTop.current && articleRoot.current) observer.observe(articleRoot.current);
    restore();
    const remember = () => {
      scrollTop.current = pane.scrollTop;
    };
    pane.addEventListener("scroll", remember);
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", remember);
    };
  }, [article]);
  useLayoutEffect(() => {
    setConfirm(false);
    setRef(undefined);
    setShowHistory(false);
  }, [page.freshness.state]);
  const editable = writable && !historical && !!article && !article.historical && article.freshness.state === "current";
  const restorable = editable && older && ["entity", "topic", "relation", "metric"].includes(page.category);
  async function restore() {
    if (!restorable || !older || busy) return;
    setBusy(true);
    setError(null);
    try {
      await engine.call(
        "wiki.restore",
        { ref: older.ref, expectedRevision: page.revision },
        { write: true, intentKey: createPlanIntentId() },
      );
      setConfirm(false);
      setRevision("");
      await cache.invalidateQueries({
        predicate: ({ queryKey: [vaultId, name] }) =>
          vaultId === engine.vaultId &&
          typeof name === "string" &&
          (name.startsWith("wiki.") || name === "knowledge.read"),
      });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  const diff = useCapability<KnowledgeCapabilityOutput<"wiki.diff">>(
    "wiki.diff",
    {
      pageId: page.id,
      fromRevision: older?.revision ?? page.previousRevision ?? page.revision,
      toRevision: page.revision,
    },
    { enabled: compare },
  );
  const text = article?.content;
  const sources = article?.sourceRefs ?? [];
  useEngineEvents(({ type }) => {
    if (type !== "knowledge.policyChanged" && type !== "engine.closing") return;
    setRef(undefined);
    setCompare(false);
    setShowHistory(false);
    setConfirm(false);
  });
  const blocks = text ? generatedBlocks(text) : undefined;
  const generated = blocks?.generated.split(/(?=^## )/m) ?? (text ? [text] : []);
  const authored = [blocks?.before?.trim(), blocks?.after?.trim()].filter(Boolean).join("\n\n");
  const openPage = (path: string) => {
    const target = pages.find((item) => item.path === path);
    if (target) select(target.id);
  };
  return (
    <article ref={articleRoot} className="notes-kn-stack" aria-label={page.title}>
      <header className="notes-kn-stack">
        <div className="notes-knowledge-memory-actions">
          <Badge tone="blue">{category[page.category]}</Badge>
          <Badge tone={page.freshness.state === "current" ? "success" : "warning"}>
            {freshness[page.freshness.state]}
          </Badge>
          {article?.coverage.state === "partial" && <Badge tone="warning">编译集合部分覆盖</Badge>}
        </div>
        <h2>{page.title}</h2>
        <p className="notes-kn-meta">生成于 {formatVaultInstant(page.generatedAt, zone)}</p>
        {page.checkedReason && <p className="notes-kn-meta">{page.checkedReason}</p>}
        {page.freshness.state !== "current" && (
          <Banner>此页需要核对最新来源。最近检查 {formatVaultInstant(page.freshness.checkedAt, zone)}。</Banner>
        )}
        {page.override && <Banner>生成区有人工改动，更新预览中可查三方差异。</Banner>}
        <div className="notes-knowledge-memory-actions">
          {historical && !showHistory && <Button onClick={() => setShowHistory(true)}>查看历史修订</Button>}
          {historical && showHistory && <Badge tone="warning">历史修订 · 只读</Badge>}
          {editable && page.category !== "schema" && page.category !== "usage" && (
            <Button onClick={() => open(page.path)}>打开笔记编辑</Button>
          )}
          {(page.previousRevision || page.override) && (
            <Button onClick={() => setCompare(!compare)}>{compare ? "关闭版本比较" : "版本比较"}</Button>
          )}
        </div>
      </header>
      {compare && (
        <section aria-label="Wiki 版本" className="notes-kn-card">
          <h3>版本历史</h3>
          {versions.error && <p role="alert">{message(versions.error)}</p>}
          {older && (
            <Field label="历史修订" htmlFor={fieldId}>
              <Select id={fieldId} value={older.revision} onChange={(event) => setRevision(event.target.value)}>
                {versions.data
                  ?.filter(({ current }) => !current)
                  .map(({ revision, at, reason }) => (
                    <option key={revision} value={revision}>
                      {formatVaultInstant(at, zone)} · {reason}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
          {restorable && (
            <Button
              onClick={() => {
                setError(null);
                setConfirm(true);
              }}
            >
              恢复此修订…
            </Button>
          )}
          {page.override ? (
            <WikiOverride page={page} />
          ) : diff.error ? (
            <Banner tone="danger">{message(diff.error)}</Banner>
          ) : (
            diff.data && <pre className="notes-knowledge-memory-text">{diff.data.diff}</pre>
          )}
        </section>
      )}
      {restorable && older && (
        <Dialog
          compact
          open={confirm}
          busy={busy}
          title="恢复 Wiki 修订"
          initialFocusRef={cancel}
          error={error}
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
          actions={
            <>
              <Button ref={cancel} disabled={busy} onClick={() => setConfirm(false)}>
                取消
              </Button>
              <Button variant="primary" loading={busy} onClick={() => void restore()}>
                发布恢复版本
              </Button>
            </>
          }
        >
          <p>将核对 {older.revision} 的来源和当前许可。通过后发布新生成区，保留当前人工段落。</p>
        </Dialog>
      )}
      {(!historical || showHistory) && document.error && (
        <p role="alert">{message(document.error)} 请刷新 Wiki 目录后重新选择。</p>
      )}
      {document.isLoading && <p role="status">正在读取页面…</p>}
      <Suspense fallback={<p role="status">正在读取页面…</p>}>
        {generated
          .filter((section) => section.trim())
          .map((section, index) => {
            const picture = section.trimStart().startsWith("## Current picture");
            const refs = sources.filter((reference) => section.includes(`[原句](${reference})`));
            const markdown = refs.reduce((body, reference) => body.replaceAll(`[原句](${reference})`, ""), section);
            return (
              <section key={index} className="notes-kn-card notes-kn-wiki-block" data-picture={picture || undefined}>
                <Badge tone={page.override ? "warning" : "blue"}>
                  {picture ? "Current picture" : page.override ? "人工覆盖" : "生成"}
                </Badge>
                <Article
                  id={page.ref + "-" + index}
                  value={picture ? markdown.replace(/^## Current picture\s*/, "") : markdown}
                  pages={pages}
                  onOpenPath={openPage}
                />
                {refs.length > 0 && (
                  <div className="notes-knowledge-memory-actions">
                    {refs.map((reference) => (
                      <Button key={reference} variant="ghost" onClick={() => setRef(reference)}>
                        打开来源 {sources.indexOf(reference) + 1}
                      </Button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        {authored && (
          <section className="notes-kn-card notes-kn-wiki-block" data-authored>
            <Badge>人工块</Badge>
            <Article id={page.ref + "-authored"} value={authored} pages={pages} onOpenPath={openPage} />
          </section>
        )}
      </Suspense>
      {sources.length > 0 &&
        !generated.some((section) => sources.some((reference) => section.includes(`[原句](${reference})`))) && (
          <section className="notes-kn-card">
            <h3>来源与修订</h3>
            <div className="notes-knowledge-memory-actions">
              {sources.map((reference, index) => (
                <Button key={reference} onClick={() => setRef(reference)}>
                  打开来源 {index + 1}
                </Button>
              ))}
            </div>
          </section>
        )}
      {article?.truncated && <p role="status">预览已达到默认读取上限。{editable && "打开笔记可查看全文。"}</p>}
      <DialogPresence>
        {(presentation) =>
          ref &&
          sources.includes(ref) && (
            <SourcePanel
              presentation={presentation}
              key={ref}
              reference={ref}
              historical={historical || !!article?.historical}
              close={() => setRef(undefined)}
              open={open}
            />
          )
        }
      </DialogPresence>
    </article>
  );
}

function SourcePanel({
  presentation,
  reference,
  close,
  open,
  historical,
}: { reference: KnowledgeRef; historical: boolean; close(): void; open(path: string, locate?: string): void } & {
  presentation?: DialogPresentation;
}) {
  const result = useCapability<Read>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
  });
  const item = result.error ? undefined : result.data;
  const properties = item?.sourceProperties;
  const [original, setOriginal] = useState(false);
  const sourceRef = item?.contentKind === "evidence" ? item.sourceRefs[0] : undefined;
  const source = useCapability<Read>(
    "knowledge.read",
    { ref: sourceRef, freshness: historical || item?.historical ? "allow_stale" : "required" },
    { enabled: original && !!sourceRef },
  );
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      wide
      title={item?.title ?? "引用来源"}
      ariaLabel="引用来源"
      onClose={close}
      actions={
        <>
          <Button onClick={close}>关闭来源</Button>
          {sourceRef && <Button onClick={() => setOriginal(true)}>读取原文修订</Button>}
        </>
      }
    >
      <div className="notes-kn-stack">
        <p className="notes-wiki-path">引用修订 {decodeKnowledgeRef(reference).revision}</p>
        {result.error && <p role="alert">{message(result.error)}</p>}
        {properties && (
          <Suspense fallback={null}>
            <EditorRoot>
              <Properties
                text={properties.text}
                heading="属性"
                managedKeys={properties.managedKeys}
                managedHint="知识系统受管属性"
              />
            </EditorRoot>
          </Suspense>
        )}
        {item?.freshness.state === "stale" && <p>引用来自旧修订。</p>}
        {item?.content && (
          <blockquote className="notes-kn-quote notes-knowledge-memory-text">{item.content}</blockquote>
        )}
        {original && source.error && <Banner tone="danger">{message(source.error)}</Banner>}
        {original && !source.error && source.data?.content && (
          <pre className="notes-knowledge-memory-text">{source.data.content}</pre>
        )}
        {original &&
          !historical &&
          !item?.historical &&
          !source.error &&
          source.data?.path &&
          !source.data.historical &&
          source.data.freshness.state === "current" && (
            <Button onClick={() => open(source.data!.path!, item?.content)}>在来源笔记中定位</Button>
          )}
      </div>
    </Dialog>
  );
}
