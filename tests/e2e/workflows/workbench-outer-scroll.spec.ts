import { expect, test, type Page } from "@playwright/test";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost, stopLocalHost } from "../helpers/public-workbench.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";

type Destination = "settings" | "health";
function screen(page: Page, destination: Destination) {
  return page.getByTestId(destination === "settings" ? "settings-module" : "health-module");
}
async function metrics(page: Page, destination: Destination) {
  return screen(page, destination).evaluate((workspace) => {
    const region = workspace.querySelector<HTMLElement>('.hu-view-content > [role="region"][tabindex="0"]');
    const head = workspace.querySelector<HTMLElement>(".hu-view-content > .hu-page-head");
    const pane = region?.querySelector<HTMLElement>('.hu-crossfade:not([data-transition]) > [data-layer="active"]');
    if (!(workspace instanceof HTMLElement) || !region || !head || !pane || !pane.clientWidth) return null;
    const b = (element: HTMLElement) => {
      const { left, right, top, width, height } = element.getBoundingClientRect();
      return { left, right, top, width, height };
    };
    return {
      viewport: [innerWidth, innerHeight],
      documentWidth: document.documentElement.clientWidth,
      workspace: b(workspace),
      region: b(region),
      pane: b(pane),
      header: b(head),
      available: region.scrollHeight - region.clientHeight,
      top: region.scrollTop,
      yMode: getComputedStyle(region).overflowY,
      spill: region.scrollWidth - region.clientWidth,
    };
  });
}

test("A16 设置和健康保留居中栏，真实滚动区域贴工作区和1920px视口外缘", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const desktop = await openApp({}, withPluginChoices({ tasks: true }));
  const receipts: {
    host: string;
    destination: Destination;
    size: string;
    before: NonNullable<Awaited<ReturnType<typeof metrics>>>;
    after: number | null;
    returned: number | null;
  }[] = [];
  let web: Page | undefined;
  let publicHost = false;
  try {
    await engineReady(desktop.page);
    const listener = await startLocalHost(desktop.page);
    publicHost = true;
    const access = await createWebAccess(desktop.page, listener, "宽屏外缘验收");
    web = await browser.newPage();
    await connectWebWorkbench(web, access.link);
    for (const [host, page] of [
      ["desktop", desktop.page],
      ["web", web],
    ] as const) {
      for (const destination of ["settings", "health"] as const) {
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.getByTestId("rail-module-" + destination).click();
        if (destination === "settings") {
          await page.getByTestId("settings-nav-appearance").click();
          await expect(page.getByTestId("settings-appearance")).toBeVisible();
        } else {
          await page.getByTestId("health-nav-all").click();
          await expect(page.getByTestId("health-overall")).toBeVisible();
        }
        const region = screen(page, destination).getByRole("region", {
          name: destination === "settings" ? "外观内容" : "健康中心内容",
          exact: true,
        });
        await expect(region).toBeVisible();
        for (const [width, height] of [
          [1920, 1080],
          [1920, 360],
          [390, 740],
          [1920, 1080],
        ] as const) {
          await page.setViewportSize({ width, height });
          await expect.poll(async () => (await metrics(page, destination))?.viewport).toEqual([width, height]);
          const before = (await metrics(page, destination))!;
          const sample = {
            host,
            destination,
            size: width + "x" + height,
            before,
            after: null as number | null,
            returned: null as number | null,
          };
          receipts.push(sample);
          expect(["scroll", "auto", "overlay"]).toContain(before.yMode);
          expect(before.spill).toBeLessThanOrEqual(2);
          for (const edge of ["left", "right"] as const)
            expect(
              Math.abs(before.region[edge] - before.workspace[edge]),
              host + " " + destination + " " + edge,
            ).toBeLessThanOrEqual(1);
          expect(
            Math.abs(before.region.right - before.documentWidth),
            "the workspace scroll edge must reach the viewport",
          ).toBeLessThanOrEqual(1);
          const midpoint = (bounds: { left: number; right: number }) => (bounds.left + bounds.right) / 2;
          expect(Math.abs(midpoint(before.pane) - midpoint(before.region))).toBeLessThanOrEqual(2);
          expect(Math.abs(midpoint(before.header) - midpoint(before.pane))).toBeLessThanOrEqual(2);
          if (width === 1920) {
            expect(before.pane.width).toBeLessThanOrEqual((destination === "settings" ? 840 : 690) + 2);
            expect(before.region.width - before.header.width).toBeGreaterThan(120);
          }
          // The 1920x1080 geometry is always checked. A short document should
          // not acquire a fake scrollbar. At the same width and a smaller
          // height, require actual native scrolling on both real pages.
          if (height === 360) expect(before.available).toBeGreaterThan(8);
          if (before.available > 8) {
            await region.focus();
            await expect(region).toBeFocused();
            await region.press("Home");
            await expect.poll(async () => (await metrics(page, destination))?.top).toBe(0);
            // A first nonzero offset may be a partial native PageDown animation.
            // Only issue the next key once this region reports its final offset.
            const scroll = await region.evaluateHandle((node) => {
              let position: number | null = null;
              const onEnd = () => {
                position = node.scrollTop;
              };
              node.addEventListener("scrollend", onEnd);
              return { position: () => position, stop: () => node.removeEventListener("scrollend", onEnd) };
            });
            try {
              await region.press("PageDown");
              await expect.poll(() => scroll.evaluate((state) => state.position() ?? 0)).toBeGreaterThan(0);
              sample.after = (await metrics(page, destination))!.top;
              expect(sample.after).toBeGreaterThan(0);
              await expect(region).toBeFocused();
              await region.press("Home");
              await expect.poll(() => scroll.evaluate((state) => state.position())).toBe(0);
              sample.returned = (await metrics(page, destination))!.top;
              expect(sample.returned).toBe(0);
              await expect(region).toBeFocused();
            } finally {
              await scroll.evaluate((state) => state.stop());
              await scroll.dispose();
            }
          }
        }
      }
    }
  } finally {
    try {
      await info.attach("a16-outer-scroll.json", { body: JSON.stringify(receipts), contentType: "application/json" });
    } finally {
      try {
        await web?.close();
      } finally {
        try {
          if (publicHost) await stopLocalHost(desktop.page);
        } finally {
          await desktop.close();
        }
      }
    }
  }
});
