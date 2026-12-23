import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { withPluginChoices } from "../helpers/launch.js";
import { chromium, expect, test, type Browser, type Page, type WebSocketRoute } from "@playwright/test";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { CapabilityResult, TaskDto, TaskFolderWriteResult } from "../../../packages/contracts/src/index.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { openCandidateDesktop } from "../helpers/candidate-desktop.js";
import { disposeCandidate } from "../helpers/candidate-package.js";
import { call } from "../knowledge/session-slow-bridge.js";

test.afterAll(disposeCandidate);

async function nextTasks(page: Page) {
  await page.getByRole("button", { name: "任务", exact: true }).first().click();
  await page.getByTestId("task-nav-next").click();
}

test("CLI 与 MCP 创建的待办即时进入 Tasks", async ({ browserName }, testInfo) => {
  void browserName;
  test.skip(process.env["HUHU_EXTERNAL_TASK_WEB_ACCEPTANCE"] !== "1", "通过隔离的候选安装包包装器运行");
  test.setTimeout(150_000);
  const candidate = await openCandidateDesktop({
    prepareVault: withPluginChoices({ mcp: true }),
    identityAttachment: "external-task-candidate-identity",
  });
  const { page, vault } = candidate;
  let browser: Browser | undefined;
  let failed = false;
  const cleanupErrors: unknown[] = [];
  try {
    const endpoint = await page.evaluate(() => window.huhuHost.engine());
    const cli = async <T>(...args: string[]): Promise<CapabilityResult<T>> => {
      const result = await promisify(execFile)(
        path.join(candidate.resources, "bin", "huhu"),
        [...args, "--vault", vault, "--json"],
        { env: candidate.env, timeout: 20_000 },
      ).catch((error: unknown) => {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === 1 &&
          "stdout" in error &&
          typeof error.stdout === "string"
        )
          return { stdout: error.stdout };
        throw error;
      });
      return JSON.parse(result.stdout) as CapabilityResult<T>;
    };
    const value = <T>(result: CapabilityResult<T>): T => {
      if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
      return result.data;
    };
    const readCli = async (id: string) => {
      const file = testInfo.outputPath(`external-task-${randomUUID()}.json`);
      await writeFile(file, JSON.stringify({ id }), { mode: 0o600, flag: "wx" });
      return value(await cli<TaskDto>("call", "tasks.read", "--input-file", file));
    };
    const initial = { title: "CLI 原始任务" };
    const cliKey = randomUUID();
    const createCli = () =>
      cli<TaskDto>("tasks", "create", "--title", initial.title, "--folder", "root", "--intent-key", cliKey);
    expect(await createCli()).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    const token = await call<{ id: string; token: string }>(page, "access.keys.create", {
      purpose: "tool",
      name: "D09 合成外部调用",
    });
    await call(page, "gateway.mcp.update", { enabled: true });
    const url = `${endpoint.baseUrl}/mcp`;
    const session = await openMcpSession(url, token.token);
    const mcp = async <T = TaskDto>(capability: string, input: unknown, intentKey?: string) => {
      const response = await mcpRequest(
        url,
        token.token,
        mcpRpc("tools/call", {
          name: capability.replaceAll(".", "_"),
          arguments: input,
          ...(intentKey && { _meta: { "huhu.dev/intent-key": intentKey } }),
        }),
        session,
      );
      expect(response.status).toBe(200);
      return (await response.json()).result as {
        isError?: boolean;
        structuredContent?: { data: T; opId?: string };
        content: { text: string }[];
      };
    };
    const closed = await mcp("tasks.create", initial);
    expect(closed.isError).toBe(true);
    expect(JSON.parse(closed.content[0]!.text)).toMatchObject({ code: "CAPABILITY_NOT_EXPOSED" });
    for (const capability of [
      "tasks.create",
      "tasks.update",
      "tasks.read",
      "tasks.setStatus",
      "tasks.dependencies.graph",
      "tasks.dependencies.remove",
    ])
      await call(page, "gateway.update", { capability, exposed: true });
    const { folder } = await call<TaskFolderWriteResult>(page, "tasks.folders.create", {
      name: "外部任务分类",
      parentId: null,
    });

    const { link } = await createWebAccess(page, await startLocalHost(page), "外部任务");
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const web = await context.newPage();
    let eventSocket: WebSocketRoute | undefined;
    let suppressReplay = false;
    await web.routeWebSocket(/\/ws\/events(?:\?|$)/, (socket) => {
      eventSocket = socket;
      socket.connectToServer().onMessage((message) => {
        if (!suppressReplay) socket.send(message);
      });
    });
    await connectWebWorkbench(web, link);
    await expect(web.getByTestId("home-dashboard")).toBeVisible();
    await nextTasks(page);
    await nextTasks(web);

    const created = value(await createCli());
    expect(created).toMatchObject({ type: "human", status: "open", origin: { kind: "external", caller: "cli" } });
    expect(value(await createCli()).id).toBe(created.id);
    const row = (surface: Page, id = created.id) =>
      surface.getByTestId("task-row").and(surface.locator(`[data-task-id="${id}"]`));
    for (const surface of [page, web]) {
      await expect(row(surface)).toHaveCount(1);
      await expect(row(surface)).toContainText(initial.title);
      await row(surface)
        .getByRole("button", { name: `打开任务 ${initial.title}`, exact: true })
        .click();
      await expect(surface.getByTestId("task-creation-source")).toHaveText("外部 CLI");
    }
    const childInput = { title: "MCP 新建的后续任务", folderId: folder.id, prerequisiteIds: [created.id] };
    const mcpKey = randomUUID();
    const childCreated = await mcp("tasks.create", childInput, mcpKey);
    expect(childCreated.structuredContent?.data).toMatchObject({
      type: "human",
      status: "open",
      origin: { kind: "external", caller: "mcp" },
    });
    const child = childCreated.structuredContent!.data;
    expect((await mcp("tasks.create", childInput, mcpKey)).structuredContent).toEqual(childCreated.structuredContent);
    for (const surface of [page, web]) {
      await expect(row(surface, child.id)).toHaveCount(0);
      await expect(
        surface.getByTestId("task-dependencies").getByRole("button", { name: child.title, exact: true }),
      ).toBeVisible();
    }
    const editedTitle = "MCP 已修改的同一任务";
    const editedBody = "MCP 更新后桌面与浏览器读取同一版本";
    const updated = await mcp("tasks.update", {
      id: created.id,
      expectedVersion: created.version,
      patch: { title: editedTitle, body: editedBody },
    });
    expect(updated.isError, JSON.stringify(updated.content)).not.toBe(true);
    expect(updated.structuredContent?.data).toMatchObject({ id: created.id, title: editedTitle, body: editedBody });
    for (const surface of [page, web]) {
      await expect(row(surface)).toHaveCount(1);
      await expect(row(surface)).toContainText(editedTitle);
      await expect(surface.getByTestId("detail-title")).toHaveValue(editedTitle);
      await expect(surface.getByTestId("task-detail")).toContainText(editedBody);
    }
    await expect.poll(() => Boolean(eventSocket)).toBe(true);
    const initialSocket = eventSocket!;
    const nextCount = web.getByTestId("task-nav-next").locator(".tasks-count");
    const previousCount = Number(await nextCount.textContent());
    const search = web.getByTestId("task-search");
    await search.fill("MCP");
    const editor = web.getByTestId("task-detail-editor");
    const draft = editor.getByRole("textbox", { name: "任务名称" });
    await draft.fill("尚未提交的本地草稿");

    suppressReplay = true;
    await context.setOffline(true);
    await initialSocket.close();
    const moved = await mcp("tasks.update", {
      id: created.id,
      expectedVersion: updated.structuredContent!.data.version,
      patch: { folderId: folder.id },
    });
    expect(moved.structuredContent?.data).toMatchObject({ id: created.id, folderId: folder.id });
    const graph = await mcp<{ graphVersion: string }>("tasks.dependencies.graph", {});
    const removed = await mcp<{ changed: boolean }>(
      "tasks.dependencies.remove",
      { beforeId: created.id, afterId: child.id, expectedGraphVersion: graph.structuredContent!.data.graphVersion },
      randomUUID(),
    );
    expect(removed.structuredContent?.data.changed).toBe(true);
    await context.setOffline(false);
    await expect.poll(() => eventSocket !== initialSocket).toBe(true);
    await expect(draft).toHaveValue("尚未提交的本地草稿");
    await expect(search).toHaveValue("MCP");
    await expect(web.getByTestId("detail-props").getByText(folder.name, { exact: true })).toHaveCount(1);
    await editor.getByRole("button", { name: "取消", exact: true }).click();
    await expect(nextCount).toHaveText(String(previousCount + 1));
    const regraphed = await mcp<{ graphVersion: string }>("tasks.dependencies.graph", {});
    expect(regraphed.structuredContent!.data.graphVersion).not.toBe(graph.structuredContent!.data.graphVersion);
    for (const surface of [page, web]) {
      await expect(surface.getByTestId("task-dependencies")).toBeVisible();
      await expect(
        surface.getByTestId("task-dependencies").getByRole("button", { name: child.title, exact: true }),
      ).toHaveCount(0);
    }
    suppressReplay = false;

    const completion = value(await cli<TaskDto>("tasks", "status", created.id, "completed"));
    expect(completion.status).toBe("completed");
    await page
      .getByTestId("task-detail")
      .getByRole("button", { name: `重新打开 ${editedTitle}` })
      .click();
    await expect.poll(async () => (await readCli(created.id)).status).toBe("open");
    await call(page, "gateway.update", { capability: "tasks.update", exposed: false });
    const current = await readCli(created.id);
    const denied = await mcp("tasks.update", {
      id: created.id,
      expectedVersion: current.version,
      patch: { title: "撤权后不应出现" },
    });
    expect(denied.isError).toBe(true);
    expect(JSON.parse(denied.content[0]!.text)).toMatchObject({ code: "CAPABILITY_NOT_EXPOSED" });
    expect(await readCli(created.id)).toMatchObject({
      title: editedTitle,
      version: current.version,
      folderId: folder.id,
    });
    await testInfo.attach("external-task-shared-identity", {
      body: JSON.stringify({
        taskId: created.id,
        mcpTaskId: child.id,
        graphVersion: current.graphVersion,
        version: current.version,
        desktopOrigin: endpoint.baseUrl,
        webOrigin: new URL(web.url()).origin,
      }),
      contentType: "application/json",
    });
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    for (const cleanup of [() => browser?.close(), () => candidate.close()]) {
      try {
        await cleanup();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    if (failed && cleanupErrors.length)
      await testInfo
        .attach("external-task-cleanup-errors", {
          body: cleanupErrors.map(String).join("\n"),
          contentType: "text/plain",
        })
        .catch(() => {});
  }
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors, "外部任务联验清理失败");
});
