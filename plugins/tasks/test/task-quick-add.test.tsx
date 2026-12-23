// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { confirmsComposition, titleProblem } from "../src/ui/TaskQuickAdd.js";
import { deferred, makeTask } from "./ui-task-fixture.js";

const fixture = vi.hoisted(() => ({ call: vi.fn(), readOperation: vi.fn(), ids: 0 }));
vi.mock("@huhu/workbench", async () => {
  const drafts = await import("../../../packages/workbench/src/state/browser-drafts.js");
  const engine = {
    call: fixture.call,
    readOperation: fixture.readOperation,
    endpoint: {
      baseUrl: location.origin,
      vaultId: "vault",
      host: { kind: "browser" as const, sessionId: "quick", draftScopeId: "quick", generation: "one" },
    },
  };
  drafts.switchBrowserDraftScope(engine.endpoint);
  return {
    ...drafts,
    ...(await import("../../../packages/workbench/src/engine-client/client.js")),
    useEngine: () => engine,
    createRequestId: () => `intent-${++fixture.ids}`,
  };
});
const { CapabilityError } = await import("@huhu/workbench");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const { TaskQuickAdd, useTaskQuickDraft } = await import("../src/ui/TaskQuickAdd.js");

const folder = {
  version: "v1",
  createdAt: "",
  updatedAt: "",
  colorSlot: 0,
  icon: null,
  id: "work",
  parentId: null,
  name: "工作",
  order: 0,
  openCount: 0,
  directOpenCount: 0,
  path: ["工作"],
};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const onCreated = vi.fn();
const onDetailed = vi.fn();

function Harness({
  scope = "next",
  defaultTarget = "work",
  due,
  ...props
}: Partial<ComponentProps<typeof TaskQuickAdd>> & { scope?: string; defaultTarget?: string }) {
  const draft = useTaskQuickDraft(scope, defaultTarget, due, Boolean(props.readOnly), onCreated);
  return (
    <>
      <button data-testid="quick-other-target" onClick={() => draft.onTarget(null)}>
        根目录
      </button>
      {scope === "completed" ? null : (
        <TaskQuickAdd key={scope} {...draft} folders={[folder]} readOnly={false} onDetailed={onDetailed} {...props} />
      )}
    </>
  );
}

const input = () => host.querySelector<HTMLInputElement>('[data-testid="task-quick-title"]')!;
const send = () => host.querySelector<HTMLButtonElement>('[data-testid="task-quick-send"]')!;
const type = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
const keydown = (init: KeyboardEventInit & { keyCode?: number }) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  if (init.keyCode !== undefined) Object.defineProperty(event, "keyCode", { value: init.keyCode });
  act(() => void input().dispatchEvent(event));
  return event;
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  fixture.call.mockReset();
  fixture.readOperation.mockReset().mockRejectedValue(new CapabilityError("NOT_FOUND", "未受理"));
  fixture.ids = 0;
  onCreated.mockClear();
  onDetailed.mockClear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

test("标题去首尾空格后须是 1–200 个字符", () => {
  expect(titleProblem("   ")).not.toBeNull();
  expect(titleProblem(" a ")).toBeNull();
  expect(titleProblem("字".repeat(200))).toBeNull();
  expect(titleProblem("字".repeat(201))).not.toBeNull();
  expect(titleProblem(` ${"字".repeat(200)} `)).toBeNull();
});

test("输入法合成期间的 Enter（isComposing 或 keyCode 229）只确认候选，不提交", async () => {
  fixture.call.mockResolvedValue(makeTask("new"));
  await act(async () => root.render(<Harness />));
  type("写周报");
  expect(confirmsComposition({ key: "Enter", nativeEvent: { isComposing: true, keyCode: 13 } as KeyboardEvent })).toBe(
    true,
  );
  expect(
    confirmsComposition({ key: "Enter", nativeEvent: { isComposing: false, keyCode: 229 } as KeyboardEvent }),
  ).toBe(true);
  expect(confirmsComposition({ key: "Enter", nativeEvent: { isComposing: false, keyCode: 13 } as KeyboardEvent })).toBe(
    false,
  );
  expect(keydown({ key: "Enter", isComposing: true }).defaultPrevented).toBe(true);
  expect(keydown({ key: "Enter", keyCode: 229 }).defaultPrevented).toBe(true);
  expect(keydown({ key: "Enter", repeat: true }).defaultPrevented).toBe(true);
  expect(keydown({ key: "Enter" }).defaultPrevented).toBe(false);
  expect(fixture.call).not.toHaveBeenCalled();
});

