import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DisplayRulePreferences } from "../../../packages/contracts/src/index.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { verifyMcpRead, type ToolResult } from "../../perf/mixed-protocol.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { treeItem, treeSettled } from "../helpers/tree.js";
import { graphSession, interruptibleGraphEvents } from "../helpers/versioning-graph-events.js";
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

// The active knowledge policy protects .agents from both Web subjects. Hold the
// first subject's real notes.read result until a different subject has logged in.
const priorFile = "首位访客.md";
const priorText = "只有先前会话拥有的笔记正文";
async function holdNoteRead(web: Page, saved: string, draft: string, treeHost: string) {
  return web.evaluateHandle(
    ({ path, text, saved, draft, treeHost, allowed }) => {
      const decode = Response.prototype.json;
      const gate = Promise.withResolvers<void>();
      let held = false;
      let delivered = false;
      let flashed = false;
      let observedControl = false;
      const forbidden = [saved, draft, ".agents/", "SKILL.md"];
      const stale = (value: string | null) => forbidden.some((token) => value?.includes(token));
      const attributes = ["title", "aria-label", "data-item-path"];
      const options = {
        subtree: true,
        childList: true,
        characterDataOldValue: true,
        attributeOldValue: true,
        attributeFilter: attributes,
      };
      const check = () => {
        // FileTree stamps both title and data-item-path inside a new shadow root after login.
        const roots: (HTMLElement | ShadowRoot)[] = [document.body];
        for (const host of document.querySelectorAll(treeHost)) {
          if (!host.shadowRoot) continue;
          observer.observe(host.shadowRoot, options);
          roots.push(host.shadowRoot);
        }
        for (const root of roots) {
          if (stale(root.textContent)) flashed = true;
          for (const node of root.querySelectorAll("[title],[aria-label],[data-item-path]")) {
            if (attributes.some((attr) => stale(node.getAttribute(attr)))) flashed = true;
            if (
              root instanceof ShadowRoot &&
              forbidden.includes(path) &&
              node.getAttribute("data-item-path") === allowed
            )
              observedControl = true;
          }
        }
      };
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (!record.target.isConnected) continue;
          if (stale(record.oldValue)) flashed = true;
          for (const node of record.addedNodes) {
            if (stale(node.textContent)) flashed = true;
            if (node instanceof Element && attributes.some((attr) => stale(node.getAttribute(attr)))) flashed = true;
          }
        }
        check();
      });
      Response.prototype.json = async function (this: Response) {
        const result = await decode.call(this);
        if (
          !held &&
          this.url.endsWith("/api/v1/call") &&
          result?.ok &&
          result.data?.path === path &&
          result.data.text === text
        ) {
          held = true;
          await gate.promise;
          delivered = true;
        }
        return result;
      };
      return {
        held: () => held,
        monitor(afterLogout: boolean) {
          observer.disconnect();
          // The first reader may see its own title and summary until logout.
          if (afterLogout) forbidden.push(path, path.slice(0, -3), text);
          check();
          observer.observe(document.body, options);
        },
        async finish() {
          Response.prototype.json = decode;
          gate.resolve();
          await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
          check();
          observer.disconnect();
          return { delivered, flashed, observedControl };
        },
      };
    },
    { path: priorFile, text: priorText, saved, draft, treeHost, allowed },
  );
}

function openReaderVault() {
  return openOwnedApp(
    {},
    withPluginChoices({ notes: true }, (root) => {
      writeFileSync(join(root, allowed), "公开对照正文");
      writeFileSync(join(root, priorFile), priorText);
    }),
  );
}

async function grantPriorFile(page: Page, subject: string) {
  const scope = { scopeId: "scope-skillreader" };
  await call(
    page,
    "knowledge.sources.configure",
    {
      registration: { kind: "vault", path: priorFile },
      expectedRevision: "r0",
      scope,
      permissions: { recall: true, evidence: true },
    },
    "b06-skill-control",
  );
  const { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
  await call(page, "knowledge.policy.update", {
    expectedRevision: revision,
    grants: [{ subject, scope, purposes: ["recall", "evidence"] }],
  });
  const resources = { "knowledge.scopes": [scope.scopeId] };
  const policy = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
    resources,
  });
  await call(page, "gateway.policy.update", {
    resources,
    expectedRevision: policy.revision,
    catalogRevision: policy.catalogRevision,
  });
}

