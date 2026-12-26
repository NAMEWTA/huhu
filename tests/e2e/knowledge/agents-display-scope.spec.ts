import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DisplayRulePreferences } from "../../../packages/contracts/src/index.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { verifyMcpRead, type ToolResult } from "../../perf/mixed-protocol.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { treeSettled } from "../helpers/tree.js";
import { call, engineReady } from "./session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const query = "cedarvalley";
const allowed = "public.md";
const restricted = "Restricted/private.md";
type Entry = { path: string };
type Search = { indexing: boolean; hits: Entry[] };
const paths = (entries: Entry[]) => entries.map((entry) => entry.path).sort();

async function observeAccess(page: Page) {
  const { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  const vaultRule = { path: "Restricted", permissions: { recall: false } };
  expect(await call(page, "knowledge.policy.update", { expectedRevision: revision, vaultRule })).toMatchObject({
    vaultRules: [vaultRule],
  });
  for (const capability of ["vault.search", "vault.indexEntries"])
    await call(page, "gateway.update", { capability, exposed: true });
  const { url } = await call<{ url: string }>(page, "gateway.mcp.update", { enabled: true });
  expect(url).toBe(await page.evaluate(async () => (await window.huhuHost.engine()).baseUrl + "/mcp"));
  expect(new URL(url).hostname).toBe("127.0.0.1");
  const { token } = await call<{ token: string }>(page, "access.keys.create", {
    purpose: "tool",
    name: "组合二回环读取",
  });
  const session = await openMcpSession(url, token);
  async function rpc<T>(method: string, params: object = {}) {
    const request = mcpRpc(method, params);
    const response = await mcpRequest(url, token, request, session);
    expect(response.status).toBe(200);
    const reply = (await response.json()) as { id: string; result: T };
    expect(reply.id).toBe(request.id);
    return reply.result;
  }
  // A single credential and session must keep the same projection through every display-only change.
  return async () => {
    await expect
      .poll(async () => {
        const result = await call<Search>(page, "vault.search", { query });
        return result.indexing ? null : paths(result.hits);
      })
      .toEqual([restricted, allowed].sort());
    const { tools } = await rpc<{ tools: { name: string }[] }>("tools/list");
    const names = tools.map(({ name }) => name).sort();
    expect(names).toEqual(expect.arrayContaining(["vault_search", "vault_indexEntries"]));
    expect(names.some((name) => name.startsWith("vault_agents_"))).toBe(false);
    const index = paths(
      verifyMcpRead(await rpc<ToolResult<Entry[]>>("tools/call", { name: "vault_indexEntries", arguments: {} })),
    );
    expect(index).toContain(allowed);
    expect(index).not.toContain(restricted);
    expect(index.some((p) => p === ".agents" || p.startsWith(".agents/"))).toBe(false);
    const search = verifyMcpRead(
      await rpc<ToolResult<Search>>("tools/call", { name: "vault_search", arguments: { query } }),
    );
    expect(search.indexing).toBe(false);
    expect(paths(search.hits)).toEqual([allowed]);
    return { names, index };
  };
}

test("组合 2 自建技能在隐藏、暂显和清空规则后保留工作稿，受管来源及受限检索和工具集合不变", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await test.step("启动独立资料库并写入公私两组索引样本", () =>
    openOwnedApp(
      {},
      withPluginChoices({ notes: true, mcp: true }, (root) => {
        mkdirSync(join(root, "Restricted"));
        for (const file of [allowed, restricted]) writeFileSync(join(root, file), query + "\n");
      }),
    ));
  try {
    await test.step("等待引擎就绪", () => engineReady(page));
    await call(page, "settings.update", { patch: { editor: { autosave: false } } });
    const observe = await test.step("设置限制并建立同一 MCP 会话", () => observeAccess(page));
    const before = await test.step("记录初始检索、索引和工具集合", observe);
    const managed = ".agents/skills/huhu-guide/SKILL.md";
    const original = readFileSync(join(vault, managed));
    const personal = ".agents/skills/自建/SKILL.md";
    const saved = query + " 个人技能";
    const draft = saved + " 待保存的修订";
    const read = () => readFileSync(join(vault, personal), "utf8");
    const notes = page.getByRole("button", { name: "知识库", exact: true }).first();
    await test.step("打开知识库并等待目录稳定", async () => {
      await notes.click();
      await treeSettled(page);
    });
    const tree = page.getByTestId("notes-resource-tree");
    const row = (path: string) => tree.locator(`[role="treeitem"][data-item-path="${path}"]`);
    const expand = async (path: string) => {
      const folder = row(path);
      await expect(folder).toHaveAttribute("aria-expanded", /^(true|false)$/);
      if ((await folder.getAttribute("aria-expanded")) === "false") await folder.click();
      await expect(folder).toHaveAttribute("aria-expanded", "true");
    };
    const viewer = page.getByTestId("agents-text-view");
    const editor = viewer.locator(".cm-content[contenteditable=true]");
    await test.step("创建个人技能并核对首次保存", async () => {
      await row(".agents/").click();
      await row(".agents/skills/").click();
      await tree.getByTestId("agents-create-skill").click();
      const dialog = page.getByRole("dialog", { name: "新建个人技能" });
      await expect(dialog.getByRole("textbox", { name: "目录名" })).toHaveValue("自建");
      await dialog.getByRole("button", { name: "创建", exact: true }).click();
      await editor.click();
      await page.keyboard.insertText(saved);
      await editor.press("ControlOrMeta+s");
      await expect.poll(read).toBe(saved);
      await expect(viewer.getByTestId("save-state")).toHaveText("已保存");
    });
    await test.step("核对随包来源只读，重开个人技能并保留新草稿", async () => {
      await treeSettled(page);
      await expand(".agents/skills/huhu-guide/");
      await expect(row(managed)).toBeVisible();
      await row(managed).click();
      // The departing editor exposes both the origin and a save status until the selection resolves.
      await expect(viewer.getByRole("status")).toHaveText(["随包维护 · 只读"]);
      await expect(viewer.locator("pre")).toHaveText(original.toString("utf8"));
      await expect(viewer.getByTestId("note-save")).toHaveCount(0);
      await expect(viewer.locator(".cm-content")).toHaveCount(0);
      await expand(".agents/skills/自建/");
      await row(personal).click();
      await expect(editor).toHaveText(saved);
      await editor.press("ControlOrMeta+End");
      await page.keyboard.insertText(draft.slice(saved.length));
    });
    const checkDraft = async () => {
      await expect(editor).toBeVisible();
      await expect(editor).toHaveText(draft);
      await expect(viewer.getByTestId("note-save")).toBeEnabled();
      expect(read()).toBe(saved);
      expect(readFileSync(join(vault, managed)).equals(original)).toBe(true);
      expect(await observe()).toEqual(before);
    };
    await test.step("草稿未落盘，原件和权限保持不变", checkDraft);

    const rules = "/.agents/\n/" + allowed;
    const preferences = () => call<DisplayRulePreferences>(page, "notes.hidden.get", {});
    const editRules = async (clear: boolean) => {
      await page.getByRole("button", { name: "设置", exact: true }).first().click();
      await page.getByTestId("settings-nav-notes").click();
      const input = page.getByTestId("notes-display-rules-text");
      await expect(input).toHaveValue(clear ? rules : "");
      if (clear) await page.getByTestId("notes-display-rules-clear").click();
      else await input.fill(rules);
      await page.getByTestId("notes-display-rules-save").click();
      await expect(page.getByTestId("notes-display-rules-status")).toHaveText("已保存");
      expect((await preferences()).displayIgnore).toBe(clear ? "" : rules);
      // A settings visit must checkpoint the manual draft before we resume the same open editor.
      await expect.poll(() => call(page, "vault.agents.draft.get", { path: personal })).toMatchObject({ text: draft });
      expect(read()).toBe(saved);
      await notes.click();
      await treeSettled(page);
      await expect(viewer.getByTestId("note-draft-restore")).toHaveCount(0);
    };
    await test.step("隐藏技能与普通文件并回读规则", () => editRules(false));
    const hidden = await preferences();
    const toggle = tree.getByTestId("notes-hidden-toggle");
    await expect(toggle).toBeVisible();
    await expect(row(allowed)).toHaveCount(0);
    await expect(row(".agents/")).toHaveCount(0);
    await test.step("隐藏后核对草稿与授权", checkDraft);
    await toggle.click();
    await expect(row(allowed)).toBeVisible();
    await expect(row(".agents/")).toBeVisible();
    await test.step("临时显示后核对草稿与授权", checkDraft);
    expect(await preferences()).toEqual(hidden);
    await toggle.click();
    await expect(row(allowed)).toHaveCount(0);
    await test.step("清空隐藏规则并回读", () => editRules(true));
    await expect(toggle).toHaveCount(0);
    await expect(row(allowed)).toBeVisible();
    await expect(row(".agents/")).toBeVisible();
    await test.step("清空规则后核对草稿与授权", checkDraft);
    await test.step("提交并回读个人技能，确认随包原件和授权未变", async () => {
      await viewer.getByTestId("note-save").click();
      await expect.poll(read).toBe(draft);
      await expect(viewer.getByTestId("save-state")).toHaveText("已保存");
      expect(await observe()).toEqual(before);
      expect(readFileSync(join(vault, managed)).equals(original)).toBe(true);
    });
  } finally {
    await close();
  }
});