test("空标题与超长标题不能发送，并给出原因；发送按钮同步禁用", async () => {
  await act(async () => root.render(<Harness />));
  expect(send().disabled).toBe(true);
  type("   ");
  expect(send().disabled).toBe(true);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("1 至 200");
  type("字".repeat(201));
  expect(send().disabled).toBe(true);
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("不能超过 200");
  type("正常标题");
  expect(send().disabled).toBe(false);
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

test("点击提交立即返回输入框，回执到达时不抢走后续焦点", async () => {
  const response = deferred<ReturnType<typeof makeTask>>();
  fixture.call.mockReturnValueOnce(response.promise);
  await act(async () => root.render(<Harness />));
  type("整理回执");
  send().focus();
  await act(async () => send().click());
  expect(document.activeElement).toBe(input());
  const target = host.querySelector<HTMLButtonElement>('[data-testid="task-quick-target"]')!;
  target.focus();
  await act(async () => response.resolve(makeTask("saved")));
  expect(document.activeElement).toBe(target);
  expect(input().value).toBe("");
});

test("目标按钮显示分类本身的名字，可访问名称与提示保留完整路径", async () => {
  const nested = { ...folder, id: "site", parentId: "work", name: "网站改版", path: ["工作", "网站改版"] };
  await act(async () => root.render(<Harness defaultTarget="site" folders={[folder, nested]} />));
  const target = host.querySelector<HTMLButtonElement>('[data-testid="task-quick-target"]')!;
  expect(target.textContent).toBe("网站改版");
  expect(target.getAttribute("aria-label")).toBe("添加到 工作 / 网站改版，点击更换");
  expect(target.title).toBe("工作 / 网站改版");
});

test("改归属使用就地弹层，保留标题并归还触发点焦点", async () => {
  await act(async () => root.render(<Harness />));
  type("仍在编辑的标题");
  const anchor = host.querySelector<HTMLButtonElement>('[data-testid="task-quick-target"]')!;
  await act(async () => {
    anchor.focus();
    anchor.click();
  });
  const select = document.querySelector<HTMLSelectElement>('[data-testid="task-target-popover"] select')!;
  expect(document.activeElement).toBe(select);
  await act(async () => {
    select.value = "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(anchor.textContent).toBe("根目录");
  expect(document.activeElement).toBe(anchor);
  expect(input().value).toBe("仍在编辑的标题");
  expect(fixture.call).not.toHaveBeenCalled();
});

test("成功创建：带上目标分类与去空格标题，清空输入并通知调用方", async () => {
  const created = makeTask("new", { title: "写周报" });
  fixture.call.mockResolvedValue(created);
  await act(async () => root.render(<Harness />));
  expect(host.querySelector('[data-testid="task-quick-target"]')?.textContent).toBe("工作");
  type("  写周报  ");
  await act(async () => send().click());
  expect(fixture.call).toHaveBeenCalledExactlyOnceWith(
    "tasks.create",
    { title: "写周报", folderId: "work" },
    { write: true, intentKey: "intent-1" },
  );
  expect(onCreated).toHaveBeenCalledWith(created);
  expect(input().value).toBe("");
});

test("Plus 是非提交的「新建任务」按钮，快速请求在途时不能并发打开详情或再送出", async () => {
  const response = deferred<ReturnType<typeof makeTask>>();
  fixture.call.mockReturnValue(response.promise);
  await act(async () => root.render(<Harness />));
  const plus = host.querySelector<HTMLButtonElement>('[data-testid="task-new"]')!;
  expect(plus.type).toBe("button");
  expect(plus.title).toBe("新建任务");
  expect(plus.getAttribute("aria-label")).toBe("新建任务");
  expect(plus.querySelector(".lucide-plus")).not.toBeNull();
  type("写周报");
  await act(async () => {
    send().click();
    send().click();
  });
  expect(send().disabled).toBe(true);
  expect(send().getAttribute("aria-busy")).toBe("true");
  expect(plus.disabled).toBe(true);
  await act(async () => plus.click());
  expect(onDetailed).not.toHaveBeenCalled();
  expect(fixture.call).toHaveBeenCalledOnce();
  await act(async () => response.resolve(makeTask("new")));
  expect(send().getAttribute("aria-busy")).toBe("false");
});

test("创建失败：输入、目标和同一个意图键都保留，重试不重复创建，成功后才清空", async () => {
  fixture.call.mockRejectedValueOnce(new Error("磁盘忙")).mockResolvedValueOnce(makeTask("new"));
  await act(async () => root.render(<Harness />));
  type("写周报");
  await act(async () => send().click());
  expect(host.querySelector('[role="alert"]')?.textContent).toBe("磁盘忙");
  expect(input().value).toBe("写周报");
  expect(host.querySelector('[data-testid="task-quick-target"]')?.textContent).toBe("工作");
  expect(onCreated).not.toHaveBeenCalled();
  await act(async () => send().click());
  expect(fixture.readOperation).toHaveBeenCalledWith({ capability: "tasks.create", intentKey: "intent-1" });
  expect(fixture.call.mock.calls.map((call) => call[2].intentKey)).toEqual(["intent-1", "intent-1"]);
  expect(input().value).toBe("");
  expect(onCreated).toHaveBeenCalledOnce();
});

test("响应丢失后切换默认筛选夹，重试仍向原分类送出同一个意图", async () => {
  fixture.call.mockRejectedValueOnce(new Error("已落盘，响应丢失")).mockResolvedValueOnce(makeTask("new"));
  await act(async () => root.render(<Harness />));
  type("写周报");
  await act(async () => send().click());
  await act(async () => root.render(<Harness defaultTarget="other" />));
  type(" 写周报 ");
  expect(host.querySelector('[data-testid="task-quick-target"]')?.textContent).toBe("工作");
  await act(async () => send().click());
  expect(fixture.call.mock.calls).toEqual([
    ["tasks.create", { title: "写周报", folderId: "work" }, { write: true, intentKey: "intent-1" }],
    ["tasks.create", { title: "写周报", folderId: "work" }, { write: true, intentKey: "intent-1" }],
  ]);
});

test("改动标题后意图键重新生成；只读时输入与发送都禁用；详细新建走 onDetailed", async () => {
  fixture.call.mockRejectedValue(new CapabilityError("INVALID_INPUT", "失败"));
  await act(async () => root.render(<Harness />));
  type("甲");
  await act(async () => send().click());
  type("乙");
  await act(async () => send().click());
  expect(fixture.call.mock.calls.map((call) => call[2].intentKey)).toEqual(["intent-1", "intent-2"]);
  await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="task-new"]')!.click());
  expect(onDetailed).toHaveBeenCalledOnce();
  await act(async () => root.render(<Harness readOnly />));
  expect(input().disabled).toBe(true);
  expect(send().disabled).toBe(true);
});

test("切换视图卸载输入框仍保留手选目标、失败结果与提交意图", async () => {
  fixture.call.mockRejectedValueOnce(new Error("已落盘，连接中断")).mockResolvedValueOnce(makeTask("new"));
  await act(async () => root.render(<Harness />));
  await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="quick-other-target"]')!.click());
  type("写周报");
  await act(async () => send().click());
  await act(async () => root.render(<Harness scope="completed" />));
  expect(input()).toBeNull();
  await act(async () => root.render(<Harness scope="calendar" />));
  expect(input().value).toBe("");
  await act(async () => root.render(<Harness />));
  expect(input().value).toBe("写周报");
  expect(host.querySelector('[role="alert"]')?.textContent).toBe("已落盘，连接中断");
  await act(async () => send().click());
  expect(fixture.call.mock.calls).toEqual([
    ["tasks.create", { title: "写周报", folderId: null }, { write: true, intentKey: "intent-1" }],
    ["tasks.create", { title: "写周报", folderId: null }, { write: true, intentKey: "intent-1" }],
  ]);
});

test("甲迟到的回执只清理它对应的草稿，用户输入的乙仍在", async () => {
  const response = deferred<ReturnType<typeof makeTask>>();
  fixture.call.mockReturnValueOnce(response.promise);
  await act(async () => root.render(<Harness />));
  type("甲");
  await act(async () => send().click());
  type("乙");
  await act(async () => response.resolve(makeTask("a", { title: "甲" })));
  expect(input().value).toBe("乙");
  expect(send().disabled).toBe(false);
  expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ title: "甲" }));
});