test("B06 同一凭证撤回单项授权，重挂等待列表时不回闪旧标签", async () => {
  test.setTimeout(100_000);
  const { page, close } = await openReaderVault();
  let browser: Browser | undefined;
  const release = Promise.withResolvers<void>();
  try {
    await engineReady(page);
    const access = await createWebAccess(page, await startLocalHost(page), "单项授权读者");
    await grantPriorFile(page, access.id);
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, locale: "zh-CN" });
    await connectWebWorkbench(web, access.link);
    const session = await graphSession(web, access.origin);
    await web.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeItem(web, allowed).click();
    const editor = web.getByTestId("markdown-editor");
    await expect(editor).toContainText("公开对照正文");
    await treeItem(web, priorFile).click();
    await expect(editor).toContainText(priorText);
    const tabs = web.getByTestId("document-tabs");
    const previous = tabs.getByRole("tab", { name: priorFile.slice(0, -3), exact: true });
    await expect(previous).toHaveAttribute("title", priorFile);
    const old = await previous.elementHandle();
    let held = false;
    const pattern = "**/api/v1/call";
    await web.route(pattern, async (route) => {
      const data = route.request().postDataJSON() as { capability?: string; input?: { filter?: string } } | null;
      if (data?.capability !== "notes.list" || data.input?.filter !== "all") return route.continue();
      const response = await route.fetch();
      const answer = await response.json();
      if (answer.ok && Array.isArray(answer.data)) {
        const visible = paths(answer.data);
        if (visible.includes(allowed) && !visible.includes(priorFile)) {
          held = true;
          await release.promise;
        }
      }
      await route.fulfill({ response });
    });
    const { revision } = await call<{ revision: string }>(page, "knowledge.policy.read", {});
    await call(page, "knowledge.policy.update", { expectedRevision: revision, grants: [] });
    await expect.poll(() => held).toBe(true);
    await expect.poll(() => old.evaluate((node) => node.isConnected)).toBe(false);
    await expect(web.getByTestId("notes-module")).toBeVisible();
    expect(await graphSession(web, access.origin)).toEqual(session);
    await expect(previous).toHaveCount(0);
    await expect(tabs.locator('[title="' + priorFile + '"]')).toHaveCount(0);
    await expect(web.locator("body")).not.toContainText(priorText);
    release.resolve();
    await expect(tabs.getByRole("tab", { name: "public", exact: true })).toBeVisible();
    await expect(treeItem(web, priorFile)).toHaveCount(0);
    await expect(previous).toHaveCount(0);
    await treeItem(web, allowed).click();
    await expect(editor).toContainText("公开对照正文");
  } finally {
    release.resolve();
    await browser?.close();
    await close();
  }
});

