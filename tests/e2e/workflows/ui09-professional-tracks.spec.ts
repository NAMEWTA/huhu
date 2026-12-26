import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium, expect, test, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import type { WorkspaceRun } from "../../../plugins/ssh/src/shared/workspace.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { expectHomecliCoreConnected } from "../helpers/homecli-tools.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall, fileMore, sshTool } from "../ssh/workbench.js";

test.setTimeout(120_000);

async function initialTrackSize(track: Locator, axis: "width" | "height", desktop: number) {
  const coarse = await track.page().evaluate(() => matchMedia("(pointer: coarse)").matches);
  await expect(track).toHaveCSS(axis, coarse ? "44px" : `${desktop}px`);
}

async function enableTouch(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  await expect.poll(() => page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  return cdp;
}

const value = async (target: Locator) => Number(await target.getAttribute("aria-valuenow"));

/** 长轨可能超出局部滚动区。逐角滚入视口，核对事件接收者和相邻内容的真实边界。 */
async function hitArea(target: Locator, neighbors: Locator) {
  await target.scrollIntoViewIfNeeded();
  const sample = await target.evaluate((node) => {
    const points = [];
    for (const block of ["start", "end"] as const) {
      for (const inline of ["start", "end"] as const) {
        node.scrollIntoView({ block, inline, behavior: "instant" });
        const rect = node.getBoundingClientRect();
        const x = inline === "start" ? rect.left + 2 : rect.right - 2;
        const y = block === "start" ? rect.top + 2 : rect.bottom - 2;
        points.push({ x, y, hit: node.contains(document.elementFromPoint(x, y)) });
      }
    }
    node.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
    return {
      label: node.getAttribute("aria-label"),
      points,
      left,
      right,
      top,
      bottom,
      width,
      height,
      overflow: document.documentElement.scrollWidth - innerWidth,
      coarse: matchMedia("(pointer: coarse)").matches,
      fine: matchMedia("(any-pointer: fine)").matches,
    };
  });
  const adjacent = await neighbors.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom };
    }),
  );
  await test.info().attach(sample.label ?? "分隔条", {
    contentType: "application/json",
    body: JSON.stringify({ ...sample, adjacent }),
  });
  expect(sample.coarse).toBe(true);
  expect(sample.overflow).toBe(0);
  expect(sample.width).toBeGreaterThanOrEqual(44);
  expect(sample.height).toBeGreaterThanOrEqual(44);
  expect(sample.points.filter((point) => !point.hit)).toEqual([]);
  expect(adjacent.length).toBeGreaterThan(0);
  for (const item of adjacent) {
    expect(
      item.right <= sample.left || item.left >= sample.right || item.bottom <= sample.top || item.top >= sample.bottom,
    ).toBe(true);
  }
  return sample;
}

