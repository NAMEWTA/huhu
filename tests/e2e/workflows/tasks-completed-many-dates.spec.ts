import { cpSync, mkdtempDisposableSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Locator } from "@playwright/test";
import { TaskFrontmatterSchema, type TaskDto } from "../../../packages/contracts/src/index.js";
import { parseFrontmatter, patchFrontmatter } from "../../../packages/vault/src/index.js";
import { seedTaskScrollVault } from "../../perf/scale-vault.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { enterMotionModule } from "../helpers/ux-motion-journeys.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const totalDays = 450;
const title = (day: number, row: number) => `归档日期 ${String(day).padStart(3, "0")}-${row}`;

async function seed(root: string) {
  // Start with an actual owner-created task, then use its versioned frontmatter
  // codec to seed an isolated series before any Engine is watching the vault.
  await seedTaskScrollVault(root, 1);
  const items = path.join(root, ".huhu/tasks/items");
  const files = readdirSync(items).filter((name) => name.endsWith(".md"));
  expect(files).toHaveLength(1);
  const template = readFileSync(path.join(items, files[0]!), "utf8");
  const original = TaskFrontmatterSchema.parse(parseFrontmatter(template).data);
  for (let day = 0; day < totalDays; day++) {
    for (let row = 0; row <= day % 2; row++) {
      const id = `a19-completed-${String(day).padStart(3, "0")}-${row}`;
      const completedAt = new Date(Date.UTC(2026, 11, 1 - day, 12, row)).toISOString();
      const record = patchFrontmatter(
        template,
        {
          huhu: { ...original.huhu, id },
          title: title(day, row),
          status: "completed",
          completedAt,
          createdAt: "2025-01-01T00:00:00Z",
          updatedAt: completedAt,
        },
        { quoted: ["completedAt", "createdAt", "updatedAt"] },
      );
      const parsed = TaskFrontmatterSchema.parse(parseFrontmatter(record).data);
      expect(parsed).toMatchObject({ huhu: { id }, title: title(day, row), status: "completed", completedAt });
      writeFileSync(path.join(items, `${title(day, row)}--${id}.md`), record, { flag: "wx" });
    }
  }
  unlinkSync(path.join(items, files[0]!));
}

const openTitle = (list: Locator, name: string) =>
  list.getByTestId("task-open").and(list.getByTitle(name, { exact: true }));
const mountedGroups = (list: Locator) => list.getByTestId("task-group").count();
const mountedRows = (list: Locator) => list.getByTestId("task-row").count();

