import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { _electron as electron, chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { newId } from "../../../packages/contracts/src/ids.js";
import type { KnowledgeCapabilityOutput } from "../../../packages/contracts/src/knowledge-capabilities.js";
import {
  mcpRequest,
  mcpRpc,
  openMcpSession,
  openRecoverableMcpSession,
} from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { localUpstream } from "../../../plugins/mcp/test/fixtures/mcp-upstream.js";
import { loopbackOAuth } from "../../../plugins/mcp/test/fixtures/mcp-oauth.js";
import { openOwnedApp as openApp, root, rmTree, USER_DATA_ARG, withPluginChoices } from "../helpers/launch.js";
import { openModuleFromDrawer } from "../helpers/workbench-navigation.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";
import { fixtureProcessRunning } from "../../../plugins/homecli/test/fixtures/core-cli.js";

test.use({ trace: "off", screenshot: "off", video: "off" });

type Source = { sourceId: string; revision: number; enabled: boolean; namespace: string };
type Catalog = {
  policyRevision: number;
  catalogRevision: number;
  entries: { sourceId: string; upstreamIdentity: string; publicKey: string }[];
};
const stdioFixture = path.resolve(import.meta.dirname, "../../fixtures/mcp-stdio.cjs");

async function openMcp(page: Page) {
  await engineReady(page);
  await page.getByRole("button", { name: "MCP 管理", exact: true }).first().click();
  await expect(page.getByTestId("mcp-module")).toBeVisible();
}

async function fromWorkbench<T>(page: Page, name: string, input: object): Promise<T> {
  if (!(await page.getByTestId("gateway-module").isVisible())) {
    await page.getByTestId("rail-module-gateway").click();
    await page.getByRole("tab", { name: "服务端" }).click();
  }
  const bench = page.getByRole("group", { name: "开发者测试台", exact: true });
  const toggle = bench.getByRole("button", { name: "开发者测试台" });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await bench.getByRole("textbox", { name: "测试台", exact: true }).fill(name);
  await page.getByRole("textbox", { name: "调用参数 JSON" }).fill(JSON.stringify(input));
  await page.getByTestId("bench-invoke").click();
  const result = page.getByTestId("bench-result");
  await expect(result).toHaveAttribute("data-ok", "true");
  return JSON.parse((await result.locator("pre").textContent())!) as T;
}

const sourceRef = (source: Source) => ({ sourceId: source.sourceId, expectedRevision: source.revision });

async function publication(
  page: Page,
  catalog: Catalog,
  sourceId: string,
  upstreamIdentity: string,
  selected: boolean,
) {
  await fromWorkbench(page, "mcp.policy.update", {
    expectedCatalogRevision: catalog.catalogRevision,
    expectedPolicyRevision: catalog.policyRevision,
    choices: [{ sourceId, upstreamIdentity, selected }],
  });
}

async function openClient(page: Page, token: string) {
  const status = await call<{ mcp: { url: string } }>(page, "gateway.get", {});
  const endpoint = status.mcp.url;
  const session = await openMcpSession(endpoint, token);
  return async (method: string, input: object = {}) => {
    const response = await mcpRequest(endpoint, token, mcpRpc(method, input), session);
    expect(response.status).toBe(200);
    return response.json();
  };
}

function events(journal: string): { type: string; name?: string; args?: object; pid?: number; helperPid?: number }[] {
  return readFileSync(journal, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

function launch(vault: string) {
  return electron.launch({ args: [root, "--no-sandbox", USER_DATA_ARG], env: { ...process.env, HUHU_VAULT: vault } });
}

test("UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ ssh: true, mcp: true }));
  let browser: Browser | undefined;
  try {
    await openMcp(page);
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    const filter = page.getByRole("textbox", { name: "筛选能力" });
    const policy = page.getByRole("region", { name: "工具开放策略" });
    await filter.fill("ux14-no-matching-capability");
    await expect(policy.getByText("没有匹配的能力", { exact: true })).toBeVisible();
    await expect(policy.getByRole("checkbox", { name: "选择全部匹配项" })).toBeDisabled();
    const capabilities = ["notes.list", "notes.read"];
    for (const capability of capabilities) {
      await filter.fill(capability);
      await policy.getByRole("checkbox", { name: `选择 ${capability}`, exact: true }).check();
    }
    await expect(policy.getByRole("status").filter({ hasText: "选中 2 项" })).toBeVisible();
    await expect(policy.getByRole("button", { name: "关闭所选" })).toBeDisabled();
    await policy.getByRole("button", { name: "开放所选" }).click();
    const grant = page.getByRole("dialog", { name: "开放所选" });
    await expect(grant.getByRole("listitem")).toHaveCount(2);
    await grant.getByRole("button", { name: "保存选择" }).click();
    await expect(policy.getByRole("status").filter({ hasText: "已保存 2 项工具选择" })).toBeVisible();
    await expect(policy.locator('[data-cap="notes.read"]')).toContainText("服务已关闭");

    await call(page, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "UX14 fixture",
    });
    const rpc = await openClient(page, token);
    const { result: listed } = await rpc("tools/list");
    const cached = listed.tools.find(({ name }: { name: string }) => name === "notes_list");
    expect(cached).toBeDefined();
    expect((await rpc("tools/call", { name: cached.name, arguments: {} })).result.structuredContent.data).toEqual(
      expect.any(Array),
    );

    const access = await createWebAccess(page, await startLocalHost(page), "MCP 功能");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await connectWebWorkbench(web, access.link);
    await openModuleFromDrawer(web, "MCP 管理");
    await web.getByRole("tab", { name: "工具目录", exact: true }).click();
    await web.getByRole("textbox", { name: "筛选能力" }).fill("notes.list");
    const webPolicy = web.getByRole("region", { name: "工具开放策略" });
    await expect(webPolicy.getByText(/请在桌面工作台更改授权/)).toBeVisible();
    const webGrant = webPolicy.getByRole("switch", { name: "暴露 notes.list" });
    await expect(webGrant).toBeChecked();
    await expect(webGrant).toBeDisabled();
    await browser.close();
    browser = undefined;

    for (const capability of capabilities) {
      await filter.fill(capability);
      await policy.getByRole("checkbox", { name: `选择 ${capability}`, exact: true }).check();
    }
    const revokeButton = policy.getByRole("button", { name: "关闭所选" });
    await revokeButton.click();
    const revoke = page.getByRole("dialog", { name: "关闭所选" });
    await expect(revoke.getByRole("button", { name: "取消" })).toBeFocused();
    await expect(revoke.getByRole("listitem")).toHaveCount(2);
    await revoke.getByRole("button", { name: "保存选择" }).click();
    await expect(revoke).toBeHidden();
    const denied = (await rpc("tools/call", { name: cached.name, arguments: {} })).result;
    expect(denied.isError).toBe(true);
    expect(JSON.parse(denied.content[0].text)).toMatchObject({ code: "CAPABILITY_NOT_EXPOSED" });
    expect((await rpc("tools/list")).result.tools).not.toContainEqual(expect.objectContaining({ name: cached.name }));

    const host = await call<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "UX14 撤销主机",
      host: "ssh-fixture.invalid",
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    });
    const resources = { "ssh.hosts": [host.hostId] };
    const preview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: preview.revision,
      catalogRevision: preview.catalogRevision,
    });
    expect(await call(page, "gateway.get", {})).toMatchObject({ toolAccess: { resources } });
    await call(page, "plugins.setEnabled", { id: "ssh", enabled: false });
    await filter.fill("ssh.hosts.list");
    const unavailable = policy.locator('[data-cap="ssh.hosts.list"]');
    await expect(unavailable).toContainText("模块已停用");
    await expect(unavailable.getByRole("switch")).toBeDisabled();
    await page.getByRole("tab", { name: "服务与策略", exact: true }).click();
    const hosts = page.getByRole("form", { name: "允许外部工具访问的 SSH 主机" });
    await expect(hosts).toContainText("SSH 模块已停用。");
    const unavailableHost = hosts.getByRole("checkbox", { name: "主机不可用 · …" + host.hostId.slice(-6) });
    await expect(unavailableHost).toBeChecked();
    await unavailableHost.uncheck();
    await hosts.getByRole("button", { name: "保存主机授权" }).click();
    await expect(hosts).toContainText("已保存 SSH 主机授权");
    await expect(unavailableHost).toHaveCount(0);
    expect(await call(page, "gateway.get", {})).toMatchObject({ toolAccess: { resources: { "ssh.hosts": [] } } });

    expect(
      await page.evaluate((location) => window.huhuHost.vault.open(location, { kind: "open", readOnly: true }), vault),
    ).toMatchObject({ ok: true });
    await page.reload();
    await openMcp(page);
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    await expect(
      policy.getByRole("status").filter({ hasText: "资料库以只读方式打开，可以查看已有授权。" }),
    ).toBeVisible();
    await filter.fill("notes.list");
    await expect(policy.getByRole("switch", { name: "暴露 notes.list" })).toBeDisabled();
  } finally {
    await browser?.close();
    await close();
  }
});

