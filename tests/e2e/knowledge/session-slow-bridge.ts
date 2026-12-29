import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";

interface BridgeDoc {
  emit(event: string, args: unknown[]): void;
  getText(name: string): { toString(): string };
}
type EditorElement = HTMLElement & {
  editor?: { extensionManager: { extensions: { name: string; options: { document?: BridgeDoc } }[] } };
};

export async function holdBridgeTimers(prose: Locator) {
  await prose.evaluate((element: EditorElement) => {
    const doc = element.editor?.extensionManager.extensions.find((entry) => entry.name === "collaboration")?.options
      .document;
    if (!doc) throw new Error("未挂载协作编辑器");
    const emit = doc.emit.bind(doc);
    const initial = doc.getText("source").toString();
    let firstWritten = false;
    let inside = false;
    doc.emit = (event, args) => {
      if (inside || event !== "afterAllTransactions") return emit(event, args);
      const now = performance.now;
      const browser: Window = window;
      const timeout = browser.setTimeout;
      let elapsed = now.call(performance);
      inside = true;
      // 只影响当前 Y.Doc 内的实际桥调度。首笔测成慢结算，后续计时器等显式 flush。
      performance.now = () => (elapsed += 50);
      // 首笔的自动保存也可能在本次事务内安排。它必须按原时限真正写盘。
      if (firstWritten)
        browser.setTimeout = (callback, ms, ...inputs) =>
          timeout(callback, ms !== undefined && ms >= 100 && ms <= 1500 ? 60_000 : ms, ...inputs);
      try {
        emit(event, args);
        firstWritten ||= doc.getText("source").toString() !== initial;
      } finally {
        performance.now = now;
        browser.setTimeout = timeout;
        inside = false;
      }
    };
  });
  return () =>
    prose.evaluate((element: EditorElement) => {
      const doc = element.editor?.extensionManager.extensions.find((entry) => entry.name === "collaboration")?.options
        .document;
      if (!doc) throw new Error("未挂载协作编辑器");
      return doc.getText("source").toString();
    });
}

export async function engineReady(page: Page): Promise<void> {
  try {
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  } catch (error) {
    const document = await page
      .evaluate(() => ({
        protocol: location.protocol,
        hasFragment: !!location.hash,
        readyState: window.document.readyState,
        hasEngineStatus: !!window.document.querySelector('[data-testid="engine-state"]'),
        hostAvailable: typeof window.huhuHost !== "undefined",
        resources: performance
          .getEntriesByType("resource")
          .map((entry) => ({ duration: entry.duration, type: (entry as PerformanceResourceTiming).initiatorType })),
      }))
      .catch(() => ({ unavailable: true }));
    await test
      .info()
      .attach("engine-ready-failure", { body: JSON.stringify(document), contentType: "application/json" });
    throw error;
  }
}

export async function waitForVaultSwitch(page: Page, target: string): Promise<void> {
  try {
    await expect
      .poll(() => page.evaluate(async () => (await window.huhuHost.vault?.state())?.path), { timeout: 20_000 })
      .toBe(target);
  } catch (error) {
    const status = await page.evaluate(() => {
      const menu = document.querySelector('[data-testid="vault-menu"]');
      const dialog = document.querySelector('[data-testid="svault-switch-dialog"][open]');
      return {
        menu: menu ? { closing: menu.hasAttribute("data-closing"), state: menu.getAttribute("data-state") } : null,
        switchDialog: dialog?.querySelector("h2")?.textContent ?? null,
        alert: dialog?.querySelector('[role="alert"]')?.textContent ?? null,
        dirtyCount: dialog?.querySelectorAll('[data-testid="svault-dirty-list"] li').length ?? 0,
      };
    });
    await test.info().attach("资料库切换状态", { body: JSON.stringify(status), contentType: "application/json" });
    throw new Error("切换资料库超时 " + JSON.stringify(status), { cause: error });
  }
  await expect(page.getByTestId("vault-name")).toHaveText(path.basename(target), { timeout: 20_000 });
  await engineReady(page);
}

export async function call<T>(
  page: Page,
  capability: string,
  input: object,
  intentKey?: string,
  requestTimeoutMs?: number,
): Promise<T> {
  return page.evaluate(
    async ({ capability, input, intentKey, requestTimeoutMs }) => {
      const endpoint = await window.huhuHost?.engine();
      const signal = requestTimeoutMs === undefined ? undefined : AbortSignal.timeout(requestTimeoutMs);
      const res = await fetch(`${endpoint?.baseUrl ?? ""}/api/v1/call`, {
        method: "POST",
        headers: {
          ...(endpoint?.host.token && { authorization: `Bearer ${endpoint.host.token}` }),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          capability,
          input,
          requestId: crypto.randomUUID(),
          idempotencyKey: crypto.randomUUID(),
          intentKey,
        }),
        ...(signal && { signal }),
      });
      const result = await res.json();
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data;
    },
    { capability, input, intentKey, requestTimeoutMs },
  );
}
