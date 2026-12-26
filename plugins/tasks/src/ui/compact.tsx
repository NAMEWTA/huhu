import { CompactMarkdownReader } from "@huhu/editor/reading";
import type { RichEditorPort } from "@huhu/editor/rich";
import { Suspense, lazy, useCallback, useState, type ComponentProps } from "react";
import { useTaskReferences } from "./TaskReferences.js";

// Only mounted rich editors need a vault snapshot. Let their chunks load
// before subscribing, so the local Web host can serve the editor first.
const View = lazy(async () => {
  const { CompactMarkdownView } = await import("@huhu/editor/rich");
  return {
    default: function ReferencedView(
      props: Omit<ComponentProps<typeof CompactMarkdownView>, "pages" | "referenceResolve" | "referenceStatus">,
    ) {
      const { pages, subscription, resolve, status } = useTaskReferences(true);
      return (
        <>
          {subscription}
          <CompactMarkdownView {...props} pages={pages} referenceResolve={resolve} referenceStatus={status} />
        </>
      );
    },
  };
});

const Input = lazy(async () => {
  const { CompactMarkdownInput } = await import("@huhu/editor/rich");
  return {
    default: function ReferencedInput({
      onPort,
      ...props
    }: Omit<
      ComponentProps<typeof CompactMarkdownInput>,
      "pages" | "referenceSearch" | "referenceResolve" | "referenceStatus"
    >) {
      const [ready, setReady] = useState(false);
      const connect = useCallback(
        (port: RichEditorPort | null) => {
          setReady(port !== null);
          onPort?.(port);
        },
        [onPort],
      );
      const { pages, search, subscription, resolve, status } = useTaskReferences(ready);
      return (
        <>
          {subscription}
          <CompactMarkdownInput
            {...props}
            onPort={connect}
            pages={pages}
            referenceSearch={search}
            referenceResolve={resolve}
            referenceStatus={status}
          />
        </>
      );
    },
  };
});

interface TaskMarkdownViewProps {
  id: string;
  value: string;
  onOpen?(path: string, stillCurrent?: () => boolean): void;
}

export function TaskMarkdownView({ id, value, onOpen }: TaskMarkdownViewProps) {
  return (
    <Suspense fallback={null}>
      <View id={id} value={value} {...(onOpen ? { onOpenPath: onOpen } : {})} />
    </Suspense>
  );
}

export function TaskDescriptionView({ id, value, onOpen }: TaskMarkdownViewProps) {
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
          <View key={view.id} {...view} {...(onOpen ? { onOpenPath: onOpen } : {})} />
        </Suspense>
      )}
    />
  );
}

export function TaskRunMarkdownView({ id, value }: { id: string; value: string }) {
  return (
    <CompactMarkdownReader
      id={id}
      value={value}
      renderFallback={(view) => (
        <Suspense fallback={<p role="status">正在读取运行结果…</p>}>
          <View {...view} />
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
  placeholder,
  onOpen,
}: {
  id: string;
  value: string;
  onChange(text: string): void;
  onPort?(port: RichEditorPort | null): void;
  placeholder?: string;
  onOpen?(path: string, stillCurrent?: () => boolean): void;
}) {
  return (
    <Suspense fallback={null}>
      <Input
        id={id}
        value={value}
        onChange={onChange}
        {...(onPort ? { onPort } : {})}
        {...(onOpen && { onOpenPath: onOpen })}
        ariaLabel={placeholder ?? "正文"}
        {...(placeholder ? { placeholder } : {})}
      />
    </Suspense>
  );
}