async function adjust(cdp: CDPSession, target: Locator, neighbors: Locator, direction = 1) {
  const horizontal = (await target.getAttribute("aria-orientation")) === "horizontal";
  const key = horizontal ? "ArrowUp" : direction === 1 ? "ArrowLeft" : "ArrowRight";
  const ready = async () => {
    if ((await target.getAttribute("aria-disabled")) !== null)
      await expect(target).toHaveAttribute("aria-disabled", "false");
  };
  await ready();
  await expect
    .poll(async () => {
      const rect = await target.boundingBox();
      return rect && Math.min(rect.width, rect.height);
    })
    .toBeGreaterThanOrEqual(44);
  const box = await hitArea(target, neighbors);
  const before = await value(target);
  // 双栏文件表的弹性名称列会让出空间，右侧列调宽时其右边界可以固定。
  const extent = () =>
    target.evaluate((node, direction) => {
      const header = node.closest("th");
      if (header) return header.getBoundingClientRect().width;
      const rect = node.getBoundingClientRect();
      const parent = node
        .closest(".homecli-workspace-surface, .ssh-workspace-grid, .ssh-workspace-file-layout, .ssh-session-body")!
        .getBoundingClientRect();
      return node.getAttribute("aria-orientation") === "horizontal"
        ? (rect.top - parent.top) / (parent.height - rect.height)
        : direction * (rect.left - parent.left);
    }, direction);
  const initialExtent = await extent();
  const start = { x: box.left + (horizontal ? box.width / 2 : 2), y: box.top + (horizontal ? 2 : box.height / 2) };
  const end = { x: start.x + (horizontal ? 0 : 32 * direction), y: start.y + (horizontal ? 32 : 0) };
  const trace = await target.evaluateHandle((node) => {
    const events: string[] = [];
    const controller = new AbortController();
    for (const name of ["pointerdown", "pointerup", "pointercancel"]) {
      node.addEventListener(
        name,
        (event) => {
          if (event instanceof PointerEvent && event.isTrusted && event.pointerType === "touch")
            events.push(event.type);
        },
        { signal: controller.signal },
      );
    }
    return { events, stop: () => controller.abort() };
  });
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    try {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [end] });
      await expect.poll(() => value(target)).toBeGreaterThan(before);
    } finally {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await ready();
    await expect.poll(() => value(target)).toBeGreaterThan(before);
    const dragged = await value(target);
    const draggedExtent = await extent();
    expect(draggedExtent).toBeGreaterThan(initialExtent);
    await target.press(key);
    await expect.poll(() => value(target)).toBeLessThan(dragged);
    await ready();
    const finalExtent = await extent();
    expect(finalExtent).toBeLessThan(draggedExtent);
    await expect(target).toBeFocused();
    expect(
      await target.evaluate(
        (node) => node.matches(":focus-visible") && getComputedStyle(node).outlineStyle === "solid",
      ),
    ).toBe(true);
    const events = await trace.evaluate((state) => state.events);
    await test.info().attach(box.label + " · 触摸与键盘", {
      contentType: "application/json",
      body: JSON.stringify({
        start,
        end,
        events,
        before,
        dragged,
        key,
        after: await value(target),
        initialExtent,
        draggedExtent,
        finalExtent,
      }),
    });
    expect(events).toEqual(["pointerdown", "pointerup"]);
  } finally {
    await trace.evaluate((state) => state.stop());
    await trace.dispose();
  }
  await hitArea(target, neighbors);
}

