// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import axe from "axe-core";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Button, Card, Disclosure, Field, FormDialog, PageLayout, PageSection, TabStrip } from "../src/index.js";
import { DataTable } from "../src/data-table.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(element: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  if (!globalThis.CSS?.escape) vi.stubGlobal("CSS", { escape: (id: string) => id });
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((element) => element.textContent === label)!;

test("表格分组、两档密度、空组、加载、操作槽与表头多选", async () => {
  const rows = [
    { id: "a", label: "甲" },
    { id: "b", label: "乙" },
  ];
  function Sample({ density, loading }: { density: "compact" | "standard"; loading?: boolean }) {
    const [keys, setKeys] = useState<ReadonlySet<string>>(new Set());
    return (
      <DataTable
        label="作业清单"
        density={density}
        loading={loading ?? false}
        groups={[
          { id: "one", label: "进行中", rows },
          { id: "two", label: "已结束", rows: [], empty: "暂无完成项" },
        ]}
        columns={[
          { id: "title", header: "标题", cell: (row) => row.label },
          { id: "state", header: "状态", compact: true, cell: () => "进行中" },
        ]}
        rowKey={(row) => row.id}
        selection={{ keys, onChange: setKeys, actions: <Button>删除所选</Button> }}
        rowActions={(row) => <Button>{`编辑 ${row.label}`}</Button>}
        toolbar={<Button>筛选</Button>}
      />
    );
  }
  await act(async () => root.render(<Sample density="standard" />));
  const region = host.querySelector<HTMLElement>('[role=region][aria-label="滚动查看作业清单"]')!;
  expect(region.tabIndex).toBe(0);
  expect(region.querySelector("table")?.dataset.density).toBe("standard");
  expect(region.querySelector(".hu-data-table-group th")?.getAttribute("colspan")).toBe("4");
  expect(region.querySelector(".hu-data-table-state td")?.textContent).toBe("暂无完成项");
  expect(region.querySelectorAll(".hu-data-table-actions")).toHaveLength(2);
  expect(region.querySelector("th[data-compact]")?.textContent).toBe("状态");
  const all = region.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
  const first = region.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!;
  await act(async () => first.click());
  expect(all.indeterminate).toBe(true);
  expect(host.querySelector(".hu-data-table-bulk")?.textContent).toContain("已选择 1 项");
  expect(button("筛选")).toBeUndefined();
  await act(async () => all.click());
  expect(all.checked).toBe(true);
  expect(host.querySelector(".hu-data-table-bulk")?.textContent).toContain("已选择 2 项");
  await act(async () => all.click());
  expect(button("筛选")).toBeDefined();
  await act(async () => root.render(<Sample density="compact" loading />));
  expect(region.querySelector("table")?.dataset.density).toBe("compact");
  expect(region.querySelector("table")?.getAttribute("aria-busy")).toBe("true");
  expect(host.querySelector(".hu-data-table-message[role='status']")?.textContent).toBe("正在读取记录…");
  expect(region.querySelector("tbody tr")).toBeNull();
});