test("U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致", async () => {
  test.setTimeout(65_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ mcp: true }));
  const upstreams: Awaited<ReturnType<typeof localUpstream>>[] = [];
  const releaseFailure = Promise.withResolvers<void>();
  try {
    await openMcp(page);
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    const panel = page.getByRole("region", { name: "工具开放策略" });
    const directory = panel.getByRole("table", { name: "MCP 能力目录" });
    await expect(directory).toHaveCount(1);
    await expect(directory.locator('[data-tool-source^="external:"]')).toHaveCount(0);
    const filter = panel.getByRole("textbox", { name: "筛选能力" });
    await filter.fill("u08-不存在");
    await expect(directory.getByRole("columnheader", { name: "能力名称", exact: true })).toBeVisible();
    await expect(directory.getByTestId("cap-row")).toHaveCount(0);
    await expect(panel.getByText("没有匹配的能力", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "清除筛选", exact: true }).click();

    async function addSource(index: number) {
      const upstream = await localUpstream("streamable-http");
      upstreams.push(upstream);
      const source = await call<Source>(page, "mcp.sources.create", {
        displayName: `U08 来源 ${index}`,
        namespace: `u08_fixture_${index}`,
        configuration: {
          transport: "streamable-http",
          url: upstream.url,
          headers: {},
          authentication: { kind: "none" },
        },
      });
      const enabled = await call<Source>(page, "mcp.sources.setEnabled", { ...sourceRef(source), enabled: true });
      await call(page, "mcp.sources.check", sourceRef(enabled));
      return source;
    }
    const first = await addSource(1);
    const cli = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const readCliCatalog = () =>
      promisify(execFile)(process.execPath, [
        cli,
        "call",
        "mcp.catalog.list",
        "--vault",
        vault,
        "--input-json",
        JSON.stringify({ sourceId: first.sourceId }),
        "--json",
      ]);
    await expect(readCliCatalog()).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining('"code":"CAPABILITY_NOT_EXPOSED"'),
    });
    await call(page, "gateway.update", { capability: "mcp.catalog.list", exposed: true });
    await filter.fill("u08_fixture");
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);
    const badge = directory.locator('span[title="U08 来源 1"]');
    await expect(badge).toHaveCSS("text-overflow", "ellipsis");
    await addSource(2);
    await expect(directory.getByTestId("cap-row")).toHaveCount(2);

    await panel.getByRole("button", { name: "来源", exact: true }).click();
    const sources = page.getByRole("dialog", { name: "按来源筛选" });
    await sources.getByRole("checkbox", { name: "U08 来源 1" }).check();
    await expect(directory.getByTestId("cap-row")).toHaveCount(2);
    await sources.getByRole("button", { name: "应用", exact: true }).click();
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);
    await panel.getByRole("button", { name: "来源", exact: true }).click();
    await sources.getByRole("checkbox", { name: "U08 来源 2" }).check();
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);
    await sources.getByRole("button", { name: "应用", exact: true }).click();
    await expect(directory.getByTestId("cap-row")).toHaveCount(2);
    await panel.getByRole("button", { name: "移除筛选 U08 来源 2" }).click();
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);
    await panel.getByRole("button", { name: "状态", exact: true }).click();
    const states = page.getByRole("dialog", { name: "按状态筛选" });
    await states.getByRole("checkbox", { name: "已关闭", exact: true }).check();
    await states.getByRole("checkbox", { name: "已开放", exact: true }).check();
    await states.getByRole("button", { name: "应用", exact: true }).click();
    await panel.getByRole("button", { name: "移除筛选 已开放" }).click();
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);

    const external = directory.getByRole("switch", { name: "暴露 u08_fixture_1__echo", exact: true });
    let failNext = true;
    await page.route("**/api/v1/call", async (route) => {
      if (!failNext || route.request().postDataJSON()?.capability !== "mcp.policy.update") return route.continue();
      failNext = false;
      await releaseFailure.promise;
      await route.fulfill({ json: { ok: false, error: { code: "VERSION_CONFLICT", message: "夹具冲突" } } });
    });
    await external.click();
    await expect(external).toBeChecked();
    await expect(external).toBeDisabled();
    releaseFailure.resolve();
    await expect(panel.getByRole("alert").filter({ hasText: "策略或目录已变化" })).toBeVisible();
    await expect(external).not.toBeChecked();
    await expect(external).toBeEnabled();
    await expect(directory.getByTestId("cap-row")).toHaveCount(1);

    await external.click();
    await expect(directory.getByTestId("cap-row")).toHaveCount(0);
    await panel.getByRole("button", { name: "移除筛选 已关闭" }).click();
    await expect(external).toBeChecked();
    await expect(external).toBeEnabled();
    await external.click();
    await expect(external).not.toBeChecked();
    await expect(external).toBeEnabled();

    await directory.getByRole("checkbox", { name: "选择 u08_fixture_1__echo", exact: true }).check();
    await panel.getByRole("button", { name: "移除筛选 U08 来源 1" }).click();
    await filter.fill("notes.list");
    await directory.getByRole("checkbox", { name: "选择 notes.list", exact: true }).check();
    await panel.getByRole("button", { name: "开放所选", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "开放所选" });
    await expect(preview).toContainText("网关策略版本");
    await expect(preview).toContainText("外部发布策略版本");
    await expect(preview.getByRole("listitem")).toHaveCount(2);
    failNext = true;
    await preview.getByRole("button", { name: "保存选择" }).click();
    await expect(preview.getByRole("alert")).toContainText("已保存 1 项工具选择");
    await expect(preview.getByRole("listitem")).toContainText("u08_fixture_1__echo");
    expect(await call(page, "gateway.get", {})).toMatchObject({ toolAccess: { choices: { "notes.list": true } } });
    await preview.getByRole("button", { name: "刷新预览" }).click();
    await expect(preview.getByRole("listitem")).toHaveCount(1);
    await preview.getByRole("button", { name: "保存选择" }).click();
    await expect(panel.getByRole("status").filter({ hasText: "已保存 2 项工具选择" })).toBeVisible();

    const token = await call<{ token: string }>(page, "access.keys.create", { purpose: "tool", name: "U08 fixture" });
    await call(page, "gateway.mcp.update", { enabled: true });
    const rpc = await openClient(page, token.token);
    const listed = async (): Promise<string[]> =>
      (await rpc("tools/list")).result.tools.map(({ name }: { name: string }) => name);
    expect(await listed()).toEqual(expect.arrayContaining(["notes_list", "u08_fixture_1__echo"]));
    expect(await listed()).not.toContain("u08_fixture_2__echo");

    const { stdout } = await readCliCatalog();
    expect(JSON.parse(stdout)).toMatchObject({
      ok: true,
      data: {
        entries: expect.arrayContaining([
          expect.objectContaining({ publicKey: "u08_fixture_1__echo", selected: true }),
        ]),
      },
    });

    await panel.getByRole("button", { name: "撤销", exact: true }).click();
    await page.getByRole("dialog", { name: "撤销批量操作" }).getByRole("button", { name: "保存选择" }).click();
    await expect(page.getByRole("dialog", { name: "撤销批量操作" })).toBeHidden();
    expect(await listed()).not.toContain("notes_list");
    expect(await listed()).not.toContain("u08_fixture_1__echo");
  } finally {
    releaseFailure.resolve();
    try {
      await close();
    } finally {
      await Promise.all(upstreams.map((upstream) => upstream.close()));
    }
  }
});