test("创建响应丢失后重开，未决与已完成均只查原键，回读任务且不重复创建", async () => {
  const created = makeTask("created", { title: "回读任务" });
  fixture.call.mockRejectedValueOnce(new Error("响应丢失")).mockResolvedValueOnce(created);
  const receipt = { capability: "tasks.create", operationId: "op" };
  fixture.readOperation
    .mockResolvedValueOnce({ ...receipt, state: "unknown" })
    .mockResolvedValueOnce({ ...receipt, state: "completed", result: { ok: true, data: { id: created.id } } });
  await act(async () => root.render(<Harness />));
  type(created.title);
  await act(async () => send().click());
  const intentKey = fixture.call.mock.calls[0]![2].intentKey;
  await act(async () => root.render(null));
  await act(async () => root.render(<Harness />));
  expect(input().value).toBe(created.title);
  await act(async () => send().click());
  expect(fixture.call).toHaveBeenCalledTimes(1);
  expect(input().value).toBe(created.title);
  await act(async () => send().click());
  expect(fixture.readOperation.mock.calls).toEqual(Array(2).fill([{ capability: "tasks.create", intentKey }]));
  expect(fixture.call.mock.calls.map(([cap]) => cap)).toEqual(["tasks.create", "tasks.read"]);
  expect(onCreated).toHaveBeenCalledExactlyOnceWith(created);
  expect(input().value).toBe("");
});

