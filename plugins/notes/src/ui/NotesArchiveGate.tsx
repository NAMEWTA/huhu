import { Button } from "@huhu/ui";
import { useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import { a } from "./archives/i18n.js";
import { archiveViewAssets } from "./knowledge-view-assets.js";
import { useNotesFeatureIntent } from "./useNotesFeatureIntent.js";

// Only the load intent follows the tab key. The browser keeps its per-type key,
// so navigating between the list and its records retains the list and focus.
export function NotesArchiveGate({
  scope,
  children,
}: {
  scope: string | null;
  children(views: typeof import("./NotesArchivePane.js")): ReactNode;
}) {
  const [views, setViews] = useState(() => (scope === null ? undefined : archiveViewAssets.peek()));
  const [error, setError] = useState<string | null>(null);
  const intent = useNotesFeatureIntent(scope ?? "", setError);
  const open = useCallback(() => {
    if (scope === null || views) return;
    setError(null);
    intent.run(archiveViewAssets, () => setViews(archiveViewAssets.peek()));
  }, [intent, scope, views]);
  useLayoutEffect(() => {
    open();
  }, [open]);

  if (views) return children(views);
  if (scope === null) return null;
  if (error === null) return <p role="status">{a.loading}</p>;
  return (
    <div role="alert">
      <p>{[a.loadFailed, error].filter(Boolean).join(" · ")}</p>
      <Button onClick={open}>{a.retry}</Button>
    </div>
  );
}