test("U08 网关工具写入与独立 SSH 授权保留知识资源组", async () => {
  const scope = { scopeId: newId("scope"), projectId: "u08" };
  const { page, close } = await openApp(
    {},
    withPluginChoices({ ssh: true, mcp: true }, (vault) => {
      mkdirSync(path.join(vault, "Docs"));
      writeFileSync(path.join(vault, "Docs", "Fixture.md"), "U08 knowledge scope fixture\n");
    }),
  );
  try {
    await openMcp(page);
    const knowledge = await call<KnowledgeCapabilityOutput<"knowledge.policy.read">>(page, "knowledge.policy.read", {});
    const grants = [{ subject: "cli", scope, purposes: ["recall"] }];
    const vaultRule = { path: "Docs", scope, permissions: { recall: true } };
    expect(
      await call(page, "knowledge.policy.update", { expectedRevision: knowledge.revision, grants, vaultRule }),
    ).toMatchObject({ grants, vaultRules: [vaultRule] });
    const host = await call<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "U08 主机夹具",
      host: "ssh-fixture.invalid",
      user: "fixture",
      authKind: "agent",
      expectedRevision: null,
    });
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const policy = () =>
      call<{ toolAccess: { revision: number; choices: Record<string, boolean>; resources: Record<string, string[]> } }>(
        page,
        "gateway.get",
        {},
      );
    const seedPreview = await call<{ revision: number; catalogRevision: string }>(page, "gateway.policy.preview", {
      resources,
    });
    await call(page, "gateway.policy.update", {
      resources,
      expectedRevision: seedPreview.revision,
      catalogRevision: seedPreview.catalogRevision,
    });
    const hosts = page.getByRole("form", { name: "允许外部工具访问的 SSH 主机" });
    const tools = page.getByRole("table", { name: "MCP 能力目录" });

    const hostCheckbox = hosts.getByRole("checkbox", { name: /^U08 主机夹具/ });
    await hostCheckbox.check();
    await hosts.getByRole("button", { name: "保存主机授权" }).click();
    try {
      await expect(hosts.getByRole("status")).toContainText("已保存 SSH 主机授权");
      expect(await policy()).toMatchObject({
        toolAccess: { revision: seedPreview.revision + 2, resources: { ...resources, "ssh.hosts": [host.hostId] } },
      });
    } catch {
      // Only diagnostic categories from this ordinary synthetic journey. Read
      // the actual owner once without retrying or exposing policy contents.
      const ui = await hosts
        .evaluate(
          (form) => {
            const alert = Array.from(form.querySelectorAll('[role="alert"]'), (node) => node.textContent ?? "").join(
              " ",
            );
            const status = Array.from(form.querySelectorAll('[role="status"]'), (node) => node.textContent ?? "").join(
              " ",
            );
            if (alert.includes("授权策略已变化")) return "conflict";
            if (alert.includes("尚未核实") || alert.includes("结果未知")) return "unconfirmed";
            if (alert) return "other-alert";
            if (status.includes("已保存 SSH 主机授权")) return "saved";
            if (form.querySelector("fieldset")?.disabled) return "disabled";
            return "no-status";
          },
          undefined,
          { timeout: 500 },
        )
        .catch(() => "unavailable");
      let revision = "unknown";
      let knowledge = "unknown";
      let ssh = "unknown";
      try {
        const readback = await call<{
          toolAccess: { revision: number; resources?: Record<string, string[]> };
        }>(page, "gateway.get", {}, undefined, 1500);
        const actual = readback.toolAccess;
        if (Number.isSafeInteger(actual.revision)) {
          revision =
            actual.revision === seedPreview.revision + 2
              ? "expected"
              : actual.revision === seedPreview.revision + 1
                ? "seeded"
                : actual.revision <= seedPreview.revision
                  ? "earlier"
                  : "later";
          knowledge = actual.resources?.["knowledge.scopes"]?.includes(scope.scopeId) ? "yes" : "no";
          ssh = actual.resources?.["ssh.hosts"]?.includes(host.hostId) ? "yes" : "no";
        }
      } catch {
        // A lost readback is unknown; do not infer the original write.
      }
      throw Error("A22_MCP_SAVE_DIAGNOSTIC " + [ui, revision, knowledge, ssh].join(" "));
    }
    await page.getByRole("tab", { name: "工具目录", exact: true }).click();
    await expect(tools).toBeVisible();
    await expect(tools.getByText("U08 主机夹具")).toHaveCount(0);
    await page.getByRole("textbox", { name: "筛选能力" }).fill("notes.list");
    const toggle = tools.getByRole("switch", { name: "暴露 notes.list", exact: true });
    await toggle.click();
    try {
      await expect(toggle).toBeChecked();
      await expect(toggle).toBeEnabled();
      expect(await policy()).toMatchObject({
        toolAccess: {
          revision: seedPreview.revision + 3,
          choices: { "notes.list": true },
          resources: { ...resources, "ssh.hosts": [host.hostId] },
        },
      });
    } catch (failure) {
      // A checked switch may be only the optimistic write. Inspect its real
      // pending state and read the existing owner once; never repeat the write.
      const presentation = await toggle
        .evaluate(
          (element: HTMLButtonElement) => ({
            ui:
              element.closest(".hu-tool-switch")?.getAttribute("aria-busy") === "true"
                ? "pending"
                : element.disabled
                  ? "disabled"
                  : "enabled",
            checked: element.getAttribute("aria-checked") === "true" ? "yes" : "no",
          }),
          undefined,
          { timeout: 500 },
        )
        .catch(() => ({ ui: "unavailable", checked: "unknown" }));
      let revision = "unknown";
      let choice = "unknown";
      let knowledge = "unknown";
      let ssh = "unknown";
      try {
        const { toolAccess: actual } = await call<{
          toolAccess: { revision: number; choices?: Record<string, boolean>; resources?: Record<string, string[]> };
        }>(page, "gateway.get", {}, undefined, 1500);
        if (Number.isSafeInteger(actual.revision)) {
          revision =
            actual.revision === seedPreview.revision + 3
              ? "expected"
              : actual.revision === seedPreview.revision + 2
                ? "host-saved"
                : actual.revision < seedPreview.revision + 2
                  ? "earlier"
                  : "later";
          choice =
            actual.choices?.["notes.list"] === true
              ? "yes"
              : actual.choices?.["notes.list"] === false
                ? "no"
                : "absent";
          knowledge = actual.resources?.["knowledge.scopes"]?.includes(scope.scopeId) ? "yes" : "no";
          ssh = actual.resources?.["ssh.hosts"]?.includes(host.hostId) ? "yes" : "no";
        }
      } catch {
        // An absent read acknowledgement cannot establish the operation.
      }
      throw new Error(
        "A22_MCP_TOOL_TOGGLE_DIAGNOSTIC " +
          [presentation.ui, presentation.checked, revision, choice, knowledge, ssh].join(" "),
        { cause: failure },
      );
    }
    await page.getByRole("tab", { name: "服务与策略", exact: true }).click();
    await hostCheckbox.uncheck();
    await hosts.getByRole("button", { name: "保存主机授权" }).click();
    await expect(hosts.getByRole("status")).toContainText("已保存 SSH 主机授权");
    expect(await policy()).toMatchObject({
      toolAccess: {
        revision: seedPreview.revision + 4,
        choices: { "notes.list": true },
        resources: { ...resources, "ssh.hosts": [] },
      },
    });
  } finally {
    await close();
  }
});

