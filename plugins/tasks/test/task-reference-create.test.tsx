// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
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
  const render = (enabled: boolean) =>
    act(() =>
      root.render(
        <TaskReferenceRows
          references={refs}
          status="ready"
          catalog={catalog}
          resolve={catalog.resolve}
          onOpen={vi.fn()}
          {...(enabled && { creation: { prepare, create, cancel, current: () => current, onCreated: created } })}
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
