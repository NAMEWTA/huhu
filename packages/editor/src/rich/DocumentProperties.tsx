import { managedKnowledgePropertyKeys } from "@huhu/contracts";
import { useCallback, useMemo, useSyncExternalStore, type RefObject } from "react";
import { DeferredPropertyPanel, DeferredReadonlyPropertyPanel } from "@/components/DeferredPropertyPanel";
import type { PropertyKeys } from "@/components/property-rows-contract";
import { FRONTMATTER_RE, stripFrontmatter } from "../vendor/open-knowledge/core/src/extensions/frontmatter";
import type { LocalDocProvider } from "../host/hocuspocus-provider";

export function DocumentProperties({
  provider,
  readOnly,
  chinese,
  managedKeys: explicitKeys,
  persistedSource,
  composing,
}: {
  provider: LocalDocProvider;
  readOnly: boolean;
  chinese: boolean;
  managedKeys: readonly string[] | undefined;
  persistedSource?: string | undefined;
  composing: RefObject<boolean>;
}) {
  const managedKeys = useMemo<PropertyKeys>(() => {
    if (explicitKeys) return explicitKeys;
    if (persistedSource === undefined || !FRONTMATTER_RE.test(persistedSource)) return [];
    return (read) => managedKnowledgePropertyKeys(read(persistedSource).map);
  }, [explicitKeys, persistedSource]);
  const heading = chinese ? "笔记属性" : "Note properties";
  const managedHint = chinese ? "由记忆服务维护" : "Managed by the memory service";
  // 属性提交从 Y.Text 读取整个文件。直接激活复选框也可能没有先移动焦点或按下指针。
  // 已提交的正文先交付，组合候选仍由编辑器的 compositionend 结算。
  const settleBody = () => {
    if (!readOnly && !composing.current) provider.settleNow();
  };
  return (
    <div
      className="editor-ok-properties"
      data-testid="editor-properties"
      onFocusCapture={settleBody}
      onPointerDownCapture={settleBody}
      onClickCapture={settleBody}
    >
      {readOnly ? (
        <ReadonlyProperties provider={provider} heading={heading} managedKeys={managedKeys} managedHint={managedHint} />
      ) : (
        <DeferredPropertyPanel
          provider={provider as never}
          heading={heading}
          readOnlyKeys={managedKeys}
          readOnlyHint={managedHint}
          addLabel={chinese ? "添加笔记属性" : "Add note property"}
        />
      )}
    </div>
  );
}

function ReadonlyProperties({
  provider,
  heading,
  managedKeys,
  managedHint,
}: {
  provider: LocalDocProvider;
  heading: string;
  managedKeys: PropertyKeys;
  managedHint: string;
}) {
  const ytext = provider.document.getText("source");
  const subscribe = useCallback(
    (onChange: () => void) => {
      ytext.observe(onChange);
      return () => ytext.unobserve(onChange);
    },
    [ytext],
  );
  const snapshot = useCallback(() => stripFrontmatter(ytext.toString()).frontmatter, [ytext]);
  const frontmatter = useSyncExternalStore(subscribe, snapshot, snapshot);
  return (
    <DeferredReadonlyPropertyPanel
      text={frontmatter}
      heading={heading}
      managedKeys={managedKeys}
      managedHint={managedHint}
    />
  );
}