test("P1 Gateway 添加本地 stdio、检查并开放 echo，重开 Vault 后公开名稳定", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-e2e-"));
  const vault = path.join(sandbox, "vault");
  const journal = path.join(sandbox, "fixture.ndjson");
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    mkdirSync(vault);
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    let page = await app.firstWindow();
    await openMcp(page);
    const source = await fromWorkbench<Source>(page, "mcp.sources.create", {
      displayName: "E2E Repo",
      namespace: "e2e_repo",
      configuration: { transport: "stdio", command: process.execPath, args: [stdioFixture, journal], environment: {} },
    });
    expect(source.enabled).toBe(false);
    const { configurationFingerprint } = await fromWorkbench<{ configurationFingerprint: string }>(
      page,
      "mcp.executionApproval.preview",
      sourceRef(source),
    );
    await fromWorkbench(page, "mcp.executionApproval.confirm", { ...sourceRef(source), configurationFingerprint });
    expect(await fromWorkbench(page, "mcp.sources.check", sourceRef(source))).toMatchObject({
      state: "ready",
      toolCount: 1,
    });
    expect(events(journal).map(({ type }) => type)).toEqual(["start"]);
    const catalog = await fromWorkbench<Catalog>(page, "mcp.catalog.list", { sourceId: source.sourceId });
    expect(catalog.entries).toMatchObject([{ publicKey: "e2e_repo__echo" }]);
    await publication(page, catalog, source.sourceId, "echo", true);
    await fromWorkbench(page, "mcp.sources.setEnabled", { ...sourceRef(source), enabled: true });
    await call(page, "gateway.update", { capability: "vault.info", exposed: true });
    await call(page, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(page, "access.keys.create", { purpose: "tool", name: "MCP E2E" });
    const rpc = await openClient(page, token);
    expect((await rpc("tools/list")).result.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "vault_info" }),
        expect.objectContaining({ name: "e2e_repo__echo" }),
      ]),
    );
    expect(
      (await rpc("tools/call", { name: "e2e_repo__echo", arguments: { value: "round trip" } })).result
        .structuredContent,
    ).toEqual({ value: "round trip" });
    expect(events(journal).filter(({ type }) => type === "call")).toMatchObject([
      { name: "echo", args: { value: "round trip" } },
    ]);

    await app.close();
    app = await launch(vault);
    page = await app.firstWindow();
    await openMcp(page);
    expect(await fromWorkbench(page, "mcp.sources.get", { sourceId: source.sourceId })).toMatchObject({
      source: { enabled: true, namespace: "e2e_repo" },
      approved: true,
    });
    const reopened = await openClient(page, token);
    expect((await reopened("tools/list")).result.tools).toContainEqual(
      expect.objectContaining({ name: "e2e_repo__echo" }),
    );
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("关闭发布后短检结束即回收，停插件和切库无旧连接", async () => {
  test.setTimeout(90_000);
  const { page, vault, close } = await openApp({}, withPluginChoices({ mcp: true }));
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-lifetimes-"));
  try {
    const definition = path.join(sandbox, "stdio.json");
    writeFileSync(definition, JSON.stringify({ helper: process.platform !== "win32" }));
    await openMcp(page);
    async function add(namespace: string) {
      const journal = path.join(sandbox, namespace + ".ndjson");
      const created = await fromWorkbench<Source>(page, "mcp.sources.create", {
        displayName: namespace,
        namespace,
        configuration: {
          transport: "stdio",
          command: process.execPath,
          args: [stdioFixture, journal, definition],
          environment: {},
        },
      });
      const input = sourceRef(created);
      const { configurationFingerprint } = await fromWorkbench<{ configurationFingerprint: string }>(
        page,
        "mcp.executionApproval.preview",
        input,
      );
      await fromWorkbench(page, "mcp.executionApproval.confirm", { ...input, configurationFingerprint });
      await fromWorkbench(page, "mcp.sources.check", input);
      const catalog = await fromWorkbench<Catalog>(page, "mcp.catalog.list", { sourceId: created.sourceId });
      await publication(page, catalog, created.sourceId, "echo", true);
      const source = await fromWorkbench<Source>(page, "mcp.sources.setEnabled", { ...input, enabled: true });
      const starts = () => events(journal).filter(({ type }) => type === "start");
      return {
        source,
        starts,
        live: () =>
          starts()
            .flatMap(({ pid, helperPid }) => [pid, helperPid])
            .filter((pid): pid is number => pid !== undefined && fixtureProcessRunning(pid)),
        calls: () =>
          events(journal)
            .filter(({ type }) => type === "call")
            .map(({ args }) => args),
      };
    }
    const removed = await add("removed");
    const kept = await add("kept");
    const publishing = (enabled: boolean) => call<{ url: string }>(page, "gateway.mcp.update", { enabled });
    const status = () => call<{ mcp: { url: string } }>(page, "gateway.get", {});
    await publishing(true);
    const {
      mcp: { url },
    } = await status();
    const issue = async (name: string) =>
      (await call<{ token: string }>(page, "access.keys.create", { purpose: "tool", name })).token;
    const first = await issue("Lifecycle first");
    const second = await issue("Lifecycle peer");
    const old = await openRecoverableMcpSession(url, first);
    const peer = await openClient(page, second);
    const input = (source: string, value: string) => ({ name: source + "__echo", arguments: { value } });
    expect((await peer("tools/list")).result.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "removed__echo" }),
        expect.objectContaining({ name: "kept__echo" }),
      ]),
    );
    const failed = await mcpRequest(
      url,
      first,
      mcpRpc("tools/call", input("removed", "fixture-disconnect")),
      old.handle,
    );
    expect((await failed.json()).error.data.code).toBe("RUN_UNKNOWN");
    const preview = await fromWorkbench<{ policyRevision: number }>(
      page,
      "mcp.sources.deletePreview",
      sourceRef(removed.source),
    );
    await fromWorkbench(page, "mcp.sources.delete", {
      ...sourceRef(removed.source),
      expectedPolicyRevision: preview.policyRevision,
    });
    await expect.poll(removed.live).toEqual([]);
    expect((await peer("tools/call", input("removed", "stale"))).error.data.code).toBe("CAPABILITY_NOT_FOUND");
    expect((await peer("tools/call", input("kept", "peer"))).result.structuredContent).toEqual({ value: "peer" });

    await publishing(false);
    await expect.poll(kept.live).toEqual([]);
    const previous = kept.starts().length;
    expect(await fromWorkbench(page, "mcp.sources.check", sourceRef(kept.source))).toMatchObject({ state: "ready" });
    expect(kept.starts()).toHaveLength(previous + 1);
    expect(kept.live()).toEqual([]);
    await publishing(true);
    await (
      await openClient(page, second)
    )("tools/list");
    expect(kept.live().length).toBeGreaterThan(0);
    await call(page, "plugins.setEnabled", { id: "mcp", enabled: false });
    try {
      await expect.poll(kept.live).toEqual([]);
      expect((await mcpRequest(url, first, mcpRpc("tools/list"), old.handle)).ok).toBe(false);
    } finally {
      await call(page, "plugins.setEnabled", { id: "mcp", enabled: true });
    }
    await publishing(true);
    const beforeSwitch = await openClient(page, second);
    expect((await beforeSwitch("tools/list")).result.tools).toContainEqual(
      expect.objectContaining({ name: "kept__echo" }),
    );

    const open = async (location: string, kind: "new" | "open") => {
      const opened = await page.evaluate(([location, kind]) => window.huhuHost.vault.open(location, { kind }), [
        location,
        kind,
      ] as const);
      expect(opened, JSON.stringify(opened)).toMatchObject({ ok: true });
      await page.reload();
      await openMcp(page);
    };
    mkdirSync(path.join(sandbox, "other"));
    await open(path.join(sandbox, "other"), "new");
    expect(kept.live()).toEqual([]);
    await call(page, "plugins.setEnabled", { id: "mcp", enabled: true });
    await publishing(true);
    const secondVault = await openClient(page, await issue("Lifecycle other Vault"));
    expect((await secondVault("tools/list")).result.tools.map(({ name }: { name: string }) => name)).not.toContain(
      "kept__echo",
    );
    const otherUrl = (await status()).mcp.url;
    expect(
      (await mcpRequest(otherUrl, second, mcpRpc("tools/call", input("kept", "wrong Vault")), old.handle)).ok,
    ).toBe(false);
    await open(vault, "open");
    await publishing(true);
    const fresh = await openClient(page, second);
    expect((await fresh("tools/call", input("kept", "fresh"))).result.structuredContent).toEqual({ value: "fresh" });
    expect(removed.calls()).toEqual([{ value: "fixture-disconnect" }]);
    expect(kept.calls()).toEqual([{ value: "peer" }, { value: "fresh" }]);
  } finally {
    try {
      await close();
    } finally {
      rmTree(sandbox);
    }
  }
});

