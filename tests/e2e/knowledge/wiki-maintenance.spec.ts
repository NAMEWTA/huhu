import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import type { WikiPages } from "../../../plugins/notes/src/shared/wiki.js";
import { wikiModel, wikiReply } from "../../../plugins/notes/test/fixtures/wiki-model.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";
import { waitForWikiBuild } from "./wiki-build.js";

test("M9b Wiki 从版本面板恢复受权修订并保留人工段落", async () => {
  test.setTimeout(90_000);
  let revised = false;
  const provider = await wikiModel((request) => {
    const reply = wikiReply(request);
    if (revised && request.stage === "extractor" && reply && "facts" in reply && reply.facts) {
      for (const fact of reply.facts) fact.statement = "铜湾允许通行。";
    }
    return reply;
  });
  try {
    const { page, vault, close } = await openApp({}, (root) => {
      writeFileSync(path.join(root, "source.md"), "铜湾目前开放。\n");
    });
    try {
      await engineReady(page);
      const source = await call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
        page,
        "knowledge.sources.configure",
        {
          registration: { kind: "vault", path: "source.md" },
          expectedRevision: "r0",
          permissions: { wiki: true, model: true, recall: true, evidence: true },
        },
        "m9b-wiki-source",
      );
      await call(page, "knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint: provider.endpoint,
        model: "wiki-fixture",
      });
      const initial = await call<KnowledgeCapabilityOutput<"wiki.compile">>(page, "wiki.compile", {}, "m9b-first");
      await waitForWikiBuild(page, 1, initial);
      const pages = await call<WikiPages>(page, "wiki.pages", {});
      const first = pages.pages.find(({ title }) => title === "铜湾")!;
      const note = await call<{ text: string; version: string }>(page, "notes.read", { path: first.path });
      await call(page, "notes.save", {
        path: first.path,
        expectedVersion: note.version,
        text: note.text + "\n保留这段人工记录。\n",
      });
      const history = () => call<KnowledgeCapabilityOutput<"wiki.history">>(page, "wiki.history", { pageId: first.id });
      const [authored] = await history();
      expect(authored!.revision).not.toBe(first.revision);

      revised = true;
      await page.getByRole("button", { name: "知识库", exact: true }).first().click();
      await page.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: "Wiki" }).click();
      const wiki = page.getByRole("tabpanel", { name: "Wiki", exact: true });
      await wiki.getByRole("navigation", { name: "Wiki 目录" }).getByRole("button", { name: "构建状态" }).click();
      await wiki.getByRole("button", { name: "完整重建…" }).click();
      const rebuild = page.getByRole("dialog", { name: "完整重建 Wiki" });
      await expect(rebuild.getByRole("button", { name: "取消" })).toBeFocused();
      await rebuild.getByRole("button", { name: "开始重建" }).click();
      await waitForWikiBuild(page, 1, { after: initial.occurrenceId });
      await expect.poll(() => readFileSync(path.join(vault, first.path), "utf8")).toContain("铜湾允许通行。");
      const rebuilt = await history();
      expect(rebuilt).toMatchObject([
        { current: true },
        { current: false, ref: authored!.ref },
        { current: false, ref: first.ref },
      ]);
      await wiki.getByRole("navigation", { name: "Wiki 目录" }).getByRole("button", { name: "总览" }).click();
      await wiki
        .getByRole("navigation", { name: "Wiki 目录" })
        .getByRole("button", { name: "铜湾", exact: true })
        .click();
      await wiki.getByRole("button", { name: "版本比较" }).click();
      const revision = wiki.getByLabel("历史修订", { exact: true });
      await expect(revision).toHaveValue(authored!.revision);
      await revision.selectOption(first.revision);
      await expect(revision).toHaveValue(first.revision);
      await wiki.getByRole("button", { name: "恢复此修订…" }).click();
      const restore = page.getByRole("dialog", { name: "恢复 Wiki 修订" });
      await expect(restore.getByRole("button", { name: "取消" })).toBeFocused();
      await restore.getByRole("button", { name: "发布恢复版本" }).click();
      await expect(restore).toBeHidden();
      await expect.poll(() => readFileSync(path.join(vault, first.path), "utf8")).toContain("铜湾目前开放。");
      expect(readFileSync(path.join(vault, first.path), "utf8")).toContain("保留这段人工记录。");
      expect(readFileSync(path.join(vault, first.path), "utf8")).not.toContain("铜湾允许通行。");
      const versions = await history();
      expect(versions[0]).toMatchObject({ current: true, reason: "恢复历史生成区" });
      expect(versions[0]!.revision).not.toBe(first.revision);
      expect(versions[0]!.revision).not.toBe(rebuilt[0]!.revision);
      await call(
        page,
        "knowledge.sources.configure",
        { sourceId: source.sourceId, expectedRevision: source.configurationRevision, permissions: {} },
        "m9b-withdraw",
      );
      await expect(
        call(
          page,
          "wiki.restore",
          { ref: rebuilt[0]!.ref, expectedRevision: versions[0]!.revision },
          "m9b-withdrawn-restore",
        ),
      ).rejects.toThrow("NOT_FOUND");
    } finally {
      await close();
    }
  } finally {
    await provider.close();
  }
});
