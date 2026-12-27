// @vitest-environment jsdom
import { BatchReview } from "../src/ui/KnowledgeMemoryTableReview.js";
import { encodeKnowledgeRef, type KnowledgeReadItem, type KnowledgeRef } from "@huhu/contracts";
import { MotionProvider, CrossfadeSwitch } from "@huhu/ui";
import { EngineProvider } from "@huhu/workbench";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as lifecycle from "../src/ui/KnowledgeLifecycle.js";
import { KnowledgeJobs } from "../src/ui/KnowledgeJobs.js";
import { KnowledgeCore, KnowledgeSearch } from "../src/ui/KnowledgeSearch.js";
import { KnowledgeWiki } from "../src/ui/KnowledgeWiki.js";
import { KnowledgeAgent } from "../src/ui/KnowledgeAgent.js";
import { SourceMemories } from "../src/ui/SourceMemories.js";
import { KnowledgeMemoryPanel } from "../src/ui/KnowledgeMemory.js";
import { RememberMemory } from "../src/ui/RememberMemory.js";
import { usePendingMemories } from "../src/ui/pending-memories.js";
import { KnowledgeSkillsPanel } from "../src/ui/KnowledgeSkills.js";

// The skill draft preview pulls in the whole rich editor; only the panes around it matter here.
vi.mock("@huhu/editor/rich", () => ({ CompactMarkdownView: () => null }));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
  contentKind: "memory",
  snippet: title,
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
const skill = {
  skillId: "skill-aaaa1",
  title: "发布流程",
  scope: {},
  revision: "rev-aaaa1",
  contentHash: "a".repeat(64),
  state: "draft",
  sourceRefs: [],
};

type Call = { capability: string; input: Record<string, unknown> };
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let socket: WebSocket;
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
      constructor() {
        socket = this as unknown as WebSocket;
      }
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
    "settings.get": () => ok({ dateTime: { zone: "Asia/Taipei" } }),
    "memory.skills.list": () => ok({ skills: [skill] }),
    "memory.skills.read": () => ok({ ...skill, content: "## 适用场景", diagnostics: [] }),
    "knowledge.search": () =>
      ok({
        hits: [memory(REF, "偏好深色主题"), memory(OTHER, "周报用中文")],
        budget: { budgetExceeded: false },
        route: { reason: "explicit_view", used: ["memory"] },
      }),
    "knowledge.read": (input) =>
      ok(memory(input.ref as KnowledgeRef, input.ref === REF ? "偏好深色主题" : "周报用中文")),
    "memory.cleanup.list": () => ok([]),
    "knowledge.context.get": () => ok({ items: [] }),
  };
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    if (!init.body) return Promise.resolve(Response.json([]));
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
const wrap = (node: ReactNode, desktop = false) => {
  const common = { baseUrl: "http://knowledge-detail.test", vaultId: "knowledge-detail-" + ++serial };
  return (
    <MotionProvider preference={preference}>
      <EngineProvider
        endpoint={
          desktop
            ? { ...common, host: { kind: "desktop", token: "fixture" } }
            : {
                ...common,
                host: {
                  kind: "browser",
                  sessionId: "test-session",
                  draftScopeId: "test-draft-scope",
                  generation: "test-generation",
                },
              }
        }
      >
        {node}
      </EngineProvider>
    </MotionProvider>
  );
};
const click = (element: Element) => act(async () => (element as HTMLElement).click());
const pane = () => container.querySelector<HTMLElement>(".hu-master-detail")!;
const master = () => container.querySelector<HTMLElement>(".hu-master-detail-master")!;
const detail = () => container.querySelector<HTMLElement>(".hu-master-detail-detail")!;
const back = () => container.querySelector<HTMLButtonElement>(".hu-master-detail-back");
const rowOf = (text: string) =>
  [...container.querySelectorAll<HTMLElement>("tr[data-row-index]")].find((row) => row.textContent?.includes(text))!;
const named = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.getAttribute("aria-label") === label || item.textContent?.trim() === label,
  );

function Skills() {
  const [selected, select] = useState<string>();
  return <KnowledgeSkillsPanel writable selected={selected} select={select} />;
}
function Memory({ review = false }: { review?: boolean } = {}) {
  const count = usePendingMemories(review);
  const [selection, select] = useState<KnowledgeRef>();
  return (
    <KnowledgeMemoryPanel
      writable
      canReview={review}
      pendingCount={count}
      sourceAction={() => undefined}
      selection={selection}
      select={select}
      remember={() => undefined}
      open={() => undefined}
    />
  );
}
async function mountSkills() {
  await act(async () => root.render(wrap(<Skills />)));
  await waitFor(() => expect(rowOf("发布流程")).toBeTruthy());
}
async function mountMemory() {
  await act(async () => root.render(wrap(<Memory />)));
  await waitFor(() => expect(rowOf("偏好深色主题")).toBeTruthy());
}