test("L11 同一 MCP 目录保留外部工具，账本按授权开放、撤权与停用", async () => {
  const { page, vault, close } = await openApp({}, withPluginChoices({ ledger: true, mcp: true }));
  let upstream: Awaited<ReturnType<typeof localUpstream>> | undefined;
  try {
    await openMcp(page);
    const { id: bookId } = await call<{ id: string }>(page, "ledger.books.create", {
      name: "能力目录账本",
      defaultCurrency: "TWD",
      firstAccount: { name: "银行" },
    });
    const { accounts } = await call<{ accounts: { id: string }[] }>(page, "ledger.accounts.list", { bookId });
    const input = { bookId, filters: { types: ["income", "transfer"], accountIds: [accounts[0]!.id] } };
    const desktop = await call(page, "ledger.records.list", input);

    upstream = await localUpstream("streamable-http");
    const source = await fromWorkbench<Source>(page, "mcp.sources.create", {
      displayName: "账本联合验收来源",
      namespace: "ledger_fixture",
      configuration: { transport: "streamable-http", url: upstream.url, headers: {}, authentication: { kind: "none" } },
    });
    expect(await fromWorkbench(page, "mcp.sources.check", sourceRef(source))).toMatchObject({ state: "ready" });
    const catalog = await fromWorkbench<Catalog>(page, "mcp.catalog.list", { sourceId: source.sourceId });
    await publication(page, catalog, source.sourceId, "echo", true);
    await fromWorkbench(page, "mcp.sources.setEnabled", { ...sourceRef(source), enabled: true });
    await call(page, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "账本联合验收",
    });
    const rpc = await openClient(page, token);
    const tool = "ledger_records_list";
    const echo = "ledger_fixture__echo";
    const listed = async () => (await rpc("tools/list")).result.tools.map(({ name }: { name: string }) => name);
    const view = () => rpc("tools/call", { name: tool, arguments: input });
    const selectLedger = (exposed: boolean) =>
      call(page, "gateway.update", { capability: "ledger.records.list", exposed });
    expect(await listed()).toContain(echo);
    expect(await listed()).not.toContain(tool);

    await selectLedger(true);
    expect(await listed()).toEqual(expect.arrayContaining([tool, echo]));
    const { tools } = (await rpc("tools/list")).result;
    const descriptor = tools.find(({ name }: { name: string }) => name === tool);
    const filters = descriptor.inputSchema.properties.filters.properties;
    expect(filters.types).toMatchObject({ type: "array", items: { enum: ["income", "expense", "transfer"] } });
    expect(filters.accountIds).toMatchObject({ type: "array", items: { type: "string" } });
    expect(filters).not.toHaveProperty("type");
    expect(filters).not.toHaveProperty("accountId");
    expect((await view()).result.structuredContent.data).toEqual(desktop);
    const cli = path.resolve(import.meta.dirname, "../../../apps/cli/dist/cli.mjs");
    const { stdout } = await promisify(execFile)(process.execPath, [
      cli,
      "call",
      "ledger.records.list",
      "--vault",
      vault,
      "--input-json",
      JSON.stringify(input),
      "--json",
    ]);
    expect(JSON.parse(stdout)).toEqual({ ok: true, data: desktop });

    await selectLedger(false);
    expect(await listed()).not.toContain(tool);
    expect((await view()).result).toMatchObject({ isError: true });
    await selectLedger(true);
    await call(page, "plugins.setEnabled", { id: "ledger", enabled: false });
    expect(await listed()).not.toContain(tool);
    expect((await view()).result).toMatchObject({ isError: true });
    expect(
      (await rpc("tools/call", { name: echo, arguments: { value: "独立来源" } })).result.structuredContent,
    ).toEqual({ value: "独立来源", transport: "streamable-http" });
  } finally {
    try {
      await close();
    } finally {
      await upstream?.close();
    }
  }
});

