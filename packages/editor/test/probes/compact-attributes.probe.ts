import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { clickMotion } from "../../../../tests/e2e/helpers/ux-motion-evidence.js";
import { openUxMotionApp, readUxMotionCounts } from "../../../../tests/e2e/helpers/ux-motion-vault.js";
import { call, engineReady } from "../../../../tests/e2e/knowledge/session-slow-bridge.js";

interface Counts {
  getters: number;
  reads: number;
  scans: number;
}

type EditorDOM = HTMLElement & { editor: { extensionManager: object } };
declare global {
  interface Window {
    compactAttributeProbe: {
      start(reuse: boolean): void;
      counts(manager: object): Counts | undefined;
      restore(): void;
    };
  }
}

// Executed in the renderer with the actual bundled ExtensionManager. The local
// snapshot dies as soon as one nodeViews getter returns, even on exceptions.
function installProbe(dom: Element) {
  const prototype = Object.getPrototypeOf((dom as EditorDOM).editor.extensionManager);
  const attributes = Object.getOwnPropertyDescriptor(prototype, "attributes");
  const views = Object.getOwnPropertyDescriptor(prototype, "nodeViews");
  if (!attributes?.get || !views?.get || !attributes.configurable || !views.configurable)
    throw new Error("Unsupported Tiptap ExtensionManager getters");
  const readAttributes = attributes.get;
  const nodeViews = views.get;
  let counts = new WeakMap<object, Counts>();
  let reuse = false;
  let frame: { manager: object; work: Counts; cached?: unknown[] } | undefined;
  Object.defineProperty(prototype, "nodeViews", {
    ...views,
    get(this: object) {
      const parent = frame;
      const work = counts.get(this) ?? { getters: 0, reads: 0, scans: 0 };
      counts.set(this, work);
      work.getters++;
      frame = { manager: this, work };
      try {
        return nodeViews.call(this);
      } finally {
        frame = parent;
      }
    },
  });
  Object.defineProperty(prototype, "attributes", {
    ...attributes,
    get(this: object) {
      if (frame?.manager !== this) return readAttributes.call(this);
      frame.work.reads++;
      if (reuse && frame.cached) return frame.cached;
      frame.work.scans++;
      const value = readAttributes.call(this);
      if (reuse) frame.cached = value;
      return value;
    },
  });
  window.compactAttributeProbe = {
    start(mode) {
      reuse = mode;
      counts = new WeakMap();
    },
    counts: (manager) => counts.get(manager),
    restore() {
      Object.defineProperty(prototype, "attributes", attributes);
      Object.defineProperty(prototype, "nodeViews", views);
      Reflect.deleteProperty(window, "compactAttributeProbe");
    },
  };
}

test("同进程比较首次与再次打开任务时两份真实编辑器的节点视图属性扫描", async () => {
  const info = test.info();
  const desktop = process.env["HUHU_UX12_DESKTOP_APP"];
  if (!desktop) throw new Error("HUHU_UX12_DESKTOP_APP must name the unpackaged desktop build under test");
  const build = JSON.parse(readFileSync(path.resolve(desktop, "out/build-info.json"), "utf8"));
  const { app, page, close } = await openUxMotionApp();
  let installed = false;
  try {
    await engineReady(page);
    expect((await readUxMotionCounts(page)).tasks).toBe(1000);
    const win = await app.browserWindow(page);
    await win.evaluate((w) => w.setContentSize(1280, 800));
    await call(page, "settings.update", {
      patch: { appearance: { theme: "apple", mode: "light", motion: "system", density: "default", fontSize: 14 } },
    });
    await page.reload();
    await engineReady(page);
    await page
      .getByRole("navigation", { name: "功能图标栏" })
      .getByRole("button", { name: "任务", exact: true })
      .click();
    await page.getByTestId("task-nav-next").click();
    const rows = page.getByTestId("task-row");
    const detail = page.getByTestId("task-detail");
    const body = detail.getByTestId("task-body").locator('.ProseMirror[contenteditable="true"]');
    const comment = detail.getByTestId("comment-input").locator('.ProseMirror[contenteditable="true"]');
    const dismiss = detail.getByTestId("detail-close");

    // Warm shared chunks and obtain the prototype from a disposable task.
    // Select identities once so virtualized DOM indexes cannot change the cohort.
    await expect(rows.nth(16)).toBeAttached();
    const ids = await rows.evaluateAll((nodes) =>
      nodes.slice(0, 17).map((node) => (node as HTMLElement).dataset["taskId"]),
    );
    if (ids.length !== 17 || !ids.every((id): id is string => !!id) || new Set(ids).size !== ids.length)
      throw new Error("Expected 17 distinct task IDs");
    const open = (id: string) =>
      page.locator(`[data-testid="task-row"][data-task-id=${JSON.stringify(id)}]`).getByTestId("task-open");
    await open(ids[0]!).click();
    await expect(comment).toBeEditable();
    await body.evaluate(installProbe);
    installed = true;
    await dismiss.click();
    await expect(detail).toBeHidden();

    const samples = [];
    for (const visit of ["first", "reopen"] as const) {
      for (const [index, id] of ids.slice(1).entries()) {
        const reuse = (index % 4 === 1 || index % 4 === 2) === (visit === "first");
        await page.evaluate((mode) => window.compactAttributeProbe.start(mode), reuse);
        const selector = `[data-testid="task-detail"][data-detail-task-id=${JSON.stringify(id)}]`;
        const opened = await clickMotion(page, open(id!), { label: "open", feedback: { selector } });
        await expect(body).toBeEditable();
        await expect(comment).toBeEditable();
        const counts = await Promise.all(
          [body, comment].map((field) =>
            field.evaluate((node) => window.compactAttributeProbe.counts((node as EditorDOM).editor.extensionManager)),
          ),
        );
        for (const work of counts) {
          if (!work) throw new Error("Editor did not build node views in this visit");
          expect(work.scans).toBeGreaterThan(0);
          if (reuse) {
            expect(work.scans).toBe(work.getters);
            expect(work.scans).toBeLessThan(work.reads);
          } else expect(work.scans).toBe(work.reads);
        }
        const closed = await clickMotion(page, dismiss, { label: "close", feedback: { selector, absent: true } });
        samples.push({ visit, id, reuse, counts, openMs: opened.feedbackMs, closeMs: closed.feedbackMs });
      }
    }
    await info.attach("compact-attributes", {
      body: JSON.stringify({ build, samples }),
      contentType: "application/json",
    });

    // Outside timing, exercise the actual host ports under each mode.
    for (const [index, reuse] of [false, true].entries()) {
      const id = ids[index + 1]!;
      await page.evaluate((mode) => window.compactAttributeProbe.start(mode), reuse);
      await open(id).click();
      const markdown = `正文 ${id}`;
      const message = `评论 ${id}`;
      await body.fill(markdown);
      await detail.getByTestId("detail-save").click();
      await expect
        .poll(() => call<{ body: string }>(page, "tasks.read", { id }).then((task) => task.body))
        .toContain(markdown);
      await comment.fill(message);
      await detail.getByTestId("comment-submit").click();
      await expect(detail.getByTestId("task-comment").filter({ hasText: message })).toHaveCount(1);
      await dismiss.click();
      await open(id).click();
      await expect(body).toContainText(markdown);
      await expect(detail.getByTestId("task-comment").filter({ hasText: message })).toHaveCount(1);
      await dismiss.click();
    }
  } finally {
    try {
      if (installed && !page.isClosed()) await page.evaluate(() => window.compactAttributeProbe.restore());
    } finally {
      await close();
    }
  }
});