test("列表滚动区用 F2 进入列宽调整，改变列宽后 Esc 归焦", async () => {
  await act(async () =>
    root.render(
      <DataTable
        label="对照"
        rows={[{ id: "first" }]}
        rowKey={({ id }) => id}
        columns={[
          { id: "name", header: "名称", width: 160, cell: ({ id }) => id },
          { id: "state", header: "状态", width: 98, cell: () => "完成" },
        ]}
      />,
    ),
  );
  const region = host.querySelector<HTMLElement>(".hu-data-table-scroll")!;
  const [name, state] = host.querySelectorAll<HTMLButtonElement>(".hu-col-resizer");
  const press = (target: HTMLElement, key: string) =>
    act(async () => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
  region.focus();
  expect(name?.tabIndex).toBe(-1);
  await press(region, "F2");
  expect(document.activeElement).toBe(name);
  await press(name!, "ArrowDown");
  expect(document.activeElement).toBe(state);
  await press(state!, "ArrowRight");
  expect(host.querySelectorAll<HTMLElement>("col")[1]?.style.width).toBe("106px");
  await press(state!, "Escape");
  expect(document.activeElement).toBe(region);
});

test("分组标题与空组提示计入 199、200、201 展示行阈值", async () => {
  for (const count of [199, 200, 201]) {
    await act(async () =>
      root.render(
        <DataTable
          label="发生记录"
          columns={[{ id: "title", header: "名称", cell: ({ label }) => label }]}
          rowKey={({ id }) => id}
          groups={[
            {
              id: "available",
              label: "已完成",
              rows: Array.from({ length: count - 3 }, (_, index) => ({
                id: String(index),
                label: `完成 ${index + 1}`,
              })),
            },
            { id: "wait", label: "等待", rows: [], empty: "暂无等待项" },
          ]}
        />,
      ),
    );
    const region = host.querySelector<HTMLElement>(".hu-data-table-scroll")!;
    const table = region.querySelector("table");
    expect(region.dataset.virtual).toBe(count === 201 ? "true" : undefined);
    expect(table?.getAttribute("aria-rowcount")).toBe(count === 201 ? "202" : null);
    if (count <= 200) expect(region.querySelectorAll("tbody tr")).toHaveLength(count);
  }
});

test("披露保留草稿、关联按钮与面板，受控模式只请求切换", async () => {
  const changed = vi.fn();
  await act(() =>
    root.render(
      <>
        <Disclosure label="选项" defaultOpen>
          <input />
        </Disclosure>
        <Disclosure label="记录" count={0} open={false} onOpenChange={changed}>
          列表
        </Disclosure>
      </>,
    ),
  );
  const [first, second] = host.querySelectorAll("button");
  const panel = document.getElementById(first!.getAttribute("aria-controls")!)!;
  expect(second!.getAttribute("aria-controls")).not.toBe(panel.id);
  expect(first!.type).toBe("button");
  expect(first!.getAttribute("aria-expanded")).toBe("true");
  const input = panel.querySelector("input")!;
  input.value = "暂存";
  await act(() => first!.click());
  expect(first!.getAttribute("aria-expanded")).toBe("false");
  expect(panel.hidden).toBe(true);
  await act(() => first!.click());
  expect(panel.hidden).toBe(false);
  expect(panel.querySelector("input")?.value).toBe("暂存");
  expect(second!.textContent).toBe("记录0");
  await act(() => second!.click());
  expect(changed).toHaveBeenCalledWith(true);
  expect(second!.getAttribute("aria-expanded")).toBe("false");
});

test("页面骨架、结构化卡片与示例表单固定底栏", async () => {
  const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
  await act(async () =>
    root.render(
      <PageLayout
        title="任务"
        subtitle="待处理"
        toolbarStart={<Button>筛选</Button>}
        toolbarEnd={<Button>视图</Button>}
      >
        <PageSection title="常用">
          <Card title="记录" metadata="一条" actions={<Button>编辑</Button>}>
            正文
          </Card>
        </PageSection>
        <FormDialog
          open
          title="共享示例表单"
          onClose={() => undefined}
          onSubmit={onSubmit}
          main={
            <Field label="名称" htmlFor="entry-name">
              <input id="entry-name" required />
            </Field>
          }
          aside={
            <div className="hu-field-row">
              <label>
                项目
                <input required defaultValue="实验" />
              </label>
              <label>
                数量
                <input type="number" defaultValue="2" />
              </label>
            </div>
          }
          advanced={
            <label>
              说明
              <textarea required />
            </label>
          }
          actions={(form) => (
            <Button type="submit" form={form}>
              保存
            </Button>
          )}
        />
      </PageLayout>,
    ),
  );
  expect(host.querySelector(".hu-page")?.children[1]?.className).toBe("hu-toolbar");
  expect(host.querySelector(".hu-card > header")?.textContent).toBe("记录一条");
  expect(host.querySelector(".hu-card > footer")?.textContent).toBe("编辑");
  const dialog = host.querySelector("dialog")!;
  expect(dialog.open).toBe(true);
  expect(dialog.classList.contains("hu-modal-wide")).toBe(true);
  const advanced = button("高级");
  expect(advanced.getAttribute("aria-expanded")).toBe("false");
  expect(dialog.querySelector("label[for=entry-name]")?.textContent).toBe("名称");
  expect(dialog.querySelector(".hu-form-aside input:required")).not.toBeNull();
  const save = button("保存");
  expect(save.closest(".hu-modal-footer")).not.toBeNull();
  expect(save.form).toBe(dialog.querySelector("form"));
  await act(async () => save.click());
  expect(onSubmit).not.toHaveBeenCalled();
  expect(advanced.getAttribute("aria-expanded")).toBe("false");
  dialog.querySelector<HTMLInputElement>("#entry-name")!.value = "已填";
  await act(async () => save.click());
  expect(onSubmit).not.toHaveBeenCalled();
  expect(advanced.getAttribute("aria-expanded")).toBe("true");
  const notes = dialog.querySelector("textarea")!;
  expect(document.activeElement).toBe(notes);
  notes.value = "已填说明";
  await act(async () => advanced.click());
  await act(async () => save.click());
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

async function renderOverflowTabs() {
  let resize!: () => void;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(update: () => void) {
        resize = update;
      }
      observe() {}
      disconnect() {}
    },
  );
  const tabs = [
    { id: "home", label: "工作台" },
    { id: "settings", label: "设置" },
  ];
  await act(async () =>
    root.render(<TabStrip label="已打开的功能" tabs={tabs} activeId="settings" onActivate={() => undefined} />),
  );
  const list = host.querySelector<HTMLElement>(".hu-tabstrip-list")!;
  const [home, settings] = list.querySelectorAll<HTMLElement>(".hu-tabstrip-item");
  async function layout(width: number, left: number, homeWidth: number, settingsWidth: number) {
    Object.defineProperties(list, {
      clientWidth: { configurable: true, value: width },
      scrollWidth: { configurable: true, value: Math.round(homeWidth + settingsWidth) },
    });
    list.getBoundingClientRect = () => new DOMRect(0, 53, width, 44);
    home!.getBoundingClientRect = () => new DOMRect(left, 53, homeWidth, 44);
    settings!.getBoundingClientRect = () => new DOMRect(left + homeWidth, 53, settingsWidth, 44);
    await act(async () => resize());
  }
  return { list, layout };
}

test("顶栏分摊溢出按钮的宽度时保留按钮和焦点，标签全部可见后移除按钮", async () => {
  const { layout } = await renderOverflowTabs();
  const more = () => host.querySelector<HTMLButtonElement>(".hu-tabstrip-more");
  await layout(227, -10, 119, 118);
  const trigger = more()!;
  expect(trigger.getAttribute("aria-label")).toBe("另有 1 个标签被收起");
  trigger.focus();

  // 切库按钮也参与收缩，44px 的按钮加 5px 间距只让列表从 227px 缩到 191px。
  Object.defineProperty(trigger, "offsetWidth", { value: 44 });
  trigger.parentElement!.style.columnGap = "5px";
  for (let frame = 0; frame < 3; frame++) {
    await layout(191, -46, 119, 118);
    expect(more()).toBe(trigger);
    expect(document.activeElement).toBe(trigger);
  }
  await layout(237, 0, 119, 118);
  expect(more()).toBeNull();
});

test("溢出按钮占位后只遮罩仍被裁切的标签", async () => {
  const { list, layout } = await renderOverflowTabs();
  // 320px 视口：溢出按钮出现前有 17px 的前项可见，按钮出现后可见宽度变为 0。
  await layout(124, -102, 119, 107);
  expect(host.querySelector(".hu-tabstrip-more")).not.toBeNull();
  expect(list.hasAttribute("data-fade-start")).toBe(false);
  await layout(76, -76, 76, 76);
  expect(list.hasAttribute("data-fade-start")).toBe(false);

  // 390px 视口保留 39px 的前项，左端应有真实渐隐。
  await layout(146, -80, 119, 107);
  expect(list.style.getPropertyValue("--tab-leading-fade")).toBe("14px");
  await layout(76, -76, 76, 76);
  expect(list.hasAttribute("data-fade-start")).toBe(false);
});

test("终端标签关闭前列出后果，取消保持标签、确认后调用关闭一次", async () => {
  const onClose = vi.fn();
  await act(async () =>
    root.render(
      <TabStrip
        label="终端"
        tabs={[{ id: "build", label: "构建", running: true }]}
        activeId="build"
        onActivate={() => undefined}
        onClose={onClose}
      />,
    ),
  );
  const tab = host.querySelector<HTMLButtonElement>('[role="tab"]')!;
  const tablist = host.querySelector('[role="tablist"]')!;
  expect(tablist.getAttribute("aria-owns")).toBe(tab.id);
  expect(tablist.contains(button("关闭 构建"))).toBe(false);
  const ownership = await axe.run(host, { runOnly: ["aria-required-children", "aria-required-parent"] });
  expect(ownership.violations).toEqual([]);
  expect(ownership.passes.map(({ id }) => id)).toEqual(["aria-required-children", "aria-required-parent"]);
  const request = async () =>
    act(async () => {
      tab.focus();
      tab.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    });
  await request();
  expect(host.querySelector("dialog")?.textContent).toContain("构建 · 关闭会结束运行");
  expect(document.activeElement).toBe(button("取消"));
  await act(async () => button("取消").click());
  expect(host.querySelector("dialog")).toBeNull();
  expect(document.activeElement).toBe(tab);
  expect(onClose).not.toHaveBeenCalled();
  await request();
  const close = host.querySelector<HTMLButtonElement>("dialog .hu-btn-danger")!;
  await act(async () => close.click());
  expect(onClose).toHaveBeenCalledExactlyOnceWith(["build"]);
});

test("确认关闭后，等调用方移除标签再聚焦右侧标签", async () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  const onClose = vi.fn();
  const left = { id: "left", label: "左侧" };
  const dirty = { id: "dirty", label: "编辑中", dirty: true };
  const right = { id: "right", label: "右侧" };
  const render = (tabs: (typeof left)[], activeId: string) =>
    act(async () =>
      root.render(
        <TabStrip label="打开的文档" tabs={tabs} activeId={activeId} onActivate={() => undefined} onClose={onClose} />,
      ),
    );

  await render([left, dirty, right], dirty.id);
  const trigger = host.querySelector<HTMLButtonElement>('button[aria-label="关闭 编辑中"]')!;
  await act(async () => {
    trigger.focus();
    trigger.click();
  });
  await act(async () => host.querySelector<HTMLButtonElement>("dialog .hu-btn-danger")!.click());
  expect(onClose).toHaveBeenCalledExactlyOnceWith([dirty.id]);

  // 调用方的下一次提交可以晚于对话框关闭后的下一帧。
  await act(async () => frames.splice(0).forEach((callback) => callback(0)));
  expect(document.activeElement).toBe(trigger);
  await render([left, right], right.id);

  expect(document.activeElement).toBe(host.querySelector('[role="tab"][aria-label="右侧"]'));
});