test("P2 导入三个本地来源、聚合同名工具、刷新分页目录并即时撤权", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-p2-e2e-"));
  const vault = path.join(sandbox, "vault");
  const journal = path.join(sandbox, "fixture.ndjson");
  const definition = path.join(sandbox, "definition.json");
  const names = ["echo", "with__separator", "非 ASCII"];
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let http: Awaited<ReturnType<typeof localUpstream>> | undefined;
  let sse: Awaited<ReturnType<typeof localUpstream>> | undefined;
  try {
    mkdirSync(vault);
    writeFileSync(definition, JSON.stringify({ names, pageSize: 1 }));
    http = await localUpstream("streamable-http");
    sse = await localUpstream("sse");
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await openMcp(page);
    const embeddedCredentials = new URL(http.url);
    embeddedCredentials.username = "fixture";
    embeddedCredentials.password = "synthetic-p2-secret";
    const text = JSON.stringify({
      mcpServers: {
        repo: { command: process.execPath, args: [stdioFixture, journal, definition] },
        http_repo: { url: http.url, type: "streamable-http" },
        sse_repo: { url: sse.url, type: "sse" },
        blocked: { url: embeddedCredentials.href },
      },
    });
    const preview = await fromWorkbench<{
      previewId: string;
      sourcesRevision: number;
      entries: { entryId: string; state: string }[];
    }>(page, "mcp.sources.importPreview", { text });
    expect(preview.entries.map(({ state }) => state)).toEqual(["ready", "ready", "ready", "blocked"]);
    expect(JSON.stringify(preview)).not.toContain("synthetic-p2-secret");
    expect(existsSync(journal)).toBe(false);
    expect(await fromWorkbench(page, "mcp.sources.list", {})).toMatchObject({ sources: [] });
    const { sources } = await fromWorkbench<{ sources: Source[] }>(page, "mcp.sources.importCommit", {
      previewId: preview.previewId,
      sourcesRevision: preview.sourcesRevision,
      selections: preview.entries.slice(0, 3).map(({ entryId }) => ({ action: "create", entryId })),
    });
    expect(sources.every((source) => !source.enabled)).toBe(true);
    expect(existsSync(journal)).toBe(false);
    const local = sources[0]!;
    const { configurationFingerprint } = await fromWorkbench<{ configurationFingerprint: string }>(
      page,
      "mcp.executionApproval.preview",
      sourceRef(local),
    );
    await fromWorkbench(page, "mcp.executionApproval.confirm", { ...sourceRef(local), configurationFingerprint });
    const enabled: Source[] = [];
    for (const source of sources) {
      expect(await fromWorkbench(page, "mcp.sources.check", sourceRef(source))).toMatchObject({
        state: "ready",
        toolCount: source.namespace === "repo" ? 3 : 1,
      });
      const catalog = await fromWorkbench<Catalog>(page, "mcp.catalog.list", { sourceId: source.sourceId });
      await publication(page, catalog, source.sourceId, "echo", true);
      enabled.push(
        await fromWorkbench<Source>(page, "mcp.sources.setEnabled", { ...sourceRef(source), enabled: true }),
      );
    }
    await call(page, "gateway.update", { capability: "vault.info", exposed: true });
    await call(page, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "P2 local test",
    });
    const rpc = await openClient(page, token);
    const expected = ["vault_info", "repo__echo", "http_repo__echo", "sse_repo__echo"];
    expect((await rpc("tools/list")).result.tools.map(({ name }: { name: string }) => name)).toEqual(expected);
    expect(
      (await rpc("tools/call", { name: "repo__echo", arguments: { value: "stdio" } })).result.structuredContent,
    ).toEqual({ value: "stdio" });
    expect(
      (await rpc("tools/call", { name: "http_repo__echo", arguments: { value: "http" } })).result.structuredContent,
    ).toEqual({ transport: "streamable-http", value: "http" });
    expect((await rpc("tools/call", { name: "sse_repo__echo", arguments: { value: "fail" } })).result).toMatchObject({
      isError: true,
      structuredContent: { transport: "sse", value: "fail" },
    });

    writeFileSync(definition, JSON.stringify({ names: [...names].reverse(), pageSize: 1, minLength: 1 }));
    await fromWorkbench(page, "mcp.sources.refresh", sourceRef(enabled[0]!));
    expect(
      (await rpc("tools/list")).result.tools.find(({ name }: { name: string }) => name === "repo__echo"),
    ).toMatchObject({
      outputSchema: { properties: { value: { minLength: 1 } } },
    });
    const catalog = await fromWorkbench<Catalog>(page, "mcp.catalog.list", {});
    await publication(page, catalog, sources[1]!.sourceId, "echo", false);
    expect((await rpc("tools/list")).result.tools.map(({ name }: { name: string }) => name)).not.toContain(
      "http_repo__echo",
    );
    expect(
      (await rpc("tools/call", { name: "http_repo__echo", arguments: { value: "blocked" } })).error.data.code,
    ).toBe("CAPABILITY_NOT_EXPOSED");
    expect(http.calls).toEqual([{ name: "echo", input: { value: "http" } }]);
    expect(sse.calls).toEqual([{ name: "echo", input: { value: "fail" } }]);
    expect(events(journal).filter(({ type }) => type === "call")).toMatchObject([
      { name: "echo", args: { value: "stdio" } },
    ]);
  } finally {
    await app?.close().catch(() => undefined);
    await http?.close().catch(() => undefined);
    await sse?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("P3 正式来源页面添加服务、预览发布并访问真实资源和提示", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-page-e2e-"));
  const vault = path.join(sandbox, "vault");
  const journal = path.join(sandbox, "fixture.ndjson");
  const definition = path.join(sandbox, "definition.json");
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    mkdirSync(vault);
    const names = ["echo", ...Array.from({ length: 180 }, (_, index) => "item_" + index)];
    writeFileSync(definition, JSON.stringify({ catalog: true, label: "Shared resource", names }));
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await openMcp(page);
    await page.getByRole("tab", { name: "外部来源", exact: true }).click();
    const panel = page.getByTestId("gateway-mcp-sources");
    await panel.getByRole("button", { name: "添加服务" }).click();
    const editor = page.getByRole("dialog", { name: "添加 MCP 服务" });
    await editor.getByLabel("服务名称").fill("页面夹具");
    await editor.getByLabel("稳定命名空间").fill("catalog_page");
    await editor.getByLabel("命令", { exact: true }).fill(process.execPath);
    await editor.getByLabel("参数（JSON 数组）").fill(JSON.stringify([stdioFixture, journal, definition]));
    await editor.getByRole("button", { name: "保存配置" }).click();
    await panel.getByRole("button", { name: "查看 页面夹具" }).click();
    const detail = panel.getByTestId("mcp-source-detail");
    await expect(detail).toContainText("未启用");
    expect(existsSync(journal)).toBe(false);
    await detail.getByRole("button", { name: "核对命令并授权" }).click();
    const approval = page.getByRole("dialog", { name: "授予本机许可" });
    await expect(approval.getByRole("button", { name: "取消" })).toBeFocused();
    await approval.getByRole("button", { name: "确认", exact: true }).click();
    await expect(approval).toBeHidden();
    await expect(detail.getByRole("button", { name: "撤销本机许可" })).toBeEnabled();
    await detail.getByRole("button", { name: "检查连接" }).click();
    await expect(panel.getByRole("status").filter({ hasText: "检查成功" })).toBeVisible();
    await detail.getByRole("button", { name: "查看此来源的目录" }).click();
    const directory = panel.getByRole("table", { name: "MCP 能力目录" });
    const scroller = panel.getByRole("region", { name: "滚动查看MCP 能力目录" });
    await expect(directory).toHaveAttribute("aria-rowcount", String(names.length + 1));
    await expect(scroller).toHaveAttribute("data-virtual", "true");
    const first = directory.locator('[data-row-index="0"]');
    const last = directory.locator('[data-row-index="180"]');
    await expect(first).toBeVisible();
    await expect(last).toHaveCount(0);
    expect(await directory.getByTestId("cap-row").count()).toBeLessThan(names.length);
    await scroller.scrollIntoViewIfNeeded();
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(last).toBeInViewport();
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await last.press("Home");
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();
    await page.keyboard.press("End");
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    await page.keyboard.press("Home");
    await expect(first).toBeFocused();
    await panel.getByRole("textbox", { name: "筛选能力" }).fill("catalog_page__echo");
    const selectEntry = async (name: string) => {
      await directory.getByRole("button", { name: "选择开放 " + name, exact: true }).click();
      const preview = page.getByRole("dialog", { name: "预览开放变更" });
      await expect(preview).toContainText(name);
      await preview.getByRole("button", { name: "确认更新开放策略" }).click();
      await expect(preview).toBeHidden();
    };
    const echoSwitch = directory.getByRole("switch", { name: "暴露 catalog_page__echo", exact: true });
    await echoSwitch.click();
    await expect(echoSwitch).toBeChecked();
    await expect(echoSwitch).toBeEnabled();
    await page.getByRole("tab", { name: "资源", exact: true }).click();
    const uri = "mcp-source://catalog_page/fixture://note/1";
    await selectEntry(uri);
    await page.getByRole("tab", { name: "资源模板", exact: true }).click();
    await selectEntry("mcp-source://catalog_page/fixture://group/{folder}/{name}{?q,format}");
    await page.getByRole("tab", { name: "提示词", exact: true }).click();
    await selectEntry("catalog_page__review");
    await page.getByRole("tab", { name: "外部来源", exact: true }).click();
    await detail.getByRole("button", { name: "启用来源", exact: true }).click();
    await expect(detail.getByRole("button", { name: "停用来源", exact: true })).toBeVisible();
    await call(page, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "UI catalog",
    });
    const rpc = await openClient(page, token);
    expect((await rpc("tools/list")).result.tools).toContainEqual(
      expect.objectContaining({ name: "catalog_page__echo" }),
    );
    expect(
      (await rpc("tools/call", { name: "catalog_page__echo", arguments: { value: "目录工具" } })).result
        .structuredContent,
    ).toEqual({ value: "目录工具" });
    expect((await rpc("resources/list")).result.resources).toContainEqual(expect.objectContaining({ uri }));
    expect((await rpc("resources/read", { uri })).result.contents).toMatchObject([{ uri, text: "Shared resource" }]);
    const uriTemplate = "mcp-source://catalog_page/fixture://group/{folder}/{name}{?q,format}";
    const expanded = "mcp-source://catalog_page/fixture://group/finance/report?q=CNY&format=md";
    expect((await rpc("resources/templates/list")).result.resourceTemplates).toContainEqual(
      expect.objectContaining({ uriTemplate }),
    );
    expect((await rpc("resources/read", { uri: expanded })).result.contents).toMatchObject([
      { uri: expanded, text: "Shared resource" },
    ]);
    expect((await rpc("prompts/list")).result.prompts).toContainEqual(
      expect.objectContaining({ name: "catalog_page__review" }),
    );
    expect(
      (await rpc("prompts/get", { name: "catalog_page__review", arguments: { topic: "本机夹具" } })).result.messages,
    ).toMatchObject([{ content: { text: "本机夹具" } }, { content: { resource: { uri } } }]);
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("P7 来源详情显示上游所需的未支持客户端能力", async () => {
  const { page, close } = await openApp({}, withPluginChoices({ mcp: true }));
  let upstream: Awaited<ReturnType<typeof localUpstream>> | undefined;
  try {
    upstream = await localUpstream("streamable-http", { requires: "sampling" });
    await openMcp(page);
    await page.getByRole("tab", { name: "外部来源", exact: true }).click();
    const panel = page.getByTestId("gateway-mcp-sources");
    await panel.getByRole("button", { name: "添加服务" }).click();
    const editor = page.getByRole("dialog", { name: "添加 MCP 服务" });
    await editor.getByLabel("服务名称").fill("需要 Sampling");
    await editor.getByLabel("稳定命名空间").fill("sampling_fixture");
    await editor.getByLabel("传输").selectOption("streamable-http");
    await editor.getByLabel("远端 URL").fill(upstream.url);
    await editor.getByRole("button", { name: "保存配置" }).click();
    await panel.getByRole("button", { name: "查看 需要 Sampling" }).click();
    const detail = panel.getByTestId("mcp-source-detail");
    await detail.getByRole("button", { name: "检查连接" }).click();
    await expect(detail).toContainText("上游需要 Huhu 未提供的 MCP 客户端能力（sampling）");
    await detail.getByRole("button", { name: "查看此来源的目录" }).click();
    await expect(panel.getByRole("table", { name: "MCP 能力目录" })).not.toContainText("sampling_fixture__echo");
    expect(upstream.calls).toHaveLength(0);
  } finally {
    try {
      await close();
    } finally {
      await upstream?.close();
    }
  }
});

test("桌面与获邀 Web 窄窗和大字号下显示来源、删除影响和诊断，键盘可取消并恢复焦点", async () => {
  test.setTimeout(60_000);
  const secret = "Bearer delete-preview-fixture";
  const {
    app,
    page: desktop,
    close,
  } = await openApp({ HUHU_MCP_DELETE_TEST_AUTH: secret }, withPluginChoices({ mcp: true }));
  let browser: Browser | undefined;
  const upstreams: Awaited<ReturnType<typeof localUpstream>>[] = [];
  let appearance: string | null | undefined;
  try {
    await engineReady(desktop);
    appearance = await desktop.evaluate(() => localStorage.getItem("huhu.appearance"));
    await call(desktop, "settings.update", { patch: { appearance: { fontSize: 18 } } });
    await desktop.reload();
    await openMcp(desktop);

    const upstream = await localUpstream("streamable-http", { authorization: secret });
    upstreams.push(upstream);
    const empty = await localUpstream("streamable-http", { advertise: "none" });
    upstreams.push(empty);
    const incompatible = await localUpstream("streamable-http", { requires: "roots" });
    upstreams.push(incompatible);
    const register = (namespace: string, displayName: string, url: string, authorized = false) =>
      call<Source>(desktop, "mcp.sources.create", {
        namespace,
        displayName,
        configuration: {
          transport: "streamable-http",
          url,
          headers: {},
          authentication: authorized
            ? { kind: "environment", name: "HUHU_MCP_DELETE_TEST_AUTH", header: "Authorization" }
            : { kind: "none" },
        },
      });
    const target = await register("remove_source", "待删除来源", upstream.url, true);
    const other = await register("keep_source", "保留来源", upstream.url, true);
    for (const source of [target, other]) {
      expect(await call(desktop, "mcp.sources.check", sourceRef(source))).toMatchObject({
        state: "ready",
        toolCount: 1,
      });
      const { catalogRevision, policyRevision } = await call<Catalog>(desktop, "mcp.catalog.list", {});
      await call(desktop, "mcp.policy.update", {
        expectedCatalogRevision: catalogRevision,
        expectedPolicyRevision: policyRevision,
        choices: [{ sourceId: source.sourceId, upstreamIdentity: "echo", selected: true }],
      });
      await call(desktop, "mcp.sources.setEnabled", { ...sourceRef(source), enabled: true });
    }
    await register("empty_source", "无能力来源", empty.url);
    await register("denied_source", "拒绝认证来源", upstream.url);
    await register("roots_source", "协议不兼容来源", incompatible.url);
    await call(desktop, "gateway.mcp.update", { enabled: true });
    const { token } = await call<{ token: string }>(desktop, "access.keys.create", {
      purpose: "tool",
      name: "Delete preview fixture",
    });
    const rpc = await openClient(desktop, token);
    expect((await rpc("tools/list")).result.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "remove_source__echo" }),
        expect.objectContaining({ name: "keep_source__echo" }),
      ]),
    );
    const tool = (namespace: string) => ({ name: namespace + "__echo", arguments: { value: namespace } });
    for (const source of [target, other]) {
      expect((await rpc("tools/call", tool(source.namespace))).result.structuredContent.value).toBe(source.namespace);
    }

    const access = await createWebAccess(desktop, await startLocalHost(desktop), "MCP 删除预览");
    browser = await chromium.launch();
    const web = await browser.newPage({ viewport: { width: 430, height: 680 } });
    await connectWebWorkbench(web, access.link);
    await openModuleFromDrawer(web, "MCP 管理");
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      window.setSize(960, 720);
      window.webContents.setZoomFactor(1.15);
    });

    for (const page of [desktop, web]) {
      await page.getByRole("tab", { name: "外部来源", exact: true }).click();
      const panel = page.getByTestId("gateway-mcp-sources");
      const table = panel.getByRole("table", { name: "外部 MCP 服务列表" });
      const scroll = panel.getByRole("region", { name: "滚动查看外部 MCP 服务" });
      await expect
        .poll(() =>
          page.locator("html").evaluate((html) => getComputedStyle(html).getPropertyValue("--font-size").trim()),
        )
        .toBe("18px");
      await expect(table.getByRole("columnheader")).toHaveText([
        "服务",
        "传输与地址",
        "连接状态",
        "认证",
        "最近检查 / 目录",
      ]);
      await scroll.focus();
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
      const lastHeader = table.getByRole("columnheader", { name: /最近检查/ });
      await lastHeader.scrollIntoViewIfNeeded();
      await expect(lastHeader).toBeInViewport();
      await expect(panel.getByRole("button", { name: "添加服务" })).toBeEnabled();

      const detail = panel.getByTestId("mcp-source-detail");
      for (const [name, diagnostic] of [
        ["无能力来源", "检查成功 · 发现 0 个工具"],
        ["拒绝认证来源", "上游拒绝了认证"],
        ["协议不兼容来源", "上游需要 Huhu 未提供的 MCP 客户端能力（listing roots）"],
      ] as const) {
        await table.getByRole("button", { name: `查看 ${name}` }).click();
        const check = detail.getByRole("button", { name: "检查连接" });
        await check.scrollIntoViewIfNeeded();
        await expect(check).toBeInViewport({ ratio: 1 });
        await check.click();
        await expect(panel.getByRole("status").filter({ hasText: diagnostic })).toBeVisible();
      }

      await table.getByRole("button", { name: "查看 待删除来源" }).click();
      const trigger = detail.getByRole("button", { name: "删除", exact: true });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "删除 MCP 服务" });
      const cancel = dialog.getByRole("button", { name: "取消", exact: true });
      const confirm = dialog.getByRole("button", { name: "确认删除" });
      await expect(cancel).toBeFocused();
      await expect(dialog.getByRole("list", { name: "将撤下的公开条目" }).getByRole("listitem")).toHaveText(
        "工具 · remove_source__echo",
      );
      await expect(dialog).toContainText("资料库凭据：无绑定");
      await expect(dialog).not.toContainText(/keep_source__echo|HUHU_MCP_DELETE_TEST_AUTH|delete-preview-fixture/);
      await expect.poll(() => dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await expect(confirm).toBeEnabled();
      await page.keyboard.press("Tab");
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(cancel).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      await expect(table.getByRole("button", { name: "查看 待删除来源" })).toBeVisible();
    }

    const panel = web.getByTestId("gateway-mcp-sources");
    await panel.getByTestId("mcp-source-detail").getByRole("button", { name: "删除", exact: true }).click();
    await web.getByRole("dialog", { name: "删除 MCP 服务" }).getByRole("button", { name: "确认删除" }).click();
    for (const page of [desktop, web]) {
      const table = page.getByRole("table", { name: "外部 MCP 服务列表" });
      await expect(table.getByRole("button", { name: "查看 待删除来源" })).toHaveCount(0);
      await expect(table.getByRole("button", { name: "查看 保留来源" })).toBeVisible();
    }
    expect((await rpc("tools/list")).result.tools).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "keep_source__echo" })]),
    );
    expect((await rpc("tools/list")).result.tools).not.toContainEqual(
      expect.objectContaining({ name: "remove_source__echo" }),
    );
    const received = upstream.calls.length;
    expect((await rpc("tools/call", tool(target.namespace))).error.data.code).toBe("CAPABILITY_NOT_FOUND");
    expect(upstream.calls).toHaveLength(received);
    expect((await rpc("tools/call", tool(other.namespace))).result.structuredContent.value).toBe(other.namespace);
    expect(upstream.admissions.at(-1)?.authorization).toBe(secret);
  } finally {
    try {
      await browser?.close();
      if (appearance !== undefined && !desktop.isClosed())
        await desktop.evaluate((cached) => {
          if (cached === null) localStorage.removeItem("huhu.appearance");
          else localStorage.setItem("huhu.appearance", cached);
        }, appearance);
    } finally {
      try {
        await close();
      } finally {
        await Promise.all(upstreams.map((upstream) => upstream.close()));
      }
    }
  }
});