test("整理计划缺少凭据时禁止立即整理，记录给出模型设置提示", async () => {
  handlers["knowledge.jobs.plan"] = () =>
    ok({ plan: { planId: "plan-1", availability: { state: "blocked", reason: "credentials-unavailable" } } });
  handlers["knowledge.jobs.list"] = () => ok({ jobs: [] });
  await act(async () => root.render(wrap(<KnowledgeJobs writable />, true)));
  await waitFor(() => expect(named("整理记录")).toBeTruthy());
  expect(named("立即整理")?.disabled).toBe(true);
  await click(named("整理记录")!);
  await waitFor(() => expect(document.body.textContent).toContain("请检查知识模型设置和凭据"));
});

test("整理失败显示原因、跨日重试时刻和操作，隐藏内部批次与用量", async () => {
  const job = {
    planId: "plan-1",
    trigger: "manual",
    state: "retry",
    updatedAt: "2026-12-16T15:59:00Z",
    occurrenceId: "private-occurrence",
    batchId: "private-batch",
    maintenance: { reason: "schema", retryAt: "2026-12-16T16:09:00Z", changes: [], usage: { chargedTokens: 123 } },
  };
  handlers["knowledge.jobs.plan"] = () => ok({ plan: { planId: job.planId, availability: { state: "available" } } });
  handlers["knowledge.jobs.list"] = ({ stage }) => ok({ jobs: stage === "consolidate" ? [job] : [] });
  await act(async () => root.render(wrap(<KnowledgeJobs writable />, true)));
  await waitFor(() => expect(named("重试整理")?.disabled).toBe(false));
  await click(named("整理记录")!);
  await waitFor(() => expect(document.body.textContent).toContain("12月17日 00:09"));
  expect(document.body.textContent).toContain("整理等待重试");
  expect(document.body.textContent).toContain("模型返回格式无效");
  expect(document.body.textContent).not.toMatch(/技术详情|private-occurrence|private-batch|tokens/);
  expect(document.querySelector("details")).toBeNull();
});

test("历史查询按本库时区显示已存时刻，不改写原值", async () => {
  const set = vi.fn();
  await act(async () =>
    root.render(wrap(<lifecycle.TimeQueryField label="当时有效" value="2026-12-16T16:09:00Z" set={set} />)),
  );
  const part = (name: string) => container.querySelector(`[data-segment="${name}"]`)?.getAttribute("aria-valuenow");
  await waitFor(() => expect(part("day")).toBe("17"));
  expect(part("hour")).toBe("0");
  expect(part("minute")).toBe("9");
  expect(set).not.toHaveBeenCalled();
});

test("核心记忆保留证据与省略提示，去掉技术预算面板", async () => {
  handlers["knowledge.context.get"] = () => ok({ items: [memory(REF, "项目方向")], omittedCount: 2 });
  await act(async () => root.render(wrap(<KnowledgeCore writable={false} />)));
  await waitFor(() => expect(named("项目方向")).toBeTruthy());
  expect(container.textContent).toContain("条独立证据");
  expect(container.textContent).toContain("2 条在当前预算之外");
  expect(container.querySelector("details, progress")).toBeNull();
});

async function mountWiki(writable: boolean) {
  await act(async () =>
    root.render(
      wrap(
        <KnowledgeWiki
          writable={writable}
          selectedFile={null}
          pageId={null}
          select={vi.fn()}
          project=""
          setProject={vi.fn()}
          open={vi.fn()}
        />,
        writable,
      ),
    ),
  );
}

test("Wiki 构建记录保留来源和更新时间，不展示内部编号", async () => {
  const build = {
    occurrenceId: "private-wiki-run",
    state: "success",
    coverage: { state: "complete", gaps: [] },
    freshness: { checkedAt: "2026-12-16T16:09:00Z" },
    manifest: { expected: 3, processed: 3, failed: 0, skipped: 0 },
  };
  handlers["wiki.status"] = () => ok({ lastSuccessful: build, latestAttempt: build });
  handlers["wiki.pages"] = () => ok({ pages: [] });
  await mountWiki(false);
  await waitFor(() => expect(container.textContent).toContain("12月17日 00:09"));
  await click(named("构建状态")!);
  await waitFor(() => expect(container.textContent).toContain("期望来源"));
  expect(container.textContent).toContain("构建记录");
  expect(container.textContent).not.toMatch(/技术详情|private-wiki-run/);
  expect(container.querySelector("details")).toBeNull();
});

