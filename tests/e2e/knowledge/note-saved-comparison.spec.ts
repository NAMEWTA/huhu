import { expect, test } from "@playwright/test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeItem } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("非 Git 库在当前笔记原位比较命名检查点与未保存源码，返回原选区且不恢复或落盘", async () => {
  const file = "B05-无仓库当前.md";
  const other = "B05-无仓库旁文.md";
  const paragraphs = Array.from({ length: 46 }, (_, i) => "第" + (i + 1) + "段真实正文。").join("\n\n") + "\n";
  const oldest = "# 当前笔记\n\n仅命名检查点保留的第一稿。\n\n" + paragraphs;
  const disk = "# 当前笔记\n\n当前磁盘的第二稿。\n\n" + paragraphs;
  const otherDisk = "# 另一个文件\n\n旁文独有内容。\n";
  const marker = "B05检查点未保存尾字";
  const title = "当前文命名检查点";
  const otherTitle = "旁文命名检查点";
  const { page, vault, close } = await openOwnedApp(
    {},
    withPluginChoices({ notes: true, versioning: true }, (root) => {
      writeFileSync(path.join(root, file), oldest);
      writeFileSync(path.join(root, other), otherDisk);
    }),
  );
  try {
    // This is the private fixture's user-visible repository, not HUHU's separate history store.
    expect(existsSync(path.join(vault, ".git"))).toBe(false);
    await engineReady(page);
    // Already-open synthetic fixture only: verify the actual renderer's
    // current Vault and loopback endpoint without returning any path, URL,
    // credential, endpoint token, or creating another connection.
    const ownedBoundary = await page.evaluate(async (expectedVault) => {
      const host = window.huhuHost;
      const current = await host?.vault?.state();
      const endpoint = await host?.engine();
      let localDesktopEndpoint = false;
      if (endpoint?.baseUrl) {
        try {
          const url = new URL(endpoint.baseUrl);
          const port = Number(url.port);
          localDesktopEndpoint =
            endpoint.host.kind === "desktop" &&
            url.protocol === "http:" &&
            url.hostname === "127.0.0.1" &&
            Number.isInteger(port) &&
            port > 0 &&
            port <= 65535;
        } catch {
          // Unknown endpoint is not a valid owned fixture.
        }
      }
      return { currentVaultMatches: current?.path === expectedVault, localDesktopEndpoint };
    }, vault);
    expect(ownedBoundary).toEqual({ currentVaultMatches: true, localDesktopEndpoint: true });
    await call(page, "settings.update", { patch: { editor: { autosave: false } } });
    type Entry = { id: string; path: string; title: string | null; source: string };
    const head = await call<{ text: string; version: string }>(page, "notes.read", { path: file });
    const otherHead = await call<{ text: string; version: string }>(page, "notes.read", { path: other });
    expect(head.text).toBe(oldest);
    expect(otherHead.text).toBe(otherDisk);
    const created = await call<Entry | null>(page, "history.checkpoint", {
      path: file,
      title,
      expectedVersion: head.version,
    });
    const decoy = await call<Entry | null>(page, "history.checkpoint", {
      path: other,
      title: otherTitle,
      expectedVersion: otherHead.version,
    });
    expect(created).toMatchObject({ path: file, title, source: "checkpoint", id: expect.any(String) });
    expect(decoy).toMatchObject({ path: other, title: otherTitle, source: "checkpoint", id: expect.any(String) });
    expect(created!.id).not.toBe("");
    expect(decoy!.id).not.toBe("");
    expect(decoy!.id).not.toBe(created!.id);
    const entryId = created!.id;
    await call(page, "notes.save", { path: file, text: disk, expectedVersion: head.version });
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(disk);
    // All deliberate fixture writes above are now complete. Observe from the
    // beginning of inspection, including reload/navigation; ordinary metadata reads are allowed.
    const writes: string[] = [];
    let matchingRead = 0;
    let otherRead = 0;
    page.on("request", (request) => {
      if (request.method() !== "POST" || !request.url().endsWith("/api/v1/call")) return;
      if (!request.headers()["content-type"]?.includes("application/json")) return;
      let body: unknown;
      try {
        body = request.postDataJSON();
      } catch {
        return;
      }
      if (!body || typeof body !== "object" || !("capability" in body) || typeof body.capability !== "string") return;
      if (["notes.save", "history.restore", "history.checkpoint"].includes(body.capability))
        writes.push(body.capability);
      if (body.capability !== "history.read") return;
      const input = "input" in body ? body.input : null;
      if (
        input &&
        typeof input === "object" &&
        "path" in input &&
        input.path === file &&
        "entryId" in input &&
        input.entryId === entryId &&
        "currentDocument" in input &&
        input.currentDocument === true
      ) {
        matchingRead++;
      } else {
        otherRead++;
      }
    });
    const timeline = (relative: string) => call<Entry[]>(page, "history.timeline", { path: relative });
    const named = (rows: Entry[]) =>
      rows
        .filter((row) => row.source === "checkpoint" || row.source === "restore")
        .map(({ id, path, title, source }) => ({ id, path, title, source }))
        .sort((a, b) => a.id.localeCompare(b.id));
    const revisions = await timeline(file);
    const otherRevisions = await timeline(other);
    const chosen = revisions.filter((row) => row.path === file && row.title === title);
    const otherChosen = otherRevisions.filter((row) => row.path === other && row.title === otherTitle);
    expect(chosen).toHaveLength(1);
    expect(chosen[0]!.id).toBe(entryId);
    expect(otherChosen).toHaveLength(1);
    expect(otherChosen[0]!.id).toBe(decoy!.id);
    expect(revisions.some((row) => row.path !== file || row.title === otherTitle)).toBe(false);
    expect(otherRevisions.some((row) => row.path !== other || row.title === title)).toBe(false);
    const namedBefore = [named(revisions), named(otherRevisions)];
    await page.reload();
    await engineReady(page);
    expect((await call<{ editor: { autosave: boolean } }>(page, "settings.get", {})).editor.autosave).toBe(false);
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(page, file).click();
    const doc = page.getByTestId("note-document");
    const toolbar = doc.getByTestId("note-toolbar");
    const sourceTab = toolbar.getByRole("tab", { name: "源码", exact: true });
    await sourceTab.click();
    const editor = doc.getByTestId("markdown-editor").locator(".cm-content").filter({ visible: true }).first();
    await expect(editor).toContainText("当前磁盘的第二稿");
    const details = toolbar.getByRole("button", { name: "文档详情", exact: true });
    if ((await details.getAttribute("aria-expanded")) === "false") await details.click();
    const inspector = page.getByTestId("note-inspector");
    await inspector.getByRole("button", { name: "版本历史", exact: true }).click();
    await expect(inspector.getByTestId("note-project-timeline")).toContainText("此知识库不是 Git 仓库");
    const saved = inspector.getByRole("button", { name: /^原位比较保存版本 当前文命名检查点 / });
    await expect(saved).toHaveCount(1);
    await expect(inspector).not.toContainText(otherTitle);
    const original = await editor.elementHandle();
    expect(original).not.toBeNull();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText(marker);
    await expect(editor).toContainText(marker);
    await page.keyboard.press("Shift+ArrowLeft");
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("字");
    const readPosition = () =>
      editor.evaluate((el) => {
        let node: Element | null = el;
        const positions: number[] = [];
        while (node && node.closest('[data-testid="note-document"]')) {
          if (node.scrollHeight > node.clientHeight + 1) positions.push(Math.round(node.scrollTop));
          node = node.parentElement;
        }
        return positions;
      });
    await expect.poll(async () => (await readPosition()).some((position) => position > 0)).toBe(true);
    const beforePosition = await readPosition();
    expect(beforePosition.some((position) => position > 0)).toBe(true);
    await saved.click();
    const comparison = page.getByTestId("note-timeline-comparison");
    await expect(comparison).toContainText("仅命名检查点保留的第一稿");
    await expect(comparison).toContainText("当前文稿（未保存）");
    await expect(comparison).toContainText(marker);
    await expect(comparison).not.toContainText("旁文独有内容");
    expect(matchingRead).toBeGreaterThan(0);
    expect(otherRead).toBe(0);
    await comparison.getByRole("button", { name: "返回文稿", exact: true }).click();
    await expect(comparison).toBeHidden();
    await expect(sourceTab).toHaveAttribute("aria-selected", "true");
    expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
    await expect.poll(() => editor.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("字");
    await expect.poll(readPosition).toEqual(beforePosition);
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+End");
    await expect(editor).toContainText("第46段真实正文。");
    await expect(editor).not.toContainText(marker);
    expect(readFileSync(path.join(vault, file), "utf8")).toBe(disk);
    expect(readFileSync(path.join(vault, other), "utf8")).toBe(otherDisk);
    expect(existsSync(path.join(vault, ".git"))).toBe(false);
    expect(matchingRead).toBeGreaterThan(0);
    expect(otherRead).toBe(0);
    expect([named(await timeline(file)), named(await timeline(other))]).toEqual(namedBefore);
    expect(writes).toEqual([]);
  } finally {
    await close();
  }
});