test("P4 独立 Web 工作台通过正式来源页面预览、导入并读取脱敏配置", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-web-e2e-"));
  const vault = path.join(sandbox, "vault");
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let browser: Browser | undefined;
  try {
    mkdirSync(vault);
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    const desktop = await app.firstWindow();
    await openMcp(desktop);
    const access = await createWebAccess(desktop, await startLocalHost(desktop), "MCP 脱敏配置");
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await connectWebWorkbench(page, access.link);
    await page.getByRole("button", { name: "MCP 管理", exact: true }).first().click();
    await page.getByRole("tab", { name: "外部来源", exact: true }).click();
    const panel = page.getByTestId("gateway-mcp-sources");
    await panel.getByRole("button", { name: "导入 JSON" }).click();
    const importer = page.getByRole("dialog", { name: "导入 MCP 配置" });
    await importer.getByLabel("mcpServers JSON").fill(
      JSON.stringify({
        mcpServers: {
          web_demo: { command: "huhu-unused-fixture", args: ["serve"], env: { FIXTURE: "${HUHU_TEST_REFERENCE}" } },
        },
      }),
    );
    await importer.getByRole("button", { name: "预览导入", exact: true }).click();
    await expect(importer.getByRole("region", { name: "导入预览" })).toContainText("web_demo");
    await importer.getByRole("button", { name: "提交所选变更" }).click();
    await panel.getByRole("button", { name: "查看 web_demo" }).click();
    await expect(panel.getByTestId("mcp-source-detail")).toContainText("未启用");
    const exported = page.waitForEvent("download");
    await panel.getByRole("button", { name: "脱敏导出" }).click();
    const downloaded = await exported;
    expect(downloaded.suggestedFilename()).toBe("mcp-sources.json");
    expect(readFileSync((await downloaded.path())!, "utf8")).toContain("HUHU_TEST_REFERENCE");
  } finally {
    await browser?.close().catch(() => undefined);
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("P4 桌面来源页面完成回环 OAuth 登录并注销", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-mcp-oauth-ui-"));
  const vault = path.join(sandbox, "vault");
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  let issuer: Awaited<ReturnType<typeof loopbackOAuth>> | undefined;
  try {
    mkdirSync(vault);
    issuer = await loopbackOAuth();
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await openMcp(page);
    await page.getByRole("tab", { name: "外部来源", exact: true }).click();
    const panel = page.getByTestId("gateway-mcp-sources");
    await panel.getByRole("button", { name: "添加服务" }).click();
    const editor = page.getByRole("dialog", { name: "添加 MCP 服务" });
    await editor.getByLabel("服务名称").fill("回环授权");
    await editor.getByLabel("稳定命名空间").fill("oauth_page");
    await editor.getByLabel("传输").selectOption("streamable-http");
    await expect(editor.getByLabel("非敏感请求头（JSON）")).toHaveValue("{}");
    await editor.getByLabel("远端 URL").fill(issuer.url);
    await editor.getByLabel("认证方式").selectOption("oauth");
    await editor.getByRole("button", { name: "保存配置" }).click();
    await expect(editor).toBeHidden();
    await panel.getByRole("button", { name: "查看 回环授权" }).click();
    const detail = panel.getByTestId("mcp-source-detail");
    await detail.getByRole("button", { name: "登录 OAuth" }).click();
    const login = page.getByRole("dialog", { name: "OAuth 登录" });
    await expect(login).toContainText("来源凭据保存在当前资料库中");
    await expect(login).toContainText("完整副本和桌面备份包含这些凭据，普通 Git 同步不包含");
    await login.getByLabel("账号标签").fill("工作账号");
    await login.getByRole("button", { name: "开始登录" }).click();
    await expect(login.getByRole("link", { name: "打开授权页" })).toBeVisible();
    await login.getByRole("button", { name: "取消", exact: true }).click();
    await expect(login).toBeHidden();
    await detail.getByRole("button", { name: "登录 OAuth" }).click();
    await login.getByLabel("账号标签").fill("工作账号");
    await login.getByRole("button", { name: "开始登录" }).click();
    const link = login.getByRole("link", { name: "打开授权页" });
    await expect(link).toBeVisible();
    expect((await fetch((await link.getAttribute("href"))!)).ok).toBe(true);
    await expect(login.getByRole("status")).toHaveText("认证已完成");
    await login.getByRole("button", { name: "完成" }).click();
    await expect(detail).toContainText("已绑定 · 工作账号");
    await detail.getByRole("button", { name: "注销 OAuth" }).click();
    const logout = page.getByRole("dialog", { name: "注销 OAuth？", exact: true });
    await expect(logout).toContainText("回环授权");
    await logout.getByRole("button", { name: "确认", exact: true }).click();
    await expect(logout).toBeHidden();
    await expect(detail).toContainText("未绑定");
    expect(issuer.exchanges).toBe(1);
  } finally {
    await app?.close().catch(() => undefined);
    await issuer?.stop().catch(() => undefined);
    rmTree(sandbox);
  }
});

test("A09 三页签键盘导航、脱敏诊断复制与配置变更重授", async () => {
  const sandbox = mkdtempSync(path.join(tmpdir(), "huhu-a09-"));
  const vault = path.join(sandbox, "vault");
  const script = path.join(sandbox, "failed.cjs");
  let app: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    mkdirSync(vault);
    writeFileSync(
      script,
      'process.stderr.write("启动失败\\nAuthorization: Bearer syntheticA09Value\\n"+"x".repeat(8192));process.exitCode=23;',
    );
    seedPluginPreferences(vault, { mcp: true });
    app = await launch(vault);
    const page = await app.firstWindow();
    await openMcp(page);
    const tabs = page.getByRole("tablist", { name: "MCP 子页签" });
    await expect(tabs.getByRole("tab")).toHaveText(["服务与策略", "工具目录", "外部来源"]);
    await expect(page.getByText("Web 密钥", { exact: true })).toBeVisible();
    await expect(page.getByText("工具密钥", { exact: true })).toBeVisible();
    await tabs.getByRole("tab", { name: "服务与策略" }).press("ArrowRight");
    const directory = tabs.getByRole("tab", { name: "工具目录" });
    await expect(directory).toBeFocused();
    await directory.press("Enter");
    const filter = page.getByRole("textbox", { name: "筛选能力" });
    await filter.fill("tasks.list");
    await expect(page.getByRole("button", { name: "查看能力 tasks.list", exact: true })).toBeVisible();
    const configuration = { transport: "stdio", command: process.execPath, args: [script], environment: {} };
    const source = await call<Source>(page, "mcp.sources.create", {
      namespace: "a09",
      displayName: "诊断夹具",
      configuration,
    });
    await page.getByRole("button", { name: "管理外部来源" }).press("Enter");
    await page.getByRole("button", { name: "查看 诊断夹具" }).press("Enter");
    const detail = page.getByTestId("mcp-source-detail");
    await expect(detail.getByRole("heading", { name: "诊断夹具" })).toBeFocused();
    const grant = detail.getByRole("button", { name: "核对命令并授权" });
    await grant.click();
    const dialog = page.getByRole("dialog", { name: "授予本机许可" });
    await expect(dialog).toContainText("配置指纹");
    await expect(dialog.getByRole("button", { name: "取消" })).toBeFocused();
    await dialog.getByRole("button", { name: "确认", exact: true }).click();
    await expect(dialog).toBeHidden();
    await detail.getByRole("button", { name: "检查连接" }).click();
    await expect(detail.getByText("退出码", { exact: true }).locator("..")).toContainText("23");
    await expect(detail).toContainText("已截断");
    await expect(detail).not.toContainText("syntheticA09Value");
    // Observe only this test's write. Do not replace the user's clipboard.
    await app.evaluate(({ clipboard }) => {
      const write = clipboard.writeText;
      clipboard.writeText = async (text) => {
        clipboard.writeText = write;
        Object.assign(globalThis, { a09Copy: text });
      };
    });
    await detail.getByRole("button", { name: "复制脱敏诊断" }).click();
    await expect
      .poll(() => app!.evaluate(() => Reflect.get(globalThis, "a09Copy") as string | undefined))
      .toBe("启动失败\n[已脱敏]");
    const readSource = () =>
      call<{ execution: { configurationFingerprint: string; authorizedFingerprint: string | null } }>(
        page,
        "mcp.sources.get",
        { sourceId: source.sourceId },
      );
    const previous = (await readSource()).execution.configurationFingerprint;
    const args = [script, "--changed"];
    await call(page, "mcp.sources.update", {
      ...sourceRef(source),
      displayName: "诊断夹具",
      configuration: { ...configuration, args },
    });
    await expect(grant).toBeVisible();
    await expect(detail.getByLabel("已脱敏的标准错误")).toHaveCount(0);
    expect(
      await call(page, "mcp.sources.check", { sourceId: source.sourceId, expectedRevision: source.revision + 1 }),
    ).toMatchObject({ state: "approval-required" });
    const changed = (await readSource()).execution;
    expect(changed.configurationFingerprint).not.toBe(previous);
    expect(changed.authorizedFingerprint).not.toBe(changed.configurationFingerprint);
    await grant.click();
    await expect(dialog).toContainText("--changed");
    await expect(dialog).toContainText(changed.configurationFingerprint);
    await dialog.getByRole("button", { name: "确认", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(detail.getByRole("button", { name: "撤销本机许可" })).toBeEnabled();
    expect(await readSource()).toMatchObject({
      source: { sourceId: source.sourceId, revision: source.revision + 1, configuration: { args } },
      approved: true,
      execution: {
        sourceRevision: source.revision + 1,
        approved: true,
        configurationFingerprint: changed.configurationFingerprint,
        authorizedFingerprint: changed.configurationFingerprint,
      },
    });
    await detail.getByRole("button", { name: "检查连接" }).click();
    await expect(detail.getByText("退出码", { exact: true }).locator("..")).toContainText("23");
    await expect(detail.getByLabel("已脱敏的标准错误")).toContainText("[已脱敏]");
    await expect(detail).not.toContainText("syntheticA09Value");
  } finally {
    await app?.close().catch(() => undefined);
    rmTree(sandbox);
  }
});
