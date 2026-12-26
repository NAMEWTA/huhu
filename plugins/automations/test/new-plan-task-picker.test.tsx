// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "@huhu/ui";
import { EngineProvider, useQueryClient } from "@huhu/workbench";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { NewPlanDialog } from "../src/ui/NewPlanDialog.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
class Socket {
  onclose?: () => void;
  close() {
    this.onclose?.();
  }
}
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const tick = (ms = 20) => act(() => vi.advanceTimersByTimeAsync(ms));
const choice = (id: string, title: string) => ({ id, title, status: "open", readOnly: false });
const first = choice("first-task", "首项任务");
const second = choice("second-task", "后页任务");
const stale = choice("stale-task", "旧搜索迟到项");
const fresh = choice("fresh-task", "新搜索结果");
const different = choice("other-task", "另一资料库任务");
let transportSequence = 0;

test("新建计划使用真实远程查询的有界页，选中跨页保留、搜索取消迟到响应、切库不沿用选择", async () => {
  const calls: {
    capability: string;
    query: string;
    cursor?: string;
    limit?: number;
    signal?: AbortSignal | null;
    vault: string;
  }[] = [];
  let cache!: ReturnType<typeof useQueryClient>;
  function CaptureCache() {
    cache = useQueryClient();
    return null;
  }
  let firstLost = false;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const make = (vault: string) =>
    new EngineClient(
      {
        baseUrl: "http://fixture.test",
        vaultId: vault,
        host: { kind: "browser", sessionId: "task-picker-" + vault, generation: "1", draftScopeId: vault },
      },
      async (_url, init) => {
        const { capability, input } = JSON.parse(String(init?.body));
        const query = typeof input?.query === "string" ? input.query : "";
        calls.push({
          capability,
          query,
          cursor: input?.cursor,
          limit: input?.limit,
          signal: init?.signal ?? null,
          vault,
        });
        let data: unknown;
        if (capability === "vault.info") data = { readOnly: false, name: vault };
        else if (capability === "settings.get") data = { dateTime: { zone: "UTC" } };
        else if (capability === "tasks.list")
          data = Array.from({ length: 60 }, (_, i) => choice("legacy-" + i, "旧全量 " + i));
        else if (capability === "tasks.read") {
          if (firstLost && input.id === first.id)
            return new Response(
              JSON.stringify({
                ok: false,
                error: { code: "NOT_FOUND", message: "原任务不可用", retryable: false },
              }),
              { headers: { "x-huhu-event-epoch": "fixture", "x-huhu-event-seq": String(++transportSequence) } },
            );
          data = [first, second, stale, fresh, different].find((task) => task.id === input.id);
        } else if (capability === "tasks.picker") {
          if (query === "旧") await held; // deliberately returns after the real AbortSignal
          data =
            vault === "other"
              ? { choices: [different], nextCursor: null }
              : query === "旧"
                ? { choices: [stale], nextCursor: null }
                : query === "新"
                  ? { choices: [fresh], nextCursor: null }
                  : input.cursor
                    ? { choices: [second], nextCursor: null }
                    : { choices: [first], nextCursor: "after-first" };
        } else data = null;
        return new Response(JSON.stringify({ ok: true, data }), {
          headers: {
            "x-huhu-event-epoch": "fixture",
            "x-huhu-event-seq": String(++transportSequence),
          },
        });
      },
    );
  const client = make("first"),
    other = make("other");
  const mount = (engine: EngineClient) =>
    act(async () =>
      root.render(
        <EngineProvider client={engine}>
          <CaptureCache />
          <MotionProvider preference="reduced">
            <NewPlanDialog
              close={() => {}}
              saved={() => {}}
              registerLeaveGuard={undefined}
              actions={[
                {
                  actionId: "fixture.task-picker",
                  pluginId: "tasks",
                  version: "1",
                  title: "普通任务计划",
                  description: "",
                  triggers: ["cron"],
                  fields: [
                    {
                      path: "trigger.kind",
                      kind: "enum",
                      label: "触发方式",
                      required: true,
                      nullable: false,
                      choices: [{ value: "cron", label: "Cron" }],
                    },
                    { path: "trigger.expression", kind: "text", label: "表达式", required: true, nullable: false },
                  ],
                  selectors: [{ selectorId: "task", kind: "task", label: "目标任务" }],
                  targetSelectorId: "task",
                  missed: { allowed: [{ kind: "skip" }], default: { kind: "skip" } },
                  externalUse: "write",
                  workbenchUse: "desktop",
                  operations: ["update"],
                  userCreationAllowed: true,
                },
              ]}
            />
          </MotionProvider>
        </EngineProvider>,
      ),
    );
  await mount(client);
  await tick();
  const select = () => document.querySelector<HTMLSelectElement>('[data-plan-field="target"] select')!;
  expect(Array.from(select().options).map((o) => o.value)).toEqual(["", "first-task"]);
  expect(calls.filter((c) => c.capability === "tasks.list")).toHaveLength(0);
  expect(calls.filter((c) => c.capability === "tasks.picker").map((c) => c.limit)).toEqual([25]);
  await act(() => {
    select().value = first.id;
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
  await tick();
  const next = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "下一页任务")!;
  await act(() => next.click());
  await tick();
  expect(select().value).toBe(first.id);
  expect(Array.from(select().options).map((o) => o.value)).toEqual(["", first.id, second.id]);
  expect(calls.some((c) => c.capability === "tasks.picker" && c.cursor === "after-first")).toBe(true);

  const search = (value: string) =>
    act(() => {
      const input = document.querySelector<HTMLInputElement>('input[aria-label="搜索目标任务标题"]')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  await search("旧");
  await tick(100);
  expect(calls.some((c) => c.query === "旧")).toBe(false);
  await tick(170);
  const prior = calls.find((c) => c.capability === "tasks.picker" && c.query === "旧")!;
  expect(prior.signal?.aborted).toBe(false);
  await search("新");
  await tick();
  expect(prior.signal?.aborted).toBe(true);
  await tick(250);
  expect(calls.filter((c) => c.capability === "tasks.picker" && c.query === "新")).toHaveLength(1);
  // The settled query starts after the debounce render. Flush its separate observer notification.
  await tick();
  expect(Array.from(select().options).map((o) => o.value)).toEqual(["", first.id, fresh.id]);
  await act(async () => release());
  await tick();
  expect(Array.from(select().options).map((o) => o.value)).toEqual(["", first.id, fresh.id]);
  expect(select().value).toBe(first.id);
  expect(calls.filter((c) => c.capability === "tasks.list")).toHaveLength(0);

  firstLost = true;
  await act(async () => {
    await cache.invalidateQueries({ queryKey: ["first", "tasks.read"] });
  });
  await tick();
  expect(select().selectedOptions[0]?.textContent).toBe("原任务不可用");
  const preview = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent === "预览计划",
  )!;
  await act(() => preview.click());
  expect(select().getAttribute("aria-invalid")).toBe("true");

  await mount(other);
  await tick();
  expect(select().value).toBe("");
  expect(Array.from(select().options).map((o) => o.value)).toEqual(["", different.id]);
  expect(calls.filter((c) => c.vault === "other" && c.capability === "tasks.picker")).toMatchObject([
    { query: "", cursor: undefined, limit: 25 },
  ]);
});