test("B06 组合 2 受邀端不能查看技能，撤权后迟到的笔记不串给新主体，桌面草稿仍在", async () => {
  test.setTimeout(120_000);
  const { page, vault, close } = await openReaderVault();
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    await call(page, "settings.update", { patch: { editor: { autosave: false } } });
    const listener = await startLocalHost(page);
    const first = await createWebAccess(page, listener, "第一位笔记读者");
    const next = await createWebAccess(page, listener, "仅普通笔记");
    const personal = ".agents/skills/自建/SKILL.md";
    const saved = "技能已存私有文本";
    const draft = "仅桌面未提交的修订";
    const tree = (host: Page) => host.getByTestId("notes-resource-tree");
    const row = (host: Page, path: string) => tree(host).locator('[role="treeitem"][data-item-path="' + path + '"]');
    const openSkills = async (host: Page) => {
      await host.getByRole("button", { name: "知识库", exact: true }).first().click();
      await treeSettled(host);
      for (const path of [".agents/", ".agents/skills/"]) {
        const folder = row(host, path);
        await expect(folder).toHaveAttribute("aria-expanded", /^(true|false)$/);
        if ((await folder.getAttribute("aria-expanded")) === "false") await folder.click();
        await expect(folder).toHaveAttribute("aria-expanded", "true");
      }
    };
    await openSkills(page);
    await tree(page).getByTestId("agents-create-skill").click();
    const dialog = page.getByRole("dialog", { name: "新建个人技能" });
    await expect(dialog.getByRole("textbox", { name: "目录名" })).toHaveValue("自建");
    await dialog.getByRole("button", { name: "创建", exact: true }).click();
    const local = page.getByTestId("agents-text-view");
    const editor = local.locator(".cm-content[contenteditable=true]");
    await editor.click();
    await page.keyboard.insertText(saved);
    await editor.press("ControlOrMeta+s");
    await expect(local.getByTestId("save-state")).toHaveText("已保存");
    await expect.poll(() => readFileSync(join(vault, personal), "utf8")).toBe(saved);
    await editor.press("ControlOrMeta+End");
    await page.keyboard.insertText(draft);
    const checkLocal = async () => {
      await expect(editor).toBeVisible();
      await expect(editor).toHaveText(saved + draft);
      await expect(local.getByTestId("save-state")).toHaveText("未保存");
      await expect(local.getByTestId("note-save")).toBeEnabled();
      expect(readFileSync(join(vault, personal), "utf8")).toBe(saved);
    };
    await checkLocal();

    await grantPriorFile(page, first.id);
    // Policy changes remount Notes. Restored skill tabs are metadata only.
    // Reacquire the path through the owner's tree before continuing to edit.
    await expect(page.getByTestId("file-card")).toHaveAttribute("data-viewer", "protected");
    await expect(page.getByTestId("file-card")).not.toContainText(draft);
    await expect(page.getByTestId("file-card")).not.toContainText(saved);
    await expect
      .poll(() => call(page, "vault.agents.draft.get", { path: personal }))
      .toMatchObject({ text: saved + draft });
    await openSkills(page);
    const personalFolder = row(page, ".agents/skills/自建/");
    await expect(personalFolder).toHaveAttribute("aria-expanded", /^(true|false)$/);
    if ((await personalFolder.getAttribute("aria-expanded")) === "false") await personalFolder.click();
    await row(page, personal).click();
    await expect(editor).toHaveText(saved);
    await local.getByTestId("note-draft-restore").click();
    await checkLocal();
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({ viewport: { width: 1360, height: 900 }, locale: "zh-CN" });
    const stream = await interruptibleGraphEvents(web);
    await connectWebWorkbench(web, first.link);
    const previous = await graphSession(web, first.origin);
    const deniedSkill = async () => {
      await expect(treeItem(web, allowed)).toBeVisible();
      await expect(
        tree(web).locator('[data-item-path^=".agents/"], [title*=".agents/"], [title=".agents"]'),
      ).toHaveCount(0);
      await expect(web.locator("body")).not.toContainText(saved);
      await expect(web.locator("body")).not.toContainText(draft);
      await deniedRead("vault.agents.readText", personal);
    };
    const deniedRead = async (capability: string, path: string) => {
      const denied = await web.request.post(first.origin + "/api/v1/call", {
        headers: { origin: first.origin },
        data: {
          capability,
          input: { path },
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        },
      });
      try {
        expect(denied.ok()).toBe(true);
        const reply = await denied.json();
        expect(reply).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
        expect(reply).not.toHaveProperty("data");
        for (const token of [personal, saved, draft, priorFile, priorText])
          expect(JSON.stringify(reply)).not.toContain(token);
      } finally {
        await denied.dispose();
      }
    };
    await web.getByRole("button", { name: "知识库", exact: true }).first().click();
    await treeSettled(web);
    await deniedSkill();
    const entry = treeItem(web, priorFile);
    await expect(entry).toBeVisible();
    await stream.reconnect();
    await expect(entry).toBeVisible();
    expect(await graphSession(web, first.origin)).toEqual(previous);
    const treeHost = await entry.evaluate((node) => {
      const root = node.getRootNode();
      if (!(root instanceof ShadowRoot)) throw new Error("未找到文件树");
      return root.host.localName;
    });
    const pending = await holdNoteRead(web, saved, draft, treeHost);
    let observed;
    try {
      await entry.click();
      await expect.poll(() => pending.evaluate((probe) => probe.held())).toBe(true);
      await stream.interrupt(async () => {
        await pending.evaluate((probe) => probe.monitor(false));
        expect(await call(page, "access.keys.revoke", { id: first.id })).toEqual({ revoked: true });
        await checkLocal();
      });
      await expect(web.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 });
      await pending.evaluate((probe) => probe.monitor(true));
      const expired = await web.request.get(first.origin + "/api/v1/bootstrap");
      try {
        expect(expired.status()).toBe(401);
      } finally {
        await expired.dispose();
      }
      const key = new URLSearchParams(new URL(next.link).hash.slice(1)).get("key");
      if (!key) throw new Error("缺少新测试会话的访问密钥");
      const login = web.getByLabel("网页访问密钥", { exact: true });
      await login.fill(key);
      await login.press("Enter");
      await engineReady(web);
      const current = await graphSession(web, next.origin);
      expect(current.vaultInstance === previous.vaultInstance).toBe(true);
      expect(current.sessionId !== previous.sessionId && current.draftScopeId !== previous.draftScopeId).toBe(true);
      await web.getByRole("button", { name: "知识库", exact: true }).first().click();
      await treeItem(web, allowed).click();
      await expect(web.getByTestId("markdown-editor")).toContainText("公开对照正文");
      await deniedSkill();
      await expect(entry).toHaveCount(0);
    } finally {
      observed = await pending.evaluate((probe) => probe.finish());
      await pending.dispose();
    }
    await deniedRead("notes.read", priorFile);
    await expect(web.locator("body")).not.toContainText(priorFile.slice(0, -3));
    await expect(web.locator("body")).not.toContainText(priorText);
    expect(observed).toEqual({ delivered: true, flashed: false, observedControl: true });
    await expect(entry).toHaveCount(0);
    await expect(web.getByTestId("agents-text-view")).toHaveCount(0);
    await expect(web.getByTestId("note-draft-restore")).toHaveCount(0);
    await expect(web.getByTestId("markdown-editor")).toContainText("公开对照正文");
    await checkLocal();
  } finally {
    await browser?.close();
    await close();
  }
});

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
