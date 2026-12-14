import { CompactMarkdownReader } from "@huhu/editor/reading";
import type { ReferenceCandidate, RichEditorPort } from "@huhu/editor/rich";
import { Suspense, lazy } from "react";
import type { ReferenceIndex } from "./references.js";

// 紧凑 OK 编辑器（S2c）按需加载：任务模块的首屏不带编辑器闭包
const loadEditor = () => import("@huhu/editor/rich");
const View = lazy(() => loadEditor().then((m) => ({ default: m.CompactMarkdownView })));
const Input = lazy(() => loadEditor().then((m) => ({ default: m.CompactMarkdownInput })));

export function preloadTaskEditor() {
  // Keep rendering the list if preloading fails. The editor still owns the actual import.
  void loadEditor().catch(() => undefined);
}

interface TaskMarkdownViewProps {
  id: string;
  value: string;
  refs: ReferenceIndex;
  onOpen?(path: string): void;
}

export function TaskMarkdownView({ id, value, refs, onOpen }: TaskMarkdownViewProps) {
  return (
    <Suspense fallback={null}>
      <View id={id} value={value} pages={refs.pages} {...(onOpen ? { onOpenPath: onOpen } : {})} />
    </Suspense>
  );
}

export function TaskDescriptionView({ id, value, refs, onOpen }: TaskMarkdownViewProps) {
  return (
    <CompactMarkdownReader
      id={id}
      value={value}
      variant="embedded"
      renderFallback={(view) => (
        <Suspense
          fallback={
            <p className="tasks-description-loading" role="status">
              正在读取描述…
            </p>
          }
        >
          <View key={view.id} {...view} pages={refs.pages} {...(onOpen ? { onOpenPath: onOpen } : {})} />
        </Suspense>
      )}
    />
  );
}

export function TaskRunMarkdownView({ id, value, refs }: { id: string; value: string; refs: ReferenceIndex }) {
  return (
    <CompactMarkdownReader
      id={id}
      value={value}
      renderFallback={(view) => (
        <Suspense fallback={<p role="status">正在读取运行结果…</p>}>
          <View {...view} pages={refs.pages} />
        </Suspense>
      )}
    />
  );
}

export function TaskMarkdownInput({
  id,
  value,
  onChange,
  onPort,
  refs,
  placeholder,
  onOpen,
}: {
  id: string;
  value: string;
  onChange(text: string): void;
  onPort?(port: RichEditorPort | null): void;
  refs: ReferenceIndex;
  placeholder?: string;
  onOpen?(path: string): void;
}) {
  return (
    <Suspense fallback={null}>
      <Input
        id={id}
        value={value}
        onChange={onChange}
        {...(onPort ? { onPort } : {})}
        pages={refs.pages}
        {...(onOpen && { onOpenPath: onOpen })}
        ariaLabel={placeholder ?? "正文"}
        referenceSearch={refs.search as (q: string) => readonly ReferenceCandidate[]}
        {...(placeholder ? { placeholder } : {})}
      />
    </Suspense>
  );
}