test("M09a Wiki 文件事件先于发布回执，构建完成后按自动化发生回读阶段和目录", async () => {
  const occurrenceId = "00000000-0000-4000-8000-00000000009a";
  const planId = "wiki-plan";
  const build = {
    occurrenceId,
    freshness: { checkedAt: "2026-12-16T16:09:00Z" },
    manifest: { expected: 3, processed: 3, failed: 0, skipped: 0 },
  };
  const running = { ...build, state: "running", coverage: { state: "unknown", gaps: [] } };
  const published = { ...build, state: "success", coverage: { state: "complete" } };
  const page = {
    id: "wiki-aaaa1",
    title: "铜湾",
    category: "entity",
    freshness: { state: "current" },
    gapCount: 0,
    conflictCount: 0,
  };
  let attempt: typeof running | typeof published | null = null;
  handlers["wiki.status"] = () =>
    ok({ latestAttempt: attempt, lastSuccessful: attempt === published ? published : null });
  handlers["wiki.pages"] = () => ok({ pages: attempt === published ? [page] : [] });
  handlers["wiki.compile"] = () => ok({ runId: occurrenceId, occurrenceId, state: "pending" });
  handlers["wiki.activity"] = () => ok(attempt && { occurrenceId, stage: "publish" });
  handlers["knowledge.jobs.plan"] = () => ok({ plan: { planId } });
  handlers["knowledge.jobs.list"] = () => ok({ jobs: [] });
  handlers["knowledge.jobs.read"] = () =>
    ok({ jobId: occurrenceId, state: attempt === published ? "committed" : "running" });
  const send = (seq: number, type: string, payload: object) =>
    act(async () => {
      const data = JSON.stringify({ seq, type, vaultId: "knowledge-detail-" + serial, payload });
      socket.onmessage?.(new MessageEvent("message", { data }));
    });
  const publish = () => container.querySelector('[aria-label="构建阶段"] li:last-child')?.textContent;
  await mountWiki(true);
  await waitFor(() => expect(container.textContent).toContain("尚未发布 Wiki"));
  await click(named("立即更新")!);
  await waitFor(() => expect(container.textContent).toContain("已安排 Wiki 构建。"));
  attempt = running;
  await send(1, "vault.fileChanged", { path: "铜湾.md", change: "created" });
  await waitFor(() => expect(publish()).toContain("Validate / Publish构建中"));
  expect(named("立即更新")?.disabled).toBe(true);

  const event = { kind: "automation-occurrence", sourcePlugin: "notes", op: "updated" };
  const statusReads = () => calls.filter(({ capability }) => capability === "wiki.status").length;
  const before = statusReads();
  await send(2, "entity.changed", { ...event, id: "other", planId: "extract-plan" });
  expect(statusReads()).toBe(before);
  attempt = published;
  await send(3, "entity.changed", { ...event, id: occurrenceId, planId });
  await waitFor(() => expect(publish()).toContain("Validate / Publish完成"));
  expect(named("立即更新")?.disabled).toBe(false);
  expect(named("铜湾")).toBeDefined();
  expect(calls.filter(({ capability }) => capability === "wiki.compile")).toHaveLength(1);
});

test("U04 受邀 Web 不出现候选与审核入口，也不读取审核来源", async () => {
  await act(async () => root.render(wrap(<Memory review />)));
  await waitFor(() => expect(rowOf("偏好深色主题")).toBeTruthy());
  expect(container.textContent).not.toContain("审核队列");
  expect(
    calls.some(
      (call) =>
        call.capability === "memory.review" || call.input.reviewOnly || call.capability === "knowledge.sources.list",
    ),
  ).toBe(false);
});

