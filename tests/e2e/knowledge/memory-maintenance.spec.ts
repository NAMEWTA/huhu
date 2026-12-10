import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityInput, KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M7b 桌面显示整理预算和运行结果并保留人工锁定核心项", async () => {
  const statement = "星港客户端采用 Qt6。";
  const model = createServer(async (request, response) => {
    for await (const _chunk of request) {
      // Read the real request before returning the fixed response.
    }
    response.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ candidates: [] }) } }],
        usage: { prompt_tokens: 32, completion_tokens: 8, total_tokens: 40 },
      }),
    );
  });
  model.listen(0, "127.0.0.1");
  await once(model, "listening");
  const address = model.address();
  if (!address || typeof address === "string") throw new Error("整理模型夹具启动失败");
  let desktop: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    desktop = await openApp({}, (vault) => writeFileSync(path.join(vault, "决定.md"), statement));
    const { page } = desktop;
    await engineReady(page);
    await call(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: "决定.md" },
        expectedRevision: "r0",
        permissions: { recall: true, evidence: true, extract: true, model: true },
      },
      "m7b-source",
    );
    const raw = await call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", { view: "raw", query: "Qt6" });
    const saved = await call<KnowledgeCapabilityOutput<"memory.remember">>(
      page,
      "memory.remember",
      {
        statement,
        type: "decision",
        scope: {},
        sourceRefs: [raw.hits[0]!.ref],
        core: true,
        locked: true,
      } satisfies KnowledgeCapabilityInput<"memory.remember">,
      "m7b-locked",
    );
    await call(page, "knowledge.model.configure", { enabled: true, expectedRevision: null, endpoint: "http://127.0.0.1:" + address.port, model: "maintenance-fixture", maintenanceDailyTokens: 4000, maintenanceBatchSize: 6 });

    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const notes = page.getByTestId("notes-module");
    await notes.getByText("记忆", { exact: true }).first().click();
    await notes.getByRole("button", { name: "立即整理", exact: true }).click();
    const historyTrigger = notes.getByRole("button", { name: "整理记录", exact: true });
    await expect(historyTrigger).toBeVisible();
    await historyTrigger.click();
    const history = page.getByRole("dialog", { name: "整理记录", exact: true });
    await expect(history.getByText("整理完成，记忆无需改动", { exact: true })).toBeVisible();
    const usage = history.getByText("本次 40 / 4000 tokens · 1 次调用 · 今日 40 / 4000 tokens");
    await expect(usage).toBeHidden();
    await history
      .locator("summary")
      .filter({ hasText: /^技术详情$/ })
      .click();
    await expect(usage).toBeVisible();
    await expect(history.getByText("人工锁定或编辑的记忆已保留")).toBeVisible();
    expect(await call(page, "knowledge.read", { ref: saved.ref })).toMatchObject({ content: statement, ref: saved.ref });
    expect(await call(page, "knowledge.context.get", {})).toMatchObject({ items: [{ ref: saved.ref }] });
  } finally {
    await desktop?.close();
    model.closeAllConnections();
    await new Promise<void>((resolve) => model.close(() => resolve()));
  }
});
