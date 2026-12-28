import { chromium, expect, test, type Request } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatWebLocation } from "../../../packages/contracts/src/public-host.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeFolder } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const note = "直达正文.md";
function capability(request: Request) {
  if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return;
  const { capability, input } = request.postDataJSON() as {
    capability: string;
    input?: { path?: string; filter?: string };
  };
  if (
    capability === "vault.indexSnapshot" ||
    (capability === "notes.list" && input?.filter === "all") ||
    (input?.path === note && (capability === "notes.read" || capability === "notes.save"))
  )
    return capability;
}

test("Web 直达先读正文，附件索引在途可编辑，索引到达保留输入并可保存回读", async () => {
  const desktop = await openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (root) => {
      writeFileSync(join(root, note), "开头\n");
      mkdirSync(join(root, "资料目录"));
      writeFileSync(join(root, "资料目录", "附件.txt"), "目录计数");
    }),
  );
  try {
    await engineReady(desktop.page);
    await call(desktop.page, "settings.update", { patch: { editor: { autosave: false } } });
    const access = await createWebAccess(desktop.page, await startLocalHost(desktop.page), "A19 直达正文");
    const browser = await chromium.launch();
    const release = Promise.withResolvers<void>();
    try {
      const web = await browser.newPage();
      await connectWebWorkbench(web, access.link);
      const reads: string[] = [];
      await web.route("**/api/v1/call", async (route) => {
        const name = capability(route.request());
        if (name) reads.push(name);
        if (name === "vault.indexSnapshot") await release.promise;
        await route.continue();
      });
      await web.goto(access.origin + formatWebLocation({ module: "notes", target: note }));
      const prose = web.getByTestId("markdown-editor").locator(".ProseMirror");
      await expect(prose).toHaveText("开头", { timeout: 20_000 });
      await expect(prose).toBeEditable();
      expect(reads).toEqual(["notes.list", "notes.read", "vault.indexSnapshot"]);
      await prose.click();
      await web.keyboard.press("ControlOrMeta+End");
      await web.keyboard.insertText("续写");
      await expect(prose).toHaveText("开头续写");

      const index = web.waitForResponse((response) => capability(response.request()) === "vault.indexSnapshot");
      release.resolve();
      expect(await (await index).json()).toMatchObject({ ok: true });
      await expect(treeFolder(web, "资料目录")).toHaveAccessibleDescription("1 个文件（含子目录）");
      await expect(prose).toHaveText("开头续写");
      await expect(prose).toBeFocused();
      const saved = web.waitForResponse((response) => capability(response.request()) === "notes.save");
      await web.keyboard.press("ControlOrMeta+s");
      const receipt = (await (await saved).json()) as { ok: boolean; data?: { version: string } };
      expect(receipt.ok).toBe(true);
      const text = readFileSync(join(desktop.vault, note), "utf8");
      expect(text.trimEnd()).toBe("开头续写");
      const read = await call<{ text: string; version: string }>(desktop.page, "notes.read", { path: note });
      expect(read).toMatchObject({ text, version: receipt.data?.version });
      expect(reads.filter((name) => name === "notes.save")).toHaveLength(1);
    } finally {
      release.resolve();
      await browser.close();
    }
  } finally {
    await desktop.close();
  }
});