test("UI09 Web HomeCLI 嵌套分屏切换指针后可触摸与键盘调节，原终端继续输入", async () => {
  const owner = await openApp({}, withPluginChoices({ homecli: true }));
  let browser: Browser | undefined;
  try {
    await engineReady(owner.page);
    await call(owner.page, "homecli.runtime.prepare", {});
    await expectHomecliCoreConnected(owner.page);
    const { link } = await createWebAccess(owner.page, await startLocalHost(owner.page), "专业分栏");
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: "zh-CN" });
    page.setDefaultTimeout(15_000);
    await connectWebWorkbench(page, link);
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await expectHomecliCoreConnected(page);
    const panes = page.getByTestId("workspace-pane");
    const start = async (button: Locator, count: number) => {
      await button.click();
      await page.getByTestId("launch-shell").click();
      await expect(panes).toHaveCount(count);
      await expect(panes.last().getByTestId("terminal-view")).toHaveAttribute("data-state", "open", {
        timeout: 20_000,
      });
    };
    await start(page.getByRole("button", { name: "新建会话", exact: true }), 1);
    const terminal = panes.first().getByTestId("terminal-view");
    const original = await terminal.elementHandle();
    await start(page.getByTestId("homecli-workspace-tabstrip").getByTestId("workspace-split-right"), 2);
    await start(panes.last().getByTestId("workspace-split-down"), 3);
    const column = page.getByRole("separator", { name: "左右分栏宽度" });
    const row = page.getByRole("separator", { name: "上下分栏高度" });
    await expect(column).toHaveCSS("width", "6px");
    await expect(row).toHaveCSS("height", "6px");
    const cdp = await enableTouch(page);
    await adjust(cdp, column, panes.or(row));
    await adjust(cdp, row, panes.or(column));
    for (const track of [column, row])
      await expect(track).toHaveAttribute("data-saved-ratio", String(await value(track)));
    expect(await terminal.evaluate((node, initial) => node === initial, original)).toBe(true);
    await terminal.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("echo UI09-TRACK");
    await page.keyboard.press("Enter");
    await expect(terminal.locator(".xterm-rows > div").filter({ hasText: /^\s*UI09-TRACK\s*$/ })).toBeVisible({
      timeout: 15_000,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await hitArea(column, panes.or(row));
    await hitArea(row, panes.or(column));
    for (const pane of await panes.all()) {
      const box = (await pane.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(230);
      expect(box.height).toBeGreaterThanOrEqual(150);
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await owner.close();
    }
  }
});

test("UI09 Electron 提交图谱最窄列仍可调宽并选择提交", async () => {
  const { page, close } = await openApp(
    {},
    withPluginChoices({ homecli: true }, (vault) => {
      execFileSync("git", ["-C", vault, "init", "-q", "-b", "main", "--template="]);
      for (const subject of ["图谱起点", "图谱终点"]) {
        execFileSync("git", [
          "-C",
          vault,
          "-c",
          "user.name=UI09",
          "-c",
          "user.email=ui09@example.invalid",
          "commit",
          "--allow-empty",
          "--no-gpg-sign",
          "-qm",
          subject,
        ]);
      }
    }),
  );
  try {
    await engineReady(page);
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    await page.getByRole("button", { name: "Ctrl+Shift+P 命令", exact: true }).click();
    await page
      .getByRole("dialog", { name: "工作台命令" })
      .getByRole("button", { name: "工作区变更", exact: true })
      .click();
    await page.getByRole("complementary", { name: "工作区变更" }).getByRole("button", { name: "打开图谱" }).click();
    const graph = page.getByTestId("commit-graph");
    const track = graph.getByRole("separator", { name: "调整图谱列宽" });
    await initialTrackSize(track, "width", 8);
    const cdp = await enableTouch(page);
    for (let i = 0; i < 8; i++) await track.press("ArrowLeft");
    await expect(track).toHaveAttribute("aria-valuenow", "44");
    const header = graph.getByRole("columnheader").nth(1);
    expect((await header.boundingBox())!.width).toBe(44);
    await adjust(cdp, track, graph.locator("th:not(:has([role=separator])), tbody tr"));
    await expect(track).toHaveAttribute("aria-valuenow", "65");
    expect((await header.boundingBox())!.width).toBe(65);
    await track.press("Home");
    await expect(track).toHaveAttribute("aria-valuenow", "132");
    await graph.getByRole("button", { name: "图谱起点", exact: true }).click();
    await expect(graph.getByRole("heading", { name: "图谱起点" })).toBeVisible();
    await graph.getByRole("button", { name: "返回工作区变更" }).click();
    await expect(graph).toBeHidden();
  } finally {
    await close();
  }
});

async function withSsh(names: string[], run: (page: Page, hostIds: string[]) => Promise<void>) {
  const servers: Awaited<ReturnType<typeof startFakeSsh>>[] = [];
  const { page, close } = await openApp({}, withPluginChoices({ ssh: true }));
  try {
    await engineReady(page);
    await page.setViewportSize({ width: 1920, height: 1280 });
    const hostIds = [];
    for (const name of names) {
      const password = randomUUID();
      const server = await startFakeSsh({ password });
      servers.push(server);
      server.fs.files.set("/home/test/ui09.txt", Buffer.from("UI09"));
      const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
        name,
        host: "127.0.0.1",
        port: server.port,
        user: "fixture",
        authKind: "password",
        expectedRevision: null,
        vaultPassphrase: "ssh-fixture-wrap",
        credentials: [{ purpose: "password", action: "replace", value: password }],
      });
      hostIds.push(hostId);
    }
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await run(page, hostIds);
  } finally {
    try {
      await close();
    } finally {
      for (const server of servers) await server.close();
    }
  }
}

