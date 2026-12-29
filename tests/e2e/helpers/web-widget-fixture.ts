import { chromium, expect, test as base, type Browser, type Page } from "@playwright/test";
import type { TaskDto } from "../../../packages/contracts/src/index.js";
import { call } from "../knowledge/session-slow-bridge.js";
import { withFixtureCleanup, withFixtureDeadline } from "./candidate-desktop.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "./public-workbench.js";

type Desktop = { page: Page; env: Record<string, string>; close(): Promise<void> };

type WebFixture<Candidate> = { desktop: Candidate; web: Page; origin: string; join: () => Promise<void> };

export function webFixtureTest<Candidate extends Desktop>(
  launch: (identityAttachment: string, plugins: Readonly<Record<string, boolean>>) => Promise<Candidate>,
) {
  return base.extend<{
    openWebFixture: (
      identityAttachment: string,
      plugins?: Readonly<Record<string, boolean>>,
    ) => Promise<WebFixture<Candidate>>;
  }>({
    openWebFixture: [
      async ({ browserName }, use) => {
        void browserName;
        let desktopLaunch: Promise<Candidate> | undefined;
        let browserLaunch: Promise<Browser> | undefined;
        let web: Page | undefined;
        let tearingDown = false;
        const requireActive = () => {
          if (tearingDown) throw new Error("Web 候选夹具已开始清理");
        };
        const open = async (
          identityAttachment: string,
          plugins: Readonly<Record<string, boolean>> = {},
        ): Promise<WebFixture<Candidate>> => {
          requireActive();
          desktopLaunch = launch(identityAttachment, plugins);
          const desktop = await desktopLaunch;
          requireActive();
          const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "终端和卡片");
          const { origin } = access;
          requireActive();
          browserLaunch = chromium.launch({ headless: true, env: desktop.env, timeout: 20_000 });
          const browser = await browserLaunch;
          requireActive();
          const context = await browser.newContext();
          const page = await context.newPage();
          requireActive();
          web = page;
          const join = async () => {
            await connectWebWorkbench(page, access.link);
            await expect(page.getByTestId("home-dashboard")).toBeVisible();
            expect(new URL(page.url()).hash === "", "加入后应移除邀请片段").toBe(true);
          };
          return { desktop, web: page, origin, join };
        };

        await withFixtureCleanup(
          () => use(open),
          [
            [
              "移除浏览器路由",
              async () => {
                tearingDown = true;
                const page = web;
                if (page) await withFixtureDeadline(3_000, () => page.unrouteAll({ behavior: "ignoreErrors" }));
              },
            ],
            [
              "关闭独立 Chromium",
              () =>
                withFixtureDeadline(25_000, async () => {
                  const browser = await browserLaunch?.catch(() => undefined);
                  await browser?.close();
                }),
            ],
            [
              "关闭候选桌面并回收本夹具 Core",
              () =>
                withFixtureDeadline(85_000, async () => {
                  const desktop = await desktopLaunch?.catch(() => undefined);
                  await desktop?.close();
                }),
            ],
          ],
        );
      },
      // The body can time out while resources are open or a launch is pending.
      { timeout: 120_000 },
    ],
  });
}

function observeWebCalls(web: Page, origin: string) {
  const capabilities: string[] = [];
  web.on("request", (request) => {
    if (request.url() !== `${origin}/api/v1/call` || request.method() !== "POST") return;
    const { capability } = request.postDataJSON() as { capability: string };
    capabilities.push(capability);
  });
  return capabilities;
}

// A real invitation has workbench permissions. Filter the authenticated browser's
// discovery response to exercise UI degradation while leaving business calls live.
async function hideDiscoveredCapability(web: Page, origin: string, hidden: string) {
  let presentInOriginal = false;
  await web.route(
    (url) => url.origin === origin && url.pathname === "/api/v1/capabilities",
    async (route) => {
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      const capabilities = (await response.json()) as { name: string }[];
      presentInOriginal ||= capabilities.some(({ name }) => name === hidden);
      await route.fulfill({ response, json: capabilities.filter(({ name }) => name !== hidden) });
    },
  );
  return () => presentInOriginal;
}

