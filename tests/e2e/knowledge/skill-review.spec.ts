import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import { openApp } from "../helpers/launch.js";
import { call, engineReady } from "./session-slow-bridge.js";

test("M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态", async () => {
  const privateText = "Synthetic original m10-private-fixture-e0a.";
  const desktop = await openApp({}, (vault) => writeFileSync(path.join(vault, "Evidence.md"), privateText));
  const { page, vault } = desktop;
  try {
    await engineReady(page);
    const source = await call<KnowledgeCapabilityOutput<"knowledge.sources.configure">>(
      page,
      "knowledge.sources.configure",
      {
        registration: { kind: "vault", path: "Evidence.md" },
        expectedRevision: "r0",
        permissions: { recall: true, evidence: true, export: true },
      },
    );
    const hits = await call<KnowledgeCapabilityOutput<"knowledge.search">>(page, "knowledge.search", {
      query: "m10-private-fixture",
      view: "raw",
    });
    await call(page, "memory.remember", {
      statement: "本地发布验证流程",
      type: "experience",
      scope: {},
      sourceRefs: [hits.hits[0]!.ref],
    });
    await page.getByRole("button", { name: "知识库", exact: true }).first().click();
    const memoryTab = page.getByRole("tablist", { name: "知识库视图" }).getByRole("tab", { name: "记忆", exact: true });
    await memoryTab.click();
    const memory = page.getByTestId("knowledge-memory");
    await memory.getByRole("row").filter({ hasText: "本地发布验证流程" }).dblclick();
    await memory.getByRole("button", { name: "新建技能草案…" }).click();
    const form = page.getByRole("dialog", { name: "从经验新建技能草案" });
    await form.getByLabel("技能名称").fill("本地检查");
    await form
      .getByLabel("技能 Markdown")
      .fill(
        [
          "## 适用场景\n验证发布。",
          "## 环境与前提\n使用测试环境。",
          "## 步骤\n检查工作目录。",
          "## 禁用条件\n缺少只读权限时停止。",
          "## 验证与成功判据\n检查退出状态。",
          "## 失败案例\n失败时读取检查报告。",
        ].join("\n\n"),
      );
    await form.getByRole("button", { name: "提交草案" }).click();
    await expect(form).toBeHidden();
    const detail = memory.getByRole("region", { name: "技能审核详情", exact: true });
    await expect(detail.getByRole("heading", { name: "本地检查" })).toBeVisible();
    await detail.getByRole("button", { name: "打开证据 1" }).click();
    await expect(detail.getByText(privateText, { exact: true })).toBeVisible();
    await detail.getByRole("button", { name: "批准并启用此版本" }).click();
    await page
      .getByRole("dialog", { name: "批准这个内容 hash？" })
      .getByRole("button", { name: "批准", exact: true })
      .click();
    await expect(detail.getByText(/批准版本 r/)).toBeVisible();
    const approved = await call<KnowledgeCapabilityOutput<"memory.skills.list">>(page, "memory.skills.list", {});
    const skill = approved.skills[0]!;
    const file = path.join(vault, ".huhu/knowledge/skill-drafts", skill.skillId, "SKILL.md");
    writeFileSync(file, readFileSync(file, "utf8").replace("检查工作目录。", "未经审核的改写。"));
    await memory.getByRole("button", { name: "刷新技能" }).click();
    await expect(detail.getByText(/工作副本有未批准的改动/)).toBeVisible();
    await detail.getByRole("button", { name: "对照批准版" }).click();
    await expect(detail.getByText("检查工作目录。", { exact: false })).toBeVisible();
    const exported = await call<KnowledgeCapabilityOutput<"memory.skills.export">>(page, "memory.skills.export", {
      skillId: skill.skillId,
      ...skill.approved,
    });
    expect(exported.contentHash).toBe(skill.approved?.contentHash);
    expect(exported.files[0]?.content).not.toContain(privateText);
    await call(page, "knowledge.sources.configure", {
      sourceId: source.sourceId,
      expectedRevision: source.configurationRevision,
      permissions: {},
    });
    // 授权变更会卸载旧的知识库视图，重新打开同一技能检查撤证后的状态。
    await expect(detail).toBeHidden();
    await memoryTab.click();
    await memory.getByRole("button", { name: "更多记忆功能" }).click();
    await page
      .getByRole("menu", { name: "更多记忆功能" })
      .getByRole("menuitem", { name: /^技能草案/ })
      .click();
    await memory.getByRole("button", { name: "刷新技能" }).click();
    const suspended = memory.getByRole("table", { name: "技能列表" }).getByRole("row").filter({ hasText: "本地检查" });
    await expect(suspended).toContainText("已停用");
    await suspended.click();
    await expect(detail.getByRole("heading", { name: "本地检查" })).toBeVisible();
    await expect(detail.getByText(/来源授权、修订或证据已不可用/)).toBeVisible();
    await expect(detail.getByRole("button", { name: "导出批准版" })).toHaveCount(0);
  } finally {
    await desktop.close();
  }
});
