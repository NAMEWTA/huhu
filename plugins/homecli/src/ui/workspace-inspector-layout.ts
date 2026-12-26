import { FolderOpen, GitBranch, History } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Space } from "../shared/space.js";

export const spaceViews = [
  { id: "files", label: "文件", icon: FolderOpen },
  { id: "changes", label: "变更", icon: GitBranch },
  { id: "history", label: "历史", icon: History },
] as const;
export type AuxiliaryView = (typeof spaceViews)[number]["id"];
export type CountedTool = "files" | "changes" | "review";

/** Owns presentation geometry and the existing per-workspace tool layout preference. */
export function useWorkspaceInspectorLayout(
  vaultId: string,
  toolSpace: Space | null | undefined,
  aux: AuxiliaryView | null,
  setAux: Dispatch<SetStateAction<AuxiliaryView | null>>,
  setShowReview: Dispatch<SetStateAction<boolean>>,
) {
  const body = useRef<HTMLDivElement>(null);
  const [bodySize, setBodySize] = useState({ width: 0, gutter: 0 });
  const { width: bodyWidth, gutter: inspectorGutter } = bodySize;
  const [sidebarWidth, setSidebarWidth] = useState(232);
  const [inspectorWidth, setInspectorWidth] = useState(310);
  const toolsKey = JSON.stringify(["homecli.tools", vaultId, toolSpace?.machineId, toolSpace?.id]);
  const [restoredTools, setRestoredTools] = useState("");
  useLayoutEffect(() => {
    if (!toolSpace || restoredTools === toolsKey) return;
    let saved: { width?: number; open?: AuxiliaryView } | null = null;
    try {
      saved = JSON.parse(localStorage.getItem(toolsKey) ?? "null");
    } catch {}
    setInspectorWidth(typeof saved?.width === "number" ? Math.max(220, Math.min(saved.width, 560)) : 310);
    setAux(spaceViews.find((item) => item.id === saved?.open)?.id ?? null);
    setShowReview(false);
    setRestoredTools(toolsKey);
  }, [toolsKey, restoredTools, toolSpace, setAux, setShowReview]);
  useEffect(() => {
    if (!toolSpace || toolsKey !== restoredTools) return;
    try {
      localStorage.setItem(toolsKey, JSON.stringify({ width: inspectorWidth, open: aux }));
    } catch {}
  }, [aux, toolsKey, restoredTools, toolSpace, inspectorWidth]);
  useLayoutEffect(() => {
    const element = body.current!;
    const measure = () => {
      const width = element.clientWidth;
      const gutter = Number.parseFloat(getComputedStyle(element).columnGap) || 0;
      setBodySize((previous) =>
        previous.width === width && previous.gutter === gutter ? previous : { width, gutter },
      );
    };
    const observer = new ResizeObserver(measure);
    const pointer = element.ownerDocument.defaultView?.matchMedia?.("(pointer: coarse)");
    observer.observe(element);
    pointer?.addEventListener?.("change", measure);
    measure();
    return () => {
      observer.disconnect();
      pointer?.removeEventListener?.("change", measure);
    };
  }, []);
  const overlay = bodyWidth > 0 && bodyWidth < 600;
  const maxInspector = Math.min(560, Math.max(220, bodyWidth - inspectorGutter - 320));
  const inspector = overlay ? Math.min(bodyWidth, inspectorWidth) : Math.min(maxInspector, inspectorWidth);
  return { body, sidebarWidth, setSidebarWidth, overlay, maxInspector, inspector, setInspectorWidth };
}

/** Late counts belong only to the current pane/checkout; preserve the current scope ref for history replies. */
export function useScopedToolCounts(toolKey: string) {
  const currentToolKey = useRef(toolKey);
  const [toolCounts, setToolCounts] = useState<
    Partial<Record<CountedTool, { scope: string; count: number | undefined }>>
  >({});
  const rememberToolCount = useCallback(
    (tool: CountedTool, count: number | undefined) => {
      if (currentToolKey.current !== toolKey) return;
      setToolCounts((previous) =>
        previous[tool]?.scope === toolKey && previous[tool].count === count
          ? previous
          : { ...previous, [tool]: { scope: toolKey, count } },
      );
    },
    [toolKey],
  );
  const countFiles = useCallback((count: number | undefined) => rememberToolCount("files", count), [rememberToolCount]);
  const countChanges = useCallback(
    (count: number | undefined) => rememberToolCount("changes", count),
    [rememberToolCount],
  );
  const countReviewComments = useCallback(
    (count: number | undefined) => rememberToolCount("review", count),
    [rememberToolCount],
  );
  const countFor = (tool: CountedTool) => (toolCounts[tool]?.scope === toolKey ? toolCounts[tool].count : undefined);
  useLayoutEffect(() => {
    currentToolKey.current = toolKey;
  }, [toolKey]);
  return { currentToolKey, countFor, countFiles, countChanges, countReviewComments };
}
