// @vitest-environment jsdom
import { encodeKnowledgeRef, type KnowledgeRef } from "@huhu/contracts";
import { MotionProvider } from "@huhu/ui";
import { EngineProvider } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { KnowledgeSearch } from "../src/ui/KnowledgeSearch.js";
import { KnowledgeMemoryPanel } from "../src/ui/KnowledgeMemory.js";
import { KnowledgeSkillsPanel } from "../src/ui/KnowledgeSkills.js";

// The skill draft preview pulls in the whole rich editor; only the panes around it matter here.
vi.mock("@huhu/editor/rich", () => ({ CompactMarkdownView: () => null }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const ok = (data: unknown) => Response.json({ ok: true, data });
const REF = encodeKnowledgeRef({ kind: "memory", id: "memory-aaaa1", revision: "rev-aaaa1" });
const OTHER = encodeKnowledgeRef({ kind: "memory", id: "memory-aaaa2", revision: "rev-aaaa1" });
const memory = (ref: KnowledgeRef, title: string) => ({
  ref,
  id: ref.split("/").at(-1)!.split("?")[0],
  revision: "rev-aaaa1",
  title,
  content: title,
  corpus: "memory",
  memoryType: "preference",
  trust: { status: "active", epistemic: "verified" },
  sourceRefs: [],
  evidence: [],
  evidenceStatus: "verified",
  applicability: { scope: {} },
  time: { validFrom: null, validTo: null, recordedAt: "2026-01-01T00:00:00Z" },
  freshness: { state: "current" },
  rootEvidenceIds: [],
  relevance: { lanes: ["fts"] },
});
const skill = { skillId: "skill-aaaa1", title: "发布流程", scope: {}, revision: "rev-aaaa1", contentHash: "a".repeat(64), state: "draft", sourceRefs: [] };

type Call = { capability: string; input: Record<string, unknown> };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<string, (input: Record<string, unknown>) => Response | Promise<Response>>;
let paneWidth = 1000;
let preference: "full" | "reduced" = "full";
const observers = new Set<(entries: { contentRect: { width: number } }[]) => void>();
const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {}, finish() {} }));
let serial = 0;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly callback: (entries: { contentRect: { width: number } }[]) => void;
      constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
        this.callback = callback;
      }
      observe() {
        observers.add(this.callback);
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.callback);
      }
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  const original = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const rect = original.call(this);
    return this.classList.contains("hu-master-detail") ? ({ ...rect, width: paneWidth, height: 600 } as DOMRect) : rect;
  });
  Object.assign(HTMLElement.prototype, { animate });
  animate.mockClear();
  paneWidth = 1000;
  preference = "full";
  calls = [];
  handlers = {
    "memory.skills.list": () => ok({ skills: [skill] }),
    "memory.skills.read": () => ok({ ...skill, content: "## 适用场景", diagnostics: [] }),
    "knowledge.search": () => ok({ hits: [memory(REF, "偏好深色主题"), memory(OTHER, "周报用中文")], budget: { budgetExceeded: false }, route: { reason: "explicit_view", used: ["memory"] } }),
    "knowledge.read": (input) => ok(memory(input.ref as KnowledgeRef, input.ref === REF ? "偏好深色主题" : "周报用中文")),
    "memory.cleanup.list": () => ok([]),
    "knowledge.context.get": () => ok({ items: [] }),
  };
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability, input } = JSON.parse(String(init.body)) as Call;
    calls.push({ capability, input });
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input));
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  observers.clear();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const flush = () => act(() => delay(0));
async function waitFor(assert: () => void) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    assert();
  });
}
const setWidth = (width: number) => {
  paneWidth = width;
  return act(async () => observers.forEach((callback) => callback([{ contentRect: { width } }])));
};
const wrap = (node: ReactNode) => (
  <MotionProvider preference={preference}>
    <EngineProvider
      endpoint={{ baseUrl: "http://knowledge-detail.test", vaultId: "knowledge-detail-" + ++serial, host: { kind: "browser" as const, sessionId: "test-session", draftScopeId: "test-draft-scope", generation: "test-generation" } }}
    >
      {node}
    </EngineProvider>
  </MotionProvider>
);
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const pane = () => container.querySelector<HTMLElement>(".hu-master-detail")!;
const master = () => container.querySelector<HTMLElement>(".hu-master-detail-master")!;
const detail = () => container.querySelector<HTMLElement>(".hu-master-detail-detail")!;
const back = () => container.querySelector<HTMLButtonElement>(".hu-master-detail-back");
const rowOf = (text: string) => [...container.querySelectorAll<HTMLElement>("tr[data-row-index]")].find((row) => row.textContent?.includes(text))!;
const named = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.getAttribute("aria-label") === label || item.textContent?.trim() === label);