test("A19 完成页450个日期三种密度：真实滚动、组折叠、邻接键盘导航、详情原焦点与逻辑多选", async () => {
  test.setTimeout(180_000);
  using fixture = mkdtempDisposableSync(path.join(tmpdir(), "huhu-a19-completed-date-"));
  await seed(fixture.path);
  const { app, page, close } = await openOwnedApp(
    {},
    withPluginChoices({ tasks: true }, (vault) => {
      cpSync(fixture.path, vault, { recursive: true });
    }),
  );
  try {
    const window = await app.browserWindow(page);
    await window.evaluate((native) => native.setContentSize(1280, 800));
    await engineReady(page);
    const stored = await call<TaskDto[]>(page, "tasks.list", { status: ["completed"] });
    expect(stored).toHaveLength(675);
    expect(new Set(stored.map(({ completedAt }) => completedAt?.slice(0, 10))).size).toBe(totalDays);
    const pane = page.getByTestId("task-pane");
    const active = pane.locator('.tasks-views > [data-layer="active"]');
    const list = active.getByTestId("task-list");

    for (const density of ["compact", "default", "touch"] as const) {
      await test.step(density, async () => {
        await call(page, "settings.update", {
          patch: { appearance: { theme: "apple", mode: "light", motion: "reduced", fontSize: 14, density } },
        });
        await page.reload();
        await engineReady(page);
        await page.bringToFront();
        await expect(page.locator("html")).toHaveAttribute("data-density", density);
        await enterMotionModule(page, "任务");
        // Navigation is a sibling of the master/detail pane, not its child.
        // The task workspace owns the real sidebar (or narrow native drawer)
        // and its page's aria-controls toggle. No synthetic navigation.
        const workspace = page.getByTestId("task-workspace");
        const nav = workspace.getByTestId("task-nav");
        const toggle = active.getByTestId("task-nav-toggle");
        await expect(workspace).toBeVisible();
        await expect(nav).toHaveCount(1);
        await expect(toggle).toBeVisible();
        const navId = await nav.getAttribute("id");
        expect(navId).toBeTruthy();
        await expect(toggle).toHaveAttribute("aria-controls", navId!);
        await expect
          .poll(async () => {
            const expanded = await toggle.getAttribute("aria-expanded");
            const visible = await nav.isVisible();
            return (expanded === "true" && visible) || (expanded === "false" && !visible);
          })
          .toBe(true);
        if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
        await expect(nav).toBeVisible();
        await expect(nav).toHaveAttribute("aria-label", "任务导航");
        const completed = nav.getByTestId("task-nav-completed");
        await expect(completed).toBeVisible();
        await completed.click();
        await expect(completed).toHaveAttribute("aria-current", "page");
        await expect(active.getByTestId("task-page-title")).toHaveText("已完成");
        await expect(openTitle(list, title(0, 0))).toBeInViewport();
        expect(await mountedGroups(list)).toBeLessThan(36);
        expect(await mountedRows(list)).toBeLessThan(72);
        const scroll = (fraction: number) =>
          list.evaluate((element, fraction) => {
            element.scrollTop = (element.scrollHeight - element.clientHeight) * fraction;
          }, fraction);
        await expect
          .poll(async () => {
            await scroll(1);
            return list.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop);
          })
          .toBeLessThanOrEqual(2);
        await expect(openTitle(list, title(totalDays - 1, 0))).toBeInViewport();
        expect(await mountedGroups(list)).toBeLessThan(36);
        await scroll(0.5);
        await expect
          .poll(async () =>
            list.evaluate((element) => {
              const viewport = element.getBoundingClientRect();
              for (const group of element.querySelectorAll<HTMLElement>('[data-testid="task-group"]')) {
                const bounds = group.getBoundingClientRect();
                const buttons = group.querySelectorAll<HTMLButtonElement>('[data-testid="task-open"]');
                if (bounds.top > viewport.top + 20 && bounds.bottom < viewport.bottom - 20 && buttons.length === 2) {
                  const next =
                    group.parentElement?.nextElementSibling?.querySelector<HTMLButtonElement>(
                      '[data-testid="task-open"]',
                    );
                  if (next) return { first: buttons[0]!.title, last: buttons[1]!.title, next: next.title };
                }
              }
              return null;
            }),
          )
          .not.toBeNull();
        // Re-read the exact mounted group after the native scroll has settled.
        const chosen = await list.evaluate((element) => {
          const viewport = element.getBoundingClientRect();
          for (const group of element.querySelectorAll<HTMLElement>('[data-testid="task-group"]')) {
            const bounds = group.getBoundingClientRect();
            const buttons = group.querySelectorAll<HTMLButtonElement>('[data-testid="task-open"]');
            const next =
              group.parentElement?.nextElementSibling?.querySelector<HTMLButtonElement>('[data-testid="task-open"]');
            if (bounds.top > viewport.top + 20 && bounds.bottom < viewport.bottom - 20 && buttons.length === 2 && next)
              return { first: buttons[0]!.title, last: buttons[1]!.title, next: next.title };
          }
          throw new Error("完成日期窗口未装配连续的可见日期");
        });
        const dateIndex = (name: string) => Number(/^归档日期 (\d{3})-\d+$/.exec(name)?.[1]);
        expect(dateIndex(chosen.next)).toBe(dateIndex(chosen.last) + 1);
        const first = openTitle(list, chosen.first);
        const last = openTitle(list, chosen.last);
        const next = openTitle(list, chosen.next);
        await last.focus();
        for (
          let attempt = 0;
          attempt < 12 && !(await next.evaluate((item) => item === document.activeElement));
          attempt++
        )
          await page.keyboard.press("Tab");
        await expect(next).toBeFocused();
        await last.focus();
        await scroll(0);
        await expect(last).toBeFocused();
        await expect(last).not.toBeInViewport();
        await scroll(0.5);
        await last.scrollIntoViewIfNeeded();
        await last.focus();
        await page.keyboard.press("Enter");
        const detail = pane.getByTestId("task-detail");
        await expect(detail).toBeVisible();
        await detail.getByTestId("detail-close").click();
        await expect(last).toBeFocused();

        const group = first.locator('xpath=ancestor::section[@data-testid="task-group"]');
        const heading = group.locator("h2 > button");
        const savedScroll = await list.evaluate((element) => element.scrollTop);
        const groupHeight = (group: Locator) => group.evaluate((element) => element.getBoundingClientRect().height);
        const before = await groupHeight(group);
        await heading.click();
        await expect(heading).toHaveAttribute("aria-expanded", "false");
        await expect.poll(() => groupHeight(group)).toBeLessThan(before);
        await list.focus();
        await scroll(0);
        // Focusing the scrollport does not discard the remembered row, so
        // focus a real heading in another date to verify an actual unmount.
        await openTitle(list, title(0, 0)).focus();
        await expect(group).toHaveCount(0);
        await list.evaluate((element, offset) => {
          element.scrollTop = offset;
        }, savedScroll);
        await expect(heading).toHaveAttribute("aria-expanded", "false");
        await expect(first).toBeHidden();

        await active.getByRole("button", { name: "批量选择", exact: true }).click();
        await active.getByRole("button", { name: "全选", exact: true }).click();
        await expect(active.getByTestId("task-page-title")).toHaveText("已选 673 项");
        const accessibleNext = list.getByRole("checkbox", { name: `选择 ${chosen.next}`, exact: true });
        const accessibleFirst = list.getByRole("checkbox", { name: `选择 ${title(0, 0)}`, exact: true });
        await accessibleNext.scrollIntoViewIfNeeded();
        await expect(accessibleNext).toBeChecked();
        const selectionScroll = await list.evaluate((element) => element.scrollTop);
        await accessibleNext.focus();
        await page.keyboard.press("Space");
        await expect(active.getByTestId("task-page-title")).toHaveText("已选 672 项");
        await scroll(0);
        await accessibleFirst.focus();
        await expect(accessibleFirst).toBeChecked();
        await expect(accessibleNext).toHaveCount(0);
        await list.evaluate((element, offset) => {
          element.scrollTop = offset;
        }, selectionScroll);
        await expect(accessibleNext).toBeVisible();
        await expect(accessibleNext).not.toBeChecked();
        expect(await mountedGroups(list)).toBeLessThan(36);
        expect(await mountedRows(list)).toBeLessThan(72);
        await test.info().attach(`completed-dates-${density}`, {
          body: JSON.stringify({
            stored: stored.length,
            totalDays,
            groups: await mountedGroups(list),
            rows: await mountedRows(list),
          }),
          contentType: "application/json",
        });
      });
    }
  } finally {
    await close();
  }
});