type WidgetCase = {
  title: string;
  run: (fixture: { openWebFixture: (identity: string) => Promise<WebFixture<Desktop>> }) => Promise<void>;
};

export const widgetTests: WidgetCase[] = [
  {
    title: "W05-W06 浏览器卡片退化：缺少读取能力时仅停用该卡片",
    run: async ({ openWebFixture }) => {
      base.setTimeout(120_000);
      const { desktop, web, origin, join } = await openWebFixture("web-widget-read-candidate-identity");
      const title = "另一张卡片仍可完成的任务";
      const { id } = await call<TaskDto>(desktop.page, "tasks.create", { title });
      const calls = observeWebCalls(web, origin);
      const read = "home.notes.recent";
      const removed = await hideDiscoveredCapability(web, origin, read);
      await join();

      const notesTile = web.getByTestId("home-dashboard").locator('[data-instance-id="default-notes"]');
      await expect(notesTile).toContainText("当前连接没有卡片所需的读取权限");
      expect(removed(), "已过滤真实能力目录中的最近笔记读取项").toBe(true);
      await expect(notesTile.getByTestId("card-recent")).toHaveCount(0);
      const tasks = web.getByTestId("card-tasks");
      await expect(tasks.getByText(title, { exact: true })).toBeVisible();
      await tasks.getByRole("button", { name: `完成任务 ${title}`, exact: true }).click();
      await expect(tasks.getByText(title, { exact: true })).toHaveCount(0);
      await expect(web.locator("[data-sonner-toast]").filter({ hasText: "5 秒内可撤销" })).toBeVisible();
      expect(calls).not.toContain("tasks.setStatus");
      await expect
        .poll(() => call<TaskDto>(desktop.page, "tasks.read", { id }), { timeout: 15_000 })
        .toMatchObject({ id, status: "completed" });
      expect(calls.filter((name) => name === "tasks.setStatus")).toHaveLength(1);
      expect(calls).toEqual(expect.arrayContaining(["tasks.list", "tasks.setStatus"]));
      expect(calls).not.toContain(read);
    },
  },
  {
    title: "W05-W06 浏览器卡片退化：撤回写能力后仍可读取且不发写请求",
    run: async ({ openWebFixture }) => {
      base.setTimeout(120_000);
      const { desktop, web, origin, join } = await openWebFixture("web-widget-write-candidate-identity");
      const title = "撤回写能力后仍可读的任务";
      const { id } = await call<TaskDto>(desktop.page, "tasks.create", { title });
      const original = await call<TaskDto>(desktop.page, "tasks.read", { id });
      await join();
      const tasks = web.getByTestId("card-tasks");
      const complete = tasks.getByRole("button", { name: `完成任务 ${title}`, exact: true });
      await expect(complete).toBeEnabled();

      const calls = observeWebCalls(web, origin);
      const write = "tasks.setStatus";
      const removed = await hideDiscoveredCapability(web, origin, write);
      await web.reload();
      await expect(tasks.getByText(title, { exact: true })).toBeVisible();
      await expect(complete).toBeDisabled();
      expect(removed(), "已过滤真实能力目录中的任务状态写入项").toBe(true);
      await complete.click({ force: true });
      await tasks.getByRole("button", { name: `打开任务 ${title}`, exact: true }).click();
      await expect(web.getByTestId("detail-title")).toHaveValue(title);
      expect(calls).toContain("tasks.list");
      expect(calls).not.toContain(write);
      expect(await call<TaskDto>(desktop.page, "tasks.read", { id })).toMatchObject({
        id,
        status: original.status,
        version: original.version,
      });
    },
  },
];
