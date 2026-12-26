import { useCallback, useSyncExternalStore } from "react";
import { DeferredReadonlyPropertyPanel } from "@/components/DeferredPropertyPanel";
import { stripFrontmatter } from "../vendor/open-knowledge/core/src/extensions/frontmatter";
import type { LocalDocProvider } from "../host/hocuspocus-provider";

export function ReadonlyProperties({
  provider,
  heading,
  managedKeys,
  managedHint,
}: {
  provider: LocalDocProvider;
  heading: string;
  managedKeys: readonly string[];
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
