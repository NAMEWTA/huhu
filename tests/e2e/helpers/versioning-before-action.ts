import { test, type Page } from "@playwright/test";

type Point = { kind: "history"; path: string } | { kind: "refresh" };

function elapsed(ms: number) {
  if (ms < 2_000) return "under-2s";
  if (ms < 10_000) return "2-10s";
  if (ms < 30_000) return "10-30s";
  if (ms < 50_000) return "30-50s";
  if (ms < 60_000) return "50-60s";
  if (ms < 80_000) return "60-80s";
  return "80s-plus";
}

/** Sample the existing fixture DOM without delaying or repeating its ordinary
 * action. A timeout may make an after-failure DOM read impossible. Keeping a
 * pre-action observation does not establish the cause or an extra test pass. */
export async function observeVersionAction(page: Page, started: number, point: Point, action: () => Promise<void>) {
  const prefix = point.kind + "|" + elapsed(performance.now() - started) + "|";
  const unavailable = "unavailable|unavailable|unavailable|unavailable|unavailable";
  const annotation = { type: "huhu-ux11-before-action-v1", description: prefix + unavailable };
  const annotations = test.info().annotations;
  annotations.push(annotation);
  void page
    .evaluate((point) => {
      const unavailable = "unavailable|unavailable|unavailable|unavailable|unavailable";
      const hidden = (node: Element) =>
        !!node.closest('[hidden], [inert], [aria-hidden="true"]') ||
        !node.getClientRects().length ||
        getComputedStyle(node).visibility !== "visible";
      const hit = (node: Element | null) => {
        if (!node) return "unavailable";
        if (hidden(node)) return "hidden";
        const box = node.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return "offscreen";
        const top = document.elementFromPoint(x, y);
        return top && node.contains(top) ? "ready" : "covered-or-clipped";
      };
      if (point.kind === "history") {
        const inputs = document.querySelectorAll<HTMLInputElement>('[data-testid="history-file"]');
        if (inputs.length !== 1) {
          return (inputs.length ? "multiple" : "missing") + "|unavailable|unavailable|unavailable|unavailable";
        }
        const input = inputs[0]!;
        const query = input.value === "#2" ? "query" : "other";
        const list = document.getElementById(input.getAttribute("aria-controls") ?? "");
        const popup =
          input.getAttribute("aria-expanded") !== "true"
            ? "closed"
            : !list
              ? "unmounted"
              : list.closest('[inert], [aria-hidden="true"]')
                ? "inert"
                : "open";
        if (!list) return query + "|" + popup + "|unavailable|unavailable|unavailable";
        const options = [...list.querySelectorAll('[role="option"]')];
        const exact = options.filter((row) => row.textContent?.trim() === point.path);
        const separatorOnly = options.some((row) => row.textContent?.trim().replaceAll("\\", "/") === point.path);
        const target =
          exact.length > 1 ? "multiple" : exact.length === 1 ? "exact" : separatorOnly ? "separator-only" : "absent";
        return [
          query,
          popup,
          options.length ? "some" : "none",
          target,
          hit(exact.length === 1 ? exact[0]! : null),
        ].join("|");
      }
      const pages = document.querySelectorAll('[data-testid="git-page"]');
      if (pages.length !== 1) return unavailable;
      const page = pages[0]!;
      const changes = page.querySelector(".version-git-changes");
      const pane = changes?.querySelector(".hu-master-detail");
      const layout =
        pane?.getAttribute("data-layout") === "split"
          ? "split"
          : pane?.getAttribute("data-layout") === "stack" && pane.getAttribute("data-detail") === "open"
            ? "stack-open"
            : pane?.getAttribute("data-layout") === "stack" && pane.getAttribute("data-detail") === "closed"
              ? "stack-closed"
              : "unavailable";
      const master = pane?.querySelector(".hu-master-detail-master");
      const state = !master ? "missing" : master.closest("[inert]") ? "inert" : hidden(master) ? "hidden" : "live";
      const buttons = [...(master?.querySelectorAll<HTMLButtonElement>(".version-sidebar-title button") ?? [])].filter(
        (button) => button.textContent?.trim() === "刷新变更",
      );
      const button = buttons.length === 1 ? buttons[0]! : null;
      const availability =
        buttons.length > 1
          ? "multiple"
          : !button
            ? "absent"
            : button.getAttribute("aria-busy") === "true"
              ? "busy"
              : button.disabled
                ? "disabled"
                : "enabled";
      const active = (name: string) =>
        !!changes?.querySelector('button[aria-pressed="true"][aria-label="' + name + '"]');
      const area = !changes
        ? "unavailable"
        : changes.hasAttribute("hidden")
          ? "graph"
          : active("暂存区")
            ? "staged"
            : active("工作区")
              ? "worktree"
              : "other";
      return [layout, state, availability, hit(button), area].join("|");
    }, point)
    .then((state) => {
      if (annotations.includes(annotation)) annotation.description = prefix + state;
    })
    .catch(() => {});
  // Deliberately no timeout override, retry, forced input or fallback action.
  await action();
  const index = annotations.indexOf(annotation);
  if (index >= 0) annotations.splice(index, 1);
}