test("折叠的纵向标签仍参加全部关闭和后果确认", async () => {
  const onClose = vi.fn();
  await act(async () =>
    root.render(
      <TabStrip
        label="SSH 分栏"
        orientation="vertical"
        tabs={[
          { id: "first", label: "活动终端", running: true },
          { id: "second", label: "折叠终端", running: true, collapsed: true },
        ]}
        activeId="first"
        onActivate={() => undefined}
        onClose={onClose}
      />,
    ),
  );
  const tabs = host.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  expect(tabs).toHaveLength(1);
  expect(host.querySelector('[role="tablist"]')?.getAttribute("aria-orientation")).toBe("vertical");
  await act(async () => {
    tabs[0]!.focus();
    tabs[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true }));
  });
  await act(async () => button("全部关闭").click());
  expect(host.querySelector("dialog")?.textContent).toContain("活动终端 · 关闭会结束运行");
  expect(host.querySelector("dialog")?.textContent).toContain("折叠终端 · 关闭会结束运行");
  expect(document.activeElement).toBe(button("取消"));
  await act(async () => host.querySelector<HTMLButtonElement>("dialog .hu-btn-danger")!.click());
  expect(onClose).toHaveBeenCalledExactlyOnceWith(["first", "second"]);
});

test("快速启动两次标签切换，先前迟到的结果不会移回焦点", async () => {
  let finishOlder!: (allowed: boolean) => void;
  const older = new Promise<boolean>((resolve) => {
    finishOlder = resolve;
  });
  await act(async () =>
    root.render(
      <TabStrip
        label="会话"
        tabs={[
          { id: "initial", label: "初始标签" },
          { id: "older", label: "上一次请求" },
          { id: "latest", label: "当前请求" },
        ]}
        activeId="initial"
        onActivate={(id) => (id === "older" ? older : true)}
      />,
    ),
  );
  await act(async () => button("上一次请求").click());
  await act(async () => button("当前请求").click());
  expect(document.activeElement).toBe(button("当前请求"));
  await act(async () => finishOlder(true));
  expect(document.activeElement).toBe(button("当前请求"));
});

test("标签操作退场时立即打开排列菜单，后者独立接收焦点和 End", async () => {
  await act(async () =>
    root.render(
      <TabStrip
        label="终端"
        tabs={[{ id: "one", label: "主机" }]}
        activeId="one"
        onActivate={() => undefined}
        onClose={() => true}
      />,
    ),
  );
  const tab = host.querySelector<HTMLButtonElement>('[role="tab"]')!;
  const key = (target: Element, key: string) =>
    act(async () => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey: key === "F10", bubbles: true }));
    });
  await key(tab, "F10");
  const previous = document.querySelector<HTMLElement>('[role="menu"]')!;
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  Object.defineProperty(previous, "getAnimations", { value: () => [{ finished }] });
  await key(document.activeElement!, "Escape");
  expect(previous.isConnected).toBe(true);
  const layout = host.querySelector<HTMLButtonElement>('[aria-label="标签排列"]')!;
  await act(async () => {
    layout.focus();
    layout.click();
  });
  expect(previous.isConnected).toBe(false);
  const items = document.querySelectorAll('[role="menuitemradio"]');
  expect(document.activeElement).toBe(items[0]);
  await key(document.activeElement!, "End");
  await act(async () => finish());
  expect(document.activeElement).toBe(items[1]);
});