test("核对原创建期间撤权，即使回执不存在也不得重发", async () => {
  const lookup = deferred<never>();
  fixture.call.mockRejectedValueOnce(new Error("连接中断"));
  fixture.readOperation.mockReturnValueOnce(lookup.promise);
  await act(async () => root.render(<Harness />));
  type("核对期间切换只读");
  await act(async () => send().click());
  await act(async () => send().click());
  expect(fixture.readOperation).toHaveBeenCalledOnce();
  await act(async () => root.render(<Harness readOnly />));
  await act(async () => lookup.reject(new CapabilityError("NOT_FOUND", "未受理")));
  expect(fixture.call).toHaveBeenCalledOnce();
  expect(input().value).toBe("核对期间切换只读");
  expect(send().disabled).toBe(true);
});

test.each(["核对成功", "核对失败", "回读成功", "回读失败"])(
  "同一会话重挂后旧实例的%s不触碰新输入和通知",
  async (mode) => {
    const late = deferred<unknown>();
    const task = makeTask("old", { title: "旧输入" });
    const receipt = {
      capability: "tasks.create",
      state: "completed",
      operationId: "old-op",
      result: { ok: true, data: { id: task.id } },
    };
    const reading = mode.startsWith("回读");
    fixture.call
      .mockRejectedValueOnce(new Error("响应断开"))
      .mockReturnValueOnce(reading ? late.promise : Promise.resolve(task));
    fixture.readOperation.mockReturnValueOnce(reading ? Promise.resolve(receipt) : late.promise);
    const reload = async () => {
      await act(async () => root.render(null));
      await act(async () => root.render(<Harness />));
    };
    await act(async () => root.render(<Harness />));
    type(task.title);
    await act(async () => send().click());
    await act(async () => send().click());
    expect(fixture.readOperation).toHaveBeenCalledOnce();
    expect(fixture.call).toHaveBeenCalledTimes(reading ? 2 : 1);
    await reload();
    type("新输入");
    const before = JSON.stringify(localStorage);
    await act(async () => {
      if (mode.endsWith("成功")) late.resolve(reading ? task : receipt);
      else late.reject(new Error("迟到的错误"));
    });
    expect(input().value).toBe("新输入");
    expect(JSON.stringify(localStorage)).toBe(before);
    expect(onCreated).not.toHaveBeenCalled();
    expect(fixture.call).toHaveBeenCalledTimes(reading ? 2 : 1);
    await reload();
    expect(input().value).toBe("新输入");
    expect(host.textContent).not.toContain("迟到的错误");
  },
);
