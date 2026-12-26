import { useCallback, useRef, type RefObject } from "react";
import type { FolderMenuOrigin } from "./TaskFolderMenu.js";
import { ROOT_KEY } from "./TasksNav.js";

const TASK_TRIGGER = '[data-testid="task-open"], [data-testid="graph-node"]';

function canFocusTrigger(element: HTMLElement, returning: boolean) {
  // In stack mode the master only becomes interactive at the end of the shared return transition.
  const hidden = element.closest("[hidden], [inert]");
  return !element.matches(":disabled") && (!hidden || (returning && hidden.classList.contains("tasks-master")));
}

const taskOf = (element: HTMLElement) => element.closest<HTMLElement>("[data-task-id]")?.dataset["taskId"];

/** Match the highest-priority logical ID with the first eligible DOM row of that ID. */
function preferredTrigger(candidates: readonly HTMLElement[], ids: readonly string[]) {
  if (!ids.length) return undefined;
  if (ids.length === 1) return candidates.find((element) => taskOf(element) === ids[0]);
  const rows = new Map<string, HTMLElement>();
  for (const element of candidates) {
    const id = taskOf(element);
    if (id === ids[0]) return element;
    if (id !== undefined && !rows.has(id)) rows.set(id, element);
  }
  for (const id of ids) {
    const element = rows.get(id);
    if (element) return element;
  }
  return undefined;
}

/** Focus belongs to this mounted task list; never retain a DOM lookup index across renders or Vault changes. */
export function useTaskListFocus(workspace: RefObject<HTMLDivElement | null>) {
  const priority = useRef<string[]>([]);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const activePage = useCallback(
    () => workspace.current?.querySelector('.tasks-views > [data-layer="active"]'),
    [workspace],
  );
  const pageHeading = useCallback(
    () => activePage()?.querySelector<HTMLElement>('[data-testid="task-page-title"]'),
    [activePage],
  );
  const focusTitle = () => requestAnimationFrame(() => pageHeading()?.focus({ preventScroll: true }));
  const triggers = useCallback(
    (returning = false) =>
      [...(activePage()?.querySelectorAll<HTMLElement>(TASK_TRIGGER) ?? [])].filter((element) =>
        canFocusTrigger(element, returning),
      ),
    [activePage],
  );
  function rowPosition(id: string) {
    const ids = triggers().flatMap((element) => taskOf(element) ?? []);
    const at = ids.indexOf(id);
    return at < 0 ? null : { next: ids.slice(at + 1), previous: ids.slice(0, at).reverse() };
  }
  function remember(id: string, logical?: readonly { id: string }[]) {
    const origin = document.activeElement;
    detailTrigger.current =
      origin instanceof HTMLElement && origin.matches(TASK_TRIGGER) && taskOf(origin) === id ? origin : null;
    if (logical) {
      const index = logical.findIndex((task) => task.id === id);
      priority.current =
        index < 0 ? [id] : [...logical.slice(index), ...logical.slice(0, index).reverse()].map((task) => task.id);
    } else {
      const position = rowPosition(id);
      priority.current = position ? [id, ...position.next, ...position.previous] : [id];
    }
  }
  function rememberNew(id: string) {
    priority.current = [id];
    detailTrigger.current = null;
  }
  const resolveFocus = useCallback(
    (ids: readonly string[], returning = false) => {
      const origin = detailTrigger.current;
      if (origin && taskOf(origin) === ids[0] && activePage()?.contains(origin) && canFocusTrigger(origin, returning))
        return origin;
      const candidates = triggers(returning);
      return preferredTrigger(candidates, ids) ?? candidates[0] ?? pageHeading();
    },
    [activePage, triggers, pageHeading],
  );
  const resolveDetailFocus = (returning = false) => resolveFocus(priority.current, returning);
  function closeDetailWithFocus(wide: boolean, close: () => void) {
    // Move focus before removing the focused pane. The list is already interactive
    // in split mode and the browser need not lay out a half-removed separator.
    const origin = wide ? resolveDetailFocus() : null;
    origin?.focus({ preventScroll: true });
    close();
    if (wide) {
      requestAnimationFrame(() => {
        if (workspace.current?.dataset["detail"] === "open") return;
        const target = origin?.isConnected && origin === document.activeElement ? origin : resolveDetailFocus();
        if (target && target !== document.activeElement) target.focus({ preventScroll: true });
        if (target?.matches('[data-testid="task-open"]'))
          target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      });
    }
  }

  function folderReturnFocus(origin: FolderMenuOrigin | undefined, removed = false) {
    if (!origin) return null;
    const find = (id: string | null) =>
      [...(workspace.current?.querySelectorAll<HTMLElement>("[data-folder-id]") ?? [])]
        .find((row) => row.dataset.folderId === (id ?? ROOT_KEY))
        ?.querySelector<HTMLElement>('[data-testid="task-folder-link"]');
    const candidates = [
      ...(!removed ? [origin.anchor, find(origin.folder?.id ?? null)] : []),
      find(origin.folder?.parentId ?? null),
      activePage()?.querySelector<HTMLElement>('[data-testid="task-nav-toggle"]'),
      pageHeading(),
    ];
    return (
      candidates.find(
        (candidate) =>
          candidate?.isConnected && !candidate.closest("[hidden], [inert], [aria-hidden='true'], :disabled"),
      ) ?? null
    );
  }
  const resolveReturnFocus = () => resolveDetailFocus(true);
  return {
    activePage,
    focusTitle,
    rowPosition,
    remember,
    rememberNew,
    resolveFocus,
    closeDetailWithFocus,
    resolveReturnFocus,
    folderReturnFocus,
  };
}