test("UI09 Electron SSH 连接面板和双栏文件表可独立调宽与排序", async () => {
  await withSsh(["面板回环"], async (page) => {
    const module = page.getByTestId("ssh-module");
    await module.getByRole("button", { name: "连接", exact: true }).click();
    await page.getByTestId("hostkey-dialog").getByRole("button", { name: "信任并连接", exact: true }).click();
    const terminal = module.getByTestId("terminal-view");
    await expect(terminal).toHaveAttribute("data-state", "open");
    const panel = module.getByRole("complementary", { name: "SSH 面板" });
    const files = panel.getByTestId("files-panel");
    await expect(files.getByRole("button", { name: "ui09.txt", exact: true })).toBeVisible();
    const track = panel.getByRole("separator", { name: "调整面板宽度" });
    await expect(track).toHaveAttribute("data-separator", "pane");
    await expect(track).toHaveAttribute("aria-valuenow", "350");
    expect((await panel.boundingBox())!.width).toBe(350);
    await initialTrackSize(track, "width", 12);
    const cdp = await enableTouch(page);
    // The separator is inside the panel. Verify its neighbors on both sides,
    // including the whole content area next to the reserved touch track.
    const content = panel.locator(":scope > :visible:not(.ssh-panel-resizer)");
    await expect(panel.locator(".ssh-panel-transition")).toBeVisible();
    await expect(module.locator(".ssh-terminal-grid")).toBeVisible();
    await adjust(cdp, track, module.locator(".ssh-terminal-grid").or(content), -1);
    // A 32px drag followed by ArrowRight moves the end-edge pane back one 16px step.
    await expect(track).toHaveAttribute("aria-valuenow", "366");
    expect((await panel.boundingBox())!.width).toBe(366);
    expect((await terminal.boundingBox())!.width).toBeGreaterThan(230);
    await expect(terminal).toHaveAttribute("data-state", "open");
    await fileMore(files, "在新页签打开独立文件视图");
    const table = module.getByTestId("ssh-independent-files").getByRole("table", { name: "远端目录项目" });
    const handles = table.getByRole("separator");
    await expect(handles).toHaveCount(3);
    for (const handle of await handles.all()) await hitArea(handle, table.locator("thead button, tbody tr"));
    const size = table.getByRole("columnheader", { name: "大小", exact: true });
    const resize = size.getByRole("separator");
    await resize.press("Home");
    await expect(resize).toHaveAttribute("aria-valuenow", "64");
    expect((await size.boundingBox())!.width).toBe(64);
    await adjust(cdp, resize, table.locator("thead button, tbody tr"));
    await expect(resize).toHaveAttribute("aria-valuenow", "88");
    expect((await size.boundingBox())!.width).toBe(88);
    await expect(size).not.toHaveAttribute("aria-sort", /.+/);
    await size.getByRole("button").click();
    await expect(size).toHaveAttribute("aria-sort", "ascending");
    await expect(resize).toHaveAttribute("aria-valuenow", "88");
    await expect(table.getByRole("button", { name: "ui09.txt", exact: true })).toBeVisible();
  });
});