function Skills() {
  const [selected, select] = useState<string>();
  return <KnowledgeSkillsPanel writable selected={selected} select={select} />;
}
function Memory() {
  const [selection, select] = useState<KnowledgeRef>();
  return <KnowledgeMemoryPanel writable canReview={false} pendingCount={0} sourceAction={() => undefined} selection={selection} select={select} remember={() => undefined} open={() => undefined} />;
}
async function mountSkills() {
  await act(async () => root.render(wrap(<Skills />)));
  await waitFor(() => expect(rowOf("发布流程")).toBeTruthy());
}
async function mountMemory() {
  await act(async () => root.render(wrap(<Memory />)));
  await waitFor(() => expect(rowOf("偏好深色主题")).toBeTruthy());
}

test("U04 受邀 Web 不出现候选与审核入口，也不读取审核来源", async () => {
  await mountMemory();
  expect(container.textContent).not.toContain("审核队列");
  expect(calls.some((call) => call.capability === "memory.review" || call.input.reviewOnly || call.capability === "knowledge.sources.list")).toBe(false);
});

test("U04 Wiki 存在缺口时仍能显示记忆修订，不请求原文或展示候选", async () => {
  handlers["knowledge.search"] = ({ view }) => ok({
    route: { reason: view === "wiki" ? "wiki_stale" : "explicit_view", used: [view] },
    hits: view === "wiki" ? [] : [memory(REF, "已接纳的结论"), { ...memory(OTHER, "尚待审核"), trust: { status: "candidate" } }],
    coverage: view === "wiki" ? { state: "partial", reason: "pending_sources" } : { state: "complete" },
    index: { partial: false },
    budget: { budgetExceeded: false },
  });
  await act(async () => root.render(wrap(<KnowledgeSearch initialQuery="结论" open={vi.fn()} />)));
  await waitFor(() => expect(container.textContent).toContain("已接纳的结论"));
  expect(container.textContent).toContain("Wiki 待更新");
  expect(container.textContent).toContain("rev-aaaa1");
  expect(container.textContent).not.toContain("尚待审核");
  expect(new Set(calls.filter(({ capability }) => capability === "knowledge.search").map(({ input }) => input.view))).toEqual(new Set(["wiki", "memory"]));
  expect(calls.some(({ capability }) => capability === "knowledge.read")).toBe(false);
});

test("技能：宽屏列表与审核详情并排，旧抽屉实现已删除", async () => {
  await mountSkills();
  expect(pane().dataset["layout"]).toBe("split");
  expect(container.textContent).toContain("选择一项技能查看审核详情");
  await click(rowOf("发布流程"));
  await waitFor(() => expect(detail().textContent).toContain("发布流程"));
  expect(master().hasAttribute("inert")).toBe(false);
  expect(back()).toBeNull();
  expect(container.querySelector('button[aria-label="关闭技能详情"]')).not.toBeNull();
  expect(container.querySelector("aside, .notes-kn-drawer, .notes-kn-split")).toBeNull();
});

test("技能：窄屏推入，返回回到原来那一行并保留列表", async () => {
  await setWidth(500);
  await mountSkills();
  expect(pane().dataset["layout"]).toBe("stack");
  const row = rowOf("发布流程");
  await act(async () => row.focus());
  await click(row);
  await waitFor(() => expect(detail().textContent).toContain("发布流程"));
  expect(pane().dataset["detail"]).toBe("open");
  expect(master().hasAttribute("inert")).toBe(true);
  expect(back()?.textContent).toBe("返回技能列表");
  expect(container.querySelector('button[aria-label="关闭技能详情"]')).toBeNull();
  await click(back()!);
  await flush();
  expect(pane().dataset["detail"]).toBe("closed");
  expect(rowOf("发布流程")).toBe(row);
  expect(document.activeElement).toBe(row);
});