test("U04 Wiki 存在缺口时仍能显示记忆修订，不请求原文或展示候选", async () => {
  handlers["knowledge.search"] = () =>
    ok({
      route: { requested: "auto", reason: "memory_match", used: ["memory"] },
      hits: [memory(REF, "已接纳的结论"), { ...memory(OTHER, "尚待审核"), trust: { status: "candidate" } }],
      freshness: { state: "stale" },
      coverage: { state: "partial", reason: "pending_sources", gaps: [] },
      index: { partial: false },
      budget: { budgetExceeded: false },
    });
  await act(async () => root.render(wrap(<KnowledgeSearch initialQuery="结论" open={vi.fn()} />)));
  await waitFor(() => expect(container.textContent).toContain("已接纳的结论"));
  expect(container.textContent).toContain("Wiki 待更新");
  expect(container.textContent).not.toContain("rev-aaaa1");
  expect(container.textContent).toContain("命中已接纳记忆");
  expect(container.textContent).not.toContain("尚待审核");
  expect(searchInputs()).toEqual([{ query: "结论", view: "auto", freshness: "required" }]);
  expect(container.textContent).toContain("仍有来源待处理");
  expect(calls.some(({ capability }) => capability === "knowledge.read")).toBe(false);
  await click(named("已接纳的结论")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")?.textContent).toContain("rev-aaaa1"));
  expect(reads()).toMatchObject([{ ref: REF }]);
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
  const trigger = [...container.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="dialog"]')].find((item) =>
    item.textContent?.includes("范围"),
  )!;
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

const wikiRef = encodeKnowledgeRef({ kind: "wiki", id: "wiki-aaaa1", revision: "rev-bbbb1" });
const sourceRef = encodeKnowledgeRef({ kind: "source", id: "note-aaaa1", revision: "rev-cccc1" });
const pageInfo = {
  index: { partial: false, relaxed: false },
  coverage: { state: "complete" },
  freshness: { state: "current" },
  budget: { budgetExceeded: false },
};
const tab = (label: string) =>
  [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((item) =>
    item.textContent?.trim().startsWith(label),
  )!;
const reads = () => calls.filter(({ capability }) => capability === "knowledge.read").map(({ input }) => input);
const mixed = { requested: "auto", reason: "mixed_match", used: ["wiki", "memory"] };
const wikiHit = {
  ...memory(wikiRef, "港口页面"),
  corpus: "wiki",
  contentKind: "wiki",
  revision: "rev-bbbb1",
  sourceRefs: [sourceRef],
};

test("W04 一次联合查询保留服务端跨类别顺序和证据，翻页沿用同一游标链", async () => {
  handlers["knowledge.search"] = ({ cursor }) =>
    ok({
      ...pageInfo,
      route: mixed,
      dropped: 23,
      hits: cursor ? [memory(OTHER, "下一页的记忆")] : [memory(REF, "优先决策"), wikiHit],
      ...(!cursor && { nextCursor: "both-2" }),
    });
  handlers["knowledge.read"] = ({ ref }) =>
    ok(ref === wikiRef ? wikiHit : { ...memory(sourceRef, "港口原句"), corpus: "raw", sourceRefs: [sourceRef] });
  await act(async () => root.render(wrap(<KnowledgeSearch initialQuery="港口" open={vi.fn()} />)));
  const titles = () =>
    [...container.querySelectorAll(".notes-knowledge-search-results h3")].map((title) => title.textContent?.trim());
  await waitFor(() => expect(titles()).toEqual(["优先决策", "港口页面"]));
  expect(searchInputs()).toHaveLength(1);
  expect(container.textContent).toContain("命中 Wiki 与记忆");
  expect(container.textContent).not.toContain("23 条");
  expect(reads()).toEqual([]);
  await click(named("港口页面")!);
  await waitFor(() => expect(named("打开证据 1")).toBeTruthy());
  await click(named("打开证据 1")!);
  await waitFor(() => expect(document.querySelector("dialog")?.textContent).toContain("港口原句"));
  expect(reads()).toMatchObject([
    { ref: wikiRef, freshness: "required" },
    { ref: sourceRef, freshness: "required" },
  ]);
  await click(named("返回上一条")!);
  await waitFor(() => expect(named("打开证据 1")).toBeTruthy());
  await click(named("关闭")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
  await click(named("下一页")!);
  await waitFor(() => expect(titles()).toEqual(["下一页的记忆"]));
  expect(searchInputs()).toEqual([
    { query: "港口", view: "auto", freshness: "required" },
    { query: "港口", view: "auto", freshness: "required", cursor: "both-2" },
  ]);
  expect(container.textContent).toContain("命中 Wiki 与记忆");
  await click(named("返回第一页")!);
  await waitFor(() => expect(titles()).toEqual(["优先决策", "港口页面"]));
  expect(calls.some(({ capability }) => capability === "knowledge.cite")).toBe(false);
});

test("W04 只有原件时给出缺口，选择原文且提交后才重新检索", async () => {
  handlers["knowledge.search"] = ({ view }) =>
    ok(
      view === "raw"
        ? {
            ...pageInfo,
            hits: [{ ...memory(sourceRef, "原始资料"), corpus: "raw", contentKind: "source" }],
            route: { requested: view, reason: "explicit_view", used: ["raw"] },
          }
        : {
            ...pageInfo,
            hits: [],
            coverage: { state: "partial", reason: "no_manifest", gaps: [] },
            route: { requested: view, reason: "no_match", used: [] },
            freshness: { state: "missing" },
          },
    );
  await act(async () => root.render(wrap(<KnowledgeSearch initialQuery="项目.md" open={vi.fn()} />)));
  await waitFor(() => expect(container.textContent).toContain("尚未生成 Wiki"));
  await click(tab("原文"));
  expect(searchInputs().map(({ view }) => view)).toEqual(["auto"]);
  await click(named("检索")!);
  await waitFor(() => expect(container.textContent).toContain("原始资料"));
  expect(searchInputs().map(({ view }) => view)).toEqual(["auto", "raw"]);
  expect(reads()).toEqual([]);
});

test("W04 历史命中只按原引用读旧版，失效游标不会改查其他视图", async () => {
  const validAt = "2025-01-01T00:00:00Z";
  const knownAt = "2026-01-01T00:00:00Z";
  vi.spyOn(lifecycle, "TimeQueryField").mockImplementation(({ label, set }) => (
    <button type="button" onClick={() => set(label === "当时有效" ? validAt : knownAt)}>
      {label}
    </button>
  ));
  handlers["knowledge.search"] = ({ cursor }) =>
    cursor
      ? Response.json({ ok: false, error: { code: "INVALID_INPUT", message: "分页游标已失效" } })
      : ok({
          ...pageInfo,
          route: { requested: "auto", reason: "memory_match", used: ["memory"] },
          hits: [{ ...memory(REF, "旧版结论"), historical: true }],
          nextCursor: "expired",
        });
  handlers["knowledge.read"] = () => ok({ ...memory(REF, "旧版结论"), historical: true, path: "当前页.md" });
  await act(async () => root.render(wrap(<KnowledgeSearch open={vi.fn()} />)));
  const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "旧版");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(named("历史时点")!);
  await click(named("当时有效")!);
  await click(named("记录时间")!);
  await click(named("应用")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
  expect(searchInputs()).toEqual([]);
  await click(named("检索")!);
  await waitFor(() => expect(named("旧版结论")).toBeTruthy());
  await click(named("旧版结论")!);
  await waitFor(() => expect(document.querySelector("dialog")?.textContent).toContain("历史修订 · 只读"));
  expect(reads()).toMatchObject([{ ref: REF, freshness: "allow_stale" }]);
  expect(named("打开源文件")).toBeUndefined();
  await click(named("关闭")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
  await click(named("下一页")!);
  await waitFor(() => expect(container.textContent).toContain("分页游标已失效"));
  expect(container.textContent).not.toContain("旧版结论");
  const timeQuery = { query: "旧版", view: "auto", validAt, knownAt, freshness: "required" };
  expect(searchInputs()).toEqual([timeQuery, { ...timeQuery, cursor: "expired" }]);
  await click(named("返回第一页")!);
  await waitFor(() => expect(named("旧版结论")).toBeTruthy());
});

test("U04 记忆末页改类型时回到第一页", async () => {
  handlers["knowledge.search"] = ({ cursor }) =>
    ok({
      ...pageInfo,
      hits: cursor ? [{ ...memory(OTHER, "另一页"), memoryType: "fact" }] : [memory(REF, "偏好深色主题")],
      ...(!cursor && { nextCursor: "page-2" }),
    });
  await mountMemory();
  await click(named("下一页")!);
  await waitFor(() => expect(rowOf("另一页")).toBeTruthy());
  const type = container.querySelector<HTMLSelectElement>('select[aria-label="类型"]')!;
  await act(async () => {
    type.value = "preference";
    type.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitFor(() => expect(rowOf("偏好深色主题")).toBeTruthy());
  expect(named("返回第一页")).toBeUndefined();
});

test("U04 全部候选超限时不显示空队列", async () => {
  handlers["knowledge.sources.list"] = () => ok({ sources: [] });
  handlers["knowledge.search"] = ({ reviewOnly }) =>
    ok({ ...pageInfo, hits: [], budget: { budgetExceeded: !!reviewOnly } });
  await act(async () => root.render(wrap(<Memory review />, true)));
  await waitFor(() => expect(tab("审核队列")?.textContent).toContain("未计完"));
  await click(tab("审核队列"));
  await waitFor(() => expect(container.textContent).toContain("待审核记忆超出本次读取上限"));
  expect(container.textContent).not.toContain("没有待审核记忆");
});

test("U04 审核来源超过五百条时仍能看到末页机器", async () => {
  handlers["knowledge.sources.list"] = ({ cursor }) => {
    const page = Number(cursor ?? 0);
    return ok({
      sources: Array.from({ length: page === 25 ? 1 : 20 }, (_, i) => ({
        sourceId: "source-" + (20 * page + i),
        locator: { kind: "session", session: { machine: page === 25 ? "最后一台" : "第一台", provider: "local" } },
      })),
      ...(page < 25 && { nextCursor: String(page + 1) }),
    });
  };
  await act(async () => root.render(wrap(<Memory review />, true)));
  await waitFor(() => expect(tab("审核队列")).toBeTruthy());
  await click(tab("审核队列"));
  await waitFor(() =>
    expect(container.querySelector('select[aria-label="来源机器"]')?.textContent).toContain("最后一台"),
  );
});

test("W04 桌面徽标和队列共用待审筛选，跨过第 20 项后仍能打开候选并返回", async () => {
  const candidates = Array.from({ length: 21 }, (_, i) => {
    const ref = encodeKnowledgeRef({ kind: "memory", id: "mem-review" + i, revision: "r1" });
    return {
      ...memory(ref, "候选短标题"),
      snippet: "待核对第 " + (i + 1) + " 条",
      trust: { status: "candidate", epistemic: "inferred" },
    };
  });
  handlers["knowledge.sources.list"] = () => ok({ sources: [] });
  handlers["knowledge.search"] = ({ reviewOnly, cursor }) =>
    ok({
      ...pageInfo,
      hits: !reviewOnly ? [memory(REF, "现行记忆")] : cursor ? candidates.slice(20) : candidates.slice(0, 20),
      ...(reviewOnly && !cursor ? { nextCursor: "review-2" } : {}),
    });
  handlers["knowledge.read"] = () => ok(candidates[20]);
  await act(async () => root.render(wrap(<Memory review />, true)));
  await waitFor(() => expect(tab("审核队列")?.textContent).toContain("20+"));
  expect(container.textContent).not.toContain("待核对第");
  await click(tab("审核队列"));
  await waitFor(() => expect(rowOf("待核对第 1 条")).toBeTruthy());
  await click(named("下一页")!);
  await waitFor(() => expect(rowOf("待核对第 21 条")).toBeTruthy());
  await click(rowOf("待核对第 21 条"));
  await waitFor(() => expect(detail().querySelector('[aria-label="候选详情"]')).toBeTruthy());
  expect(reads()[0]?.ref).toBe(candidates[20]!.ref);
  await click(named("返回第一页")!);
  await waitFor(() => expect(rowOf("待核对第 1 条")).toBeTruthy());
  expect(detail().querySelector('[aria-label="候选详情"]')).toBeNull();
  const review = { view: "memory", query: "*", reviewOnly: true, limit: 20 };
  expect(searchInputs().filter(({ reviewOnly }) => reviewOnly)).toEqual([review, { ...review, cursor: "review-2" }]);
});

test("W04 来源侧栏只反查原路径，显示片段并按选中的修订打开", async () => {
  const open = vi.fn();
  handlers["knowledge.search"] = ({ cursor }) =>
    ok({
      ...pageInfo,
      hits: cursor ? [{ ...memory(OTHER, "短标题"), snippet: "发布准备检查" }] : [memory(REF, "第一条")],
      ...(!cursor && { nextCursor: "source-2" }),
    });
  await act(async () => root.render(wrap(<SourceMemories path="测试.md" open={open} />)));
  await waitFor(() => expect(named("下一页")).toBeTruthy());
  await click(named("下一页")!);
  await waitFor(() => expect(named("发布准备检查")).toBeTruthy());
  await click(named("发布准备检查")!);
  expect(open).toHaveBeenCalledWith(OTHER);
  expect(searchInputs()).toEqual([
    { view: "memory", query: "*", sourcePath: "测试.md", limit: 20 },
    { view: "memory", query: "*", sourcePath: "测试.md", limit: 20, cursor: "source-2" },
  ]);
  await click(named("返回第一页")!);
  await waitFor(() => expect(named("第一条")).toBeTruthy());
});

test("W04 智能体试运行默认联合检索，用户选择条目后才读取，不登记引用", async () => {
  handlers["gateway.get"] = () => ok({ mcp: { enabled: false }, toolAccess: { state: "ready" }, tokens: 0 });
  handlers["capabilities.list"] = () => ok([]);
  handlers["knowledge.search"] = () => ok({ ...pageInfo, route: mixed, hits: [wikiHit, memory(REF, "独立结论")] });
  await act(async () => root.render(wrap(<KnowledgeAgent writable={false} />)));
  const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "港口");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(named("试运行")!);
  await waitFor(() => expect(named("独立结论")).toBeTruthy());
  expect(searchInputs()).toEqual([{ query: "港口", view: "auto", limit: 5 }]);
  expect(reads()).toEqual([]);
  await click(named("独立结论")!);
  await waitFor(() => expect(reads()).toMatchObject([{ ref: REF, freshness: "required" }]));
  expect(calls.some(({ capability }) => capability === "knowledge.cite")).toBe(false);
});

test("记住独立表单只保存一次，收到真实记忆引用才通知列表，不预读审核或来源", async () => {
  preference = "reduced";
  const saved = vi.fn();
  const close = vi.fn();
  handlers["memory.remember"] = () => ok({ ref: REF });
  await act(async () =>
    root.render(wrap(<RememberMemory draft={{ text: "独立表单的普通记录" }} close={close} saved={saved} />, true)),
  );
  await waitFor(() => expect(named("写入记忆")).toBeTruthy());
  expect(calls.some((c) => c.capability === "memory.remember")).toBe(false);
  await click(named("写入记忆")!);
  await waitFor(() => expect(saved).toHaveBeenCalledExactlyOnceWith(REF));
  expect(close).not.toHaveBeenCalled();
  expect(calls.filter((c) => c.capability === "memory.remember").map((c) => c.input)).toEqual([
    {
      statement: "独立表单的普通记录",
      type: "decision",
      scope: {},
      sourceRefs: [],
      validFrom: null,
      validTo: null,
      core: false,
    },
  ]);
  expect(
    calls.some((c) => ["knowledge.sources.list", "knowledge.read", "knowledge.search"].includes(c.capability)),
  ).toBe(false);
});

test("记住等待来源时卸载，迟到的旧引用不能再发写入", async () => {
  preference = "reduced";
  const lookup = Promise.withResolvers<Response>();
  const saved = vi.fn();
  handlers["knowledge.search"] = () => lookup.promise;
  handlers["memory.remember"] = () => ok({ ref: OTHER });
  await act(async () =>
    root.render(
      wrap(<RememberMemory draft={{ text: "撤销前", sourcePath: "测试.md" }} close={vi.fn()} saved={saved} />, true),
    ),
  );
  await waitFor(() => expect(named("写入记忆")).toBeTruthy());
  await click(named("写入记忆")!);
  await waitFor(() => expect(searchInputs()).toEqual([{ query: "测试.md", view: "raw", limit: 1 }]));
  await act(async () => root.render(null));
  await act(async () => {
    lookup.resolve(ok({ ...pageInfo, hits: [{ path: "测试.md", ref: REF }] }));
    await lookup.promise;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(calls.filter(({ capability }) => capability === "memory.remember")).toEqual([]);
  expect(saved).not.toHaveBeenCalled();
});

const typeFilter = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const tickFilter = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

test("记忆快速筛选只发最后一个已停顿词，等待时旧行与旧游标均不可操作", async () => {
  handlers["knowledge.search"] = ({ query }) =>
    ok({
      ...pageInfo,
      hits: [memory(REF, query === "*" ? "偏好深色主题" : String(query))],
      ...(query === "*" && { nextCursor: "old-cursor" }),
    });
  await mountMemory();
  expect(named("下一页")).toBeTruthy();
  const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await typeFilter(input, "新");
    await tickFilter(0);
    expect(rowOf("偏好深色主题")).toBeUndefined();
    expect(named("下一页")).toBeUndefined();
    await typeFilter(input, "新目");
    await tickFilter(25);
    await typeFilter(input, "新目标");
    await tickFilter(0);
    expect(input.value).toBe("新目标");
    expect(searchInputs().filter((v) => v.query !== "*")).toEqual([]);
    await tickFilter(400);
    expect(searchInputs().filter((v) => v.query !== "*")).toEqual([{ view: "memory", limit: 20, query: "新目标" }]);
    // The query observer schedules its settled notification on the current fake clock.
    // Deliver it before restoring real timers, which would discard that pending callback.
    await tickFilter(1);
    expect(rowOf("新目标")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
  await waitFor(() => expect(rowOf("新目标")).toBeTruthy());
  expect(named("下一页")).toBeUndefined();
});

test("离开未停顿的记忆输入不会后台搜索，审核与普通列表分别恢复自己的筛选", async () => {
  handlers["knowledge.sources.list"] = () => ok({ sources: [] });
  handlers["knowledge.search"] = ({ reviewOnly, query }) =>
    ok({
      ...pageInfo,
      hits: [
        reviewOnly
          ? { ...memory(OTHER, String(query)), trust: { status: "candidate", epistemic: "inferred" } }
          : memory(REF, query === "*" ? "现行记忆" : String(query)),
      ],
    });
  await act(async () => root.render(wrap(<Memory review />, true)));
  await waitFor(() => expect(rowOf("现行记忆")).toBeTruthy());
  const field = () => container.querySelector<HTMLInputElement>('input[type="search"]')!;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await typeFilter(field(), "只查列表");
    await tickFilter(0);
    await click(tab("审核队列"));
    await tickFilter(0);
    expect(field().value).toBe("");
    await typeFilter(field(), "只查审核");
    await tickFilter(400);
    expect(searchInputs().filter((v) => v.query === "只查列表")).toEqual([]);
    expect(searchInputs().filter((v) => v.query === "只查审核")).toEqual([
      { view: "memory", limit: 20, reviewOnly: true, query: "只查审核" },
    ]);
    await click(tab("记忆"));
    await tickFilter(0);
    expect(field().value).toBe("只查列表");
    expect(searchInputs().filter((v) => v.query === "只查列表")).toEqual([]);
    await tickFilter(400);
    expect(searchInputs().filter((v) => v.query === "只查列表")).toEqual([
      { view: "memory", limit: 20, query: "只查列表" },
    ]);
  } finally {
    vi.useRealTimers();
  }
});

test("Wiki 旧页先说明已过时，只在明确要求后读取该修订和引用，不进入编辑或写入", async () => {
  const date = "2026-12-16T16:09:00Z";
  const page = {
    id: "wiki-aaaa1",
    ref: wikiRef,
    title: "合成修订页",
    path: "notes/synthetic-wiki.md",
    category: "topic",
    freshness: { state: "stale", checkedAt: date },
    revision: "rev-bbbb1",
    sourceRefs: [sourceRef],
    generatedAt: date,
    conflictCount: 0,
    gapCount: 0,
  };
  const open = vi.fn();
  handlers["wiki.pages"] = () => ok({ pages: [page] });
  handlers["knowledge.read"] = (input) => {
    if (input.ref === wikiRef) {
      return ok({
        ...wikiHit,
        title: page.title,
        content: "## 历史记录\n只读快照",
        coverage: { state: "complete" },
        freshness: page.freshness,
        historical: true,
      });
    }
    if (input.ref === sourceRef) {
      return ok({
        ref: sourceRef,
        title: "合成引用",
        content: "合成来源修订正文",
        contentKind: "source",
        sourceRefs: [],
        freshness: page.freshness,
        historical: true,
      });
    }
    throw new Error("unexpected synthetic Wiki read");
  };
  await act(async () =>
    root.render(
      wrap(
        <KnowledgeWiki
          writable={false}
          selectedFile={null}
          pageId={page.id}
          select={vi.fn()}
          project=""
          setProject={vi.fn()}
          open={open}
        />,
      ),
    ),
  );
  await waitFor(() => expect(named("查看历史修订")).toBeDefined());
  expect(reads()).toEqual([]);
  expect(named("打开笔记编辑")).toBeUndefined();
  await click(named("查看历史修订")!);
  await waitFor(() => expect(named("打开来源 1")).toBeDefined());
  expect(container.textContent).toContain("历史修订 · 只读");
  expect(reads()).toEqual([{ ref: wikiRef, freshness: "allow_stale" }]);
  await click(named("打开来源 1")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")?.textContent).toContain("合成来源修订正文"));
  expect(reads()).toEqual([
    { ref: wikiRef, freshness: "allow_stale" },
    { ref: sourceRef, freshness: "allow_stale" },
  ]);
  expect(named("在来源笔记中定位")).toBeUndefined();
  await click(named("关闭来源")!);
  await waitFor(() => expect(document.querySelector("dialog[open]")).toBeNull());
  expect(open).not.toHaveBeenCalled();
  expect(calls.some(({ capability }) => capability === "wiki.restore" || capability === "knowledge.jobs.queue")).toBe(
    false,
  );
});

test("离开整个记忆页后暂停审核来源翻页，返回时只接纳新一轮授权读取", async () => {
  const old = Promise.withResolvers<Response>();
  let reads = 0;
  handlers["knowledge.sources.list"] = ({ cursor }) => {
    if (cursor) return ok({ sources: [] });
    if (++reads === 1) return old.promise;
    return ok({
      sources: [
        { sourceId: "current", locator: { kind: "session", session: { machine: "新机器", provider: "native" } } },
      ],
    });
  };
  function Pages() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button onClick={() => setOpen(!open)}>切换文档</button>
        <CrossfadeSwitch
          activeKey={open ? "memory" : "file"}
          panes={[
            { key: "memory", node: <Memory review /> },
            { key: "file", node: <p>普通文档</p> },
          ]}
        />
      </>
    );
  }
  await act(async () => root.render(wrap(<Pages />, true)));
  await waitFor(() => expect(tab("审核队列")).toBeTruthy());
  await click(tab("审核队列"));
  await waitFor(() => expect(reads).toBe(1));
  await click(named("切换文档")!);
  await act(async () => {
    old.resolve(ok({ sources: [], nextCursor: "old-source" }));
    await old.promise;
  });
  await flush();
  expect(calls.some((c) => c.input.cursor === "old-source")).toBe(false);
  await click(named("切换文档")!);
  await waitFor(() =>
    expect(container.querySelector('select[aria-label="来源机器"]')?.textContent).toContain("新机器"),
  );
  expect(reads).toBe(2);
});

test.each(["knowledge.read", "memory.review"])("批量审阅在 %s 未决时关闭，旧结果不再触发后续读写", async (delayed) => {
  const rows = [REF, OTHER].map((ref) => ({
    ...memory(ref, "候选"),
    trust: { status: "candidate", epistemic: "inferred" },
  })) as unknown as KnowledgeReadItem[];
  const receipt = Promise.withResolvers<Response>();
  const completed = vi.fn();
  handlers["knowledge.read"] = () => ok(rows[0]);
  handlers["memory.review"] = () => ok({});
  handlers[delayed] = () => receipt.promise;
  const close = vi.fn();
  let revoke!: () => void;
  function Review() {
    const [open, setOpen] = useState(true);
    revoke = () => setOpen(false);
    if (!open && delayed === "memory.review") return null;
    return (
      <BatchReview
        presentation={{ open, onClosed: vi.fn() }}
        action="accept"
        rows={rows}
        close={close}
        completed={completed}
      />
    );
  }
  const fixture = wrap(<Review />, true);
  await act(async () => root.render(fixture));
  await waitFor(() => expect(named("确认接纳")).toBeTruthy());
  await click(named("确认接纳")!);
  await waitFor(() => expect(calls.some((c) => c.capability === delayed)).toBe(true));
  await act(async () => revoke());
  await act(async () => {
    receipt.resolve(ok(delayed === "knowledge.read" ? rows[0] : {}));
    await delay(0);
  });
  expect(
    calls.filter((c) => c.capability === "knowledge.read" || c.capability === "memory.review").map((c) => c.capability),
  ).toEqual(delayed === "knowledge.read" ? ["knowledge.read"] : ["knowledge.read", "memory.review"]);
  expect(close).not.toHaveBeenCalled();
  expect(completed).not.toHaveBeenCalled();
});