test("UI09 Electron SSH 自定义网格与附属文件分栏保存比例并保留原会话", async () => {
  const names = ["左侧回环", "上方回环", "下方回环"];
  await withSsh(names, async (page, hostIds) => {
    await sshTool(page, "工作区模板");
    const dock = (side: "left" | "right") =>
      page.evaluate((paneFilePosition) => {
        const key = "huhu.ssh.device-preferences.v1";
        localStorage.setItem(
          key,
          JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), showPaneFiles: true, paneFilePosition }),
        );
        window.dispatchEvent(new StorageEvent("storage", { key }));
      }, side);
    await dock("left");
    const leaf = { kind: "pane" };
    const started = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
      name: "轨道回环",
      layout: {
        kind: "custom",
        tree: {
          kind: "split",
          axis: "row",
          firstPercent: 50,
          first: leaf,
          second: { kind: "split", axis: "column", firstPercent: 50, first: leaf, second: leaf },
        },
      },
      panes: hostIds.map((hostId) => ({ hostId })),
    });
    await page.getByRole("button", { name: /轨道回环.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    for (const name of names)
      await run.getByRole("article", { name, exact: true }).getByRole("button", { name: "信任并连接" }).click();
    const panes = run.getByTestId("ssh-workspace-run-pane");
    await expect(run.locator('[data-phase="ready"]')).toHaveCount(3);
    await expect(run.getByTestId("terminal-view").and(run.locator('[data-state="open"]'))).toHaveCount(3);
    const sessions = () => panes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-session-id")));
    const original = await sessions();
    expect(new Set(original.filter(Boolean)).size).toBe(3);
    const column = run.getByRole("separator", { name: "调整 左侧回环 的分隔线" });
    const row = run.getByRole("separator", { name: "调整 上方回环 的分隔线" });
    const panel = run.getByRole("separator", { name: "调整文件面板宽度" });
    const files = run.locator(".ssh-workspace-attached-files");
    const table = files.getByRole("table", { name: "远端目录项目" });
    const name = table.getByRole("separator", { name: "调整“名称”列宽" });
    await initialTrackSize(column, "width", 12);
    await initialTrackSize(row, "height", 12);
    await initialTrackSize(panel, "width", 24);
    await initialTrackSize(name, "width", 16);
    const cdp = await enableTouch(page);
    const slots = run.locator("[data-workspace-spot]");
    await adjust(cdp, column, slots.or(row));
    await adjust(cdp, row, slots.or(column));
    const saved = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
      ({ id }) => id === started.id,
    )!;
    expect(saved.layout).toMatchObject({
      kind: "custom",
      tree: { firstPercent: await value(column), second: { firstPercent: await value(row) } },
    });
    await adjust(cdp, panel, files.or(run.locator(".ssh-workspace-grid")));
    expect((await files.boundingBox())!.width).toBe(404);
    await adjust(cdp, name, table.locator("thead button, tbody tr"));
    await expect(name).toHaveAttribute("aria-valuenow", "224");
    expect((await table.getByRole("columnheader", { name: "名称", exact: true }).boundingBox())!.width).toBe(224);
    await dock("right");
    await expect(run.locator("[data-file-position]")).toHaveAttribute("data-file-position", "right");
    await adjust(cdp, panel, files.or(run.locator(".ssh-workspace-grid")), -1);
    expect((await files.boundingBox())!.width).toBe(428);
    await expect(name).toHaveAttribute("aria-valuenow", "224");
    // 只收窄网格的父容器。列宽达到下限后，键盘仍要移动实际分栏边界。
    const grid = run.locator(".ssh-workspace-grid");
    const container = run.locator("[data-tab-side]").filter({ has: page.locator(".ssh-workspace-grid") });
    const previous = await container.evaluate((node) => {
      const width = node.style.inlineSize;
      node.style.inlineSize = "320px";
      return width;
    });
    try {
      await expect.poll(() => grid.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
      const before = (await slots.first().boundingBox())!.width;
      const percent = await value(column);
      await column.press("ArrowRight");
      await expect(column).toHaveAttribute("aria-valuenow", String(percent + 5));
      await expect(column).toHaveAttribute("aria-disabled", "false");
      expect((await slots.first().boundingBox())!.width).toBeGreaterThan(before);
      await expect(column).toBeFocused();
      await hitArea(column, slots.or(row));
    } finally {
      await container.evaluate((node, width) => {
        node.style.inlineSize = width;
      }, previous);
    }
    expect(await sessions()).toEqual(original);
    await expect(run.locator('[data-phase="ready"]')).toHaveCount(3);
  });
});