test("记忆：窄屏推入与返回，原行焦点还在；宽窄来回切换保持当前选中", async () => {
  await setWidth(500);
  await mountMemory();
  const row = rowOf("偏好深色主题");
  await act(async () => row.focus());
  await click(row);
  await waitFor(() => expect(detail().querySelector('[aria-label="记忆详情"]')).not.toBeNull());
  expect(pane().dataset["detail"]).toBe("open");
  expect(back()?.textContent).toBe("返回记忆列表");
  expect(container.querySelector('button[aria-label="关闭详情"]')).toBeNull();
  const section = detail().querySelector('[aria-label="记忆详情"]');
  await setWidth(1000);
  expect(pane().dataset["layout"]).toBe("split");
  expect(detail().querySelector('[aria-label="记忆详情"]')).toBe(section);
  expect(detail().contains(document.activeElement)).toBe(true);
  expect(container.querySelector('button[aria-label="关闭详情"]')).not.toBeNull();
  await setWidth(500);
  expect(pane().dataset["detail"]).toBe("open");
  await click(back()!);
  await flush();
  expect(pane().dataset["detail"]).toBe("closed");
  expect(rowOf("偏好深色主题")).toBe(row);
  expect(document.activeElement).toBe(row);
  expect(container.querySelector("aside, .notes-kn-drawer, .notes-kn-split")).toBeNull();
});

test("记忆：宽屏分栏下关闭按钮清空详情，选中另一条直接替换", async () => {
  await mountMemory();
  await click(rowOf("偏好深色主题"));
  await waitFor(() => expect(detail().textContent).toContain("偏好深色主题"));
  await click(rowOf("周报用中文"));
  await waitFor(() => expect(detail().textContent).toContain("周报用中文"));
  expect(detail().textContent).not.toContain("偏好深色主题");
  await click(container.querySelector('button[aria-label="关闭详情"]')!);
  await flush();
  expect(container.textContent).toContain("选择一条记忆查看详情");
});

test("减少动效：推入与返回没有位移动画", async () => {
  preference = "reduced";
  await setWidth(500);
  await mountMemory();
  await click(rowOf("偏好深色主题"));
  await waitFor(() => expect(pane().dataset["detail"]).toBe("open"));
  await click(back()!);
  await flush();
  expect(pane().dataset["detail"]).toBe("closed");
  expect(animate).not.toHaveBeenCalled();
});

const searchInputs = () => calls.filter((call) => call.capability === "knowledge.search").map((call) => call.input);

test("记忆筛选：范围在居中对话框里编辑，取消与 Esc 不生效，只有「应用」才改变查询", async () => {
  await mountMemory();
  const trigger = [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')].find((item) => item.textContent?.includes("范围"))!;
  expect(searchInputs().every((input) => !("scope" in input))).toBe(true);
  await click(trigger);
  const dialog = document.querySelector<HTMLDialogElement>("dialog[open]")!;
  expect(dialog.getAttribute("aria-label")).toBe("筛选：范围");
  expect(container.contains(dialog)).toBe(false);
  const project = dialog.querySelector<HTMLInputElement>("input")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(project, "huhu");
    project.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
  expect(searchInputs().every((input) => !("scope" in input))).toBe(true);
  await click(named("取消")!);
  await act(() => delay(0));
  expect(trigger.getAttribute("aria-pressed")).toBe("false");
  expect(searchInputs().every((input) => !("scope" in input))).toBe(true);

  await click(trigger);
  expect(document.querySelector<HTMLInputElement>("dialog[open] input")!.value).toBe("");
  const again = document.querySelector<HTMLInputElement>("dialog[open] input")!;
  await act(async () => {
    setValue.call(again, "huhu");
    again.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(named("应用")!);
  await waitFor(() => expect(searchInputs().at(-1)).toMatchObject({ scope: { projectId: "huhu" } }));
  expect(trigger.getAttribute("aria-pressed")).toBe("true");
});
