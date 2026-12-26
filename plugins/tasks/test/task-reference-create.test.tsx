// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useLayoutEffect, useState, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { createCompactReferenceCatalog } from "@huhu/editor/compact-reference";
import { TaskReferenceRows } from "../src/ui/TaskReferenceRows.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

test("B11 具体md仅经核对可弹确认，取消无提交，确认一次并交回正常资源列表", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const target = "项目/深层/未来.md";
  const mdx = "项目/深层/未来.mdx";
  const catalog = createCompactReferenceCatalog([{ path: "项目/深层/现存.md" }]);
  const refs = [target, mdx, "名称不明确", "项目/深层/现存.md"].map((path) => ({
    path,
    exists: false,
    from: "task",
    kind: "file" as const,
  }));
  let current = true;
  const confirmation = "46a93681-8a63-40df-8f90-fd82cfa79ef6";
  const prepare = vi.fn(async () => ({
    state: "ready" as const,
    path: target,
    confirmation,
    expiresAt: "2030-01-01T00:00:00Z",
  }));
  const create = vi.fn(async () => ({ state: "created" as const, path: target }));
  const cancel = vi.fn(async () => ({ state: "cancelled" as const }));
  const created = vi.fn();
  const creation = { prepare, create, cancel, current: () => current, focusCurrent: () => current, onCreated: created };
  const render = (enabled: boolean) =>
    act(() =>
      root.render(
        <TaskReferenceRows
          references={refs}
          status="ready"
          catalog={catalog}
          resolve={catalog.resolve}
          onOpen={vi.fn()}
          {...(enabled && { creation })}
        />,
      ),
    );
  const button = (name: string) => [...element.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
  try {
    render(false);
    expect(button("核对新建笔记")).toBeUndefined();
    render(true);
    expect(
      [...element.querySelectorAll("button")].filter((b) => b.textContent?.trim() === "核对新建笔记"),
    ).toHaveLength(1);
    await act(async () => {
      button("核对新建笔记")!.click();
    });
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    expect(element.querySelector("dialog[open]")?.textContent).toContain(target);
    await act(async () => {
      button("取消")!.click();
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    await act(async () => {
      button("核对新建笔记")!.click();
    });
    await act(async () => {
      button("确认新建")!.click();
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(created).toHaveBeenCalledWith(target);
    current = false;
    render(false);
    expect(button("核对新建笔记")).toBeUndefined();
  } finally {
    act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});

test.each([
  "same-row",
  "new-vault",
  "new-task",
  "same-name-new-row",
  "later-focus",
  "later-row-focus",
  "hidden-pane",
] as const)("B11 确认新建后真实列表加载与焦点归属：%s", async (scenario) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.removeAttribute("open");
  };
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  const target = "项目/深层/未来.md";
  const refs = [{ path: target, from: "task", kind: "file" as const, exists: false }];
  const catalog = createCompactReferenceCatalog([]);
  const resolvedCatalog = createCompactReferenceCatalog([{ path: target }]);
  let readReady = true;
  let sameOwner = true;
  const confirmToken = "46a93681-8a63-40df-8f90-fd82cfa79ef6";
  const create = vi.fn(async () => ({ state: "created" as const, path: target }));
  function Harness() {
    const [loading, setLoading] = useState(false);
    const [taskId, setTaskId] = useState("task-original");
    const [parked, setParked] = useState(false);
    // The actual useReferenceIndex reports "loading" during refetch,
    // hence the original creation permission no longer reports current.
    const [port] = useState(() => ({
      prepare: vi.fn(async () => ({
        state: "ready" as const,
        path: target,
        confirmation: confirmToken,
        expiresAt: "2030-01-01T00:00:00Z",
      })),
      create,
      cancel: vi.fn(async () => ({ state: "cancelled" as const })),
      current: () => readReady,
      focusCurrent: () => sameOwner,
      onCreated: () => {
        readReady = false;
        if (scenario === "new-vault") sameOwner = false;
        if (scenario === "new-task") setTaskId("task-replacement");
        if (scenario === "hidden-pane") setParked(true);
        setLoading(true);
      },
    }));
    useLayoutEffect(() => {
      if (loading && scenario === "later-focus") element.querySelector<HTMLButtonElement>("[data-later]")?.focus();
      if (loading && scenario === "later-row-focus")
        element.querySelector<HTMLButtonElement>("li[title] button")?.focus();
    }, [loading]);
    return (
      <>
        <button data-later>随后操作</button>
        <section data-detail-task-id={taskId} inert={parked || undefined}>
          <TaskReferenceRows
            key={scenario === "same-name-new-row" && loading ? "replacement" : "original"}
            references={refs}
            status={loading && scenario !== "later-row-focus" ? "loading" : "ready"}
            catalog={loading && scenario === "later-row-focus" ? resolvedCatalog : catalog}
            resolve={(loading && scenario === "later-row-focus" ? resolvedCatalog : catalog).resolve}
            onOpen={vi.fn()}
            {...(!loading && { creation: port })}
          />
        </section>
      </>
    );
  }
  const button = (name: string) => [...element.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
  try {
    await act(async () => root.render(<Harness />));
    const row = element.querySelector<HTMLLIElement>("li[title]")!;
    expect(row.title).toBe(target);
    const trigger = button("核对新建笔记")!;
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    await act(async () => trigger.click());
    expect(element.querySelector("dialog[open]")?.textContent).toContain(target);
    const confirm = button("确认新建")!;
    confirm.focus();
    expect(document.activeElement).toBe(confirm);
    await act(async () => confirm.click());
    expect(create).toHaveBeenCalledTimes(1);
    expect(element.querySelector("dialog[open]")).toBeNull();
    expect(button("核对新建笔记")).toBeUndefined();
    // A loading lookup leaves the exact related-resource <li> in place,
    // including matching spelling in a later vault/task. That alone is
    // insufficient to establish the same focus owner.
    const currentRow = element.querySelector<HTMLLIElement>("li[title]")!;
    expect(currentRow.title).toBe(target);
    if (scenario === "same-name-new-row") {
      expect(row.isConnected).toBe(false);
      expect(currentRow).not.toBe(row);
      expect(document.activeElement).not.toBe(currentRow);
    } else {
      expect(currentRow).toBe(row);
    }
    if (scenario === "new-task")
      expect(row.closest("[data-detail-task-id]")?.getAttribute("data-detail-task-id")).toBe("task-replacement");
    if (scenario === "hidden-pane") expect(row.closest("[inert]")).not.toBeNull();
    if (scenario === "same-row") expect(document.activeElement).toBe(row);
    else if (scenario === "later-focus") expect(document.activeElement).toBe(button("随后操作"));
    else if (scenario === "later-row-focus") {
      const link = currentRow.querySelector("button");
      expect(link?.textContent?.trim()).toBe(target);
      expect(document.activeElement).toBe(link);
    } else expect(document.activeElement).not.toBe(row);
  } finally {
    act(() => root.unmount());
    element.remove();
    vi.unstubAllGlobals();
  }
});
