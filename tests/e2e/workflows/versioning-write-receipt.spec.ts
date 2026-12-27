import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { graphGitOverrides, initGraphRepository } from "../../../packages/ui/test/commit-graph-fixture.js";
import { openOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { connectWebWorkbench, createWebAccess, startLocalHost } from "../helpers/public-workbench.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

test.use({ trace: "off", video: "off", screenshot: "off" });

const file = "partial.md";
const draft = "private-draft.md";
const staged = "确认时的暂存正文";
const working = "后来另存的工作区正文\n";
const message = "只提交暂存内容\n\n保留后续编辑和未跟踪草稿";
const capability = "git.commit.approved";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestKey = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
type CommitRequest = {
  capability: string;
  input: unknown;
  intentKey: string;
  idempotencyKey: string;
  requestId: string;
};

async function openRepository() {
  let git!: ReturnType<typeof initGraphRepository>;
  const app = await openOwnedApp(
    graphGitOverrides(tmpdir()),
    withPluginChoices({ versioning: true }, (root) => {
      git = initGraphRepository(root);
      git("config", "core.autocrlf", "false");
      writeFileSync(join(root, file), "最初的正文\n", { flag: "wx" });
      git("add", "--", file);
      git("commit", "-qm", "原始提交");
      writeFileSync(join(root, file), staged + "\n");
      git("add", "--", file);
      writeFileSync(join(root, file), working);
      writeFileSync(join(root, draft), "未跟踪草稿\n", { flag: "wx" });
    }),
  );
  const snapshot = () => ({
    head: git("rev-parse", "HEAD"),
    symbolicRef: git("symbolic-ref", "HEAD"),
    index: createHash("sha256")
      .update(readFileSync(join(app.vault, ".git", "index")))
      .digest("hex"),
    blob: git("rev-parse", ":" + file),
    working: readFileSync(join(app.vault, file), "utf8"),
    draft: readFileSync(join(app.vault, draft), "utf8"),
    untracked: git("ls-files", "--others", "--", draft),
  });
  return { ...app, git, snapshot };
}

async function reviewCommit(page: Page, before: { head: string; symbolicRef: string; index: string }) {
  await engineReady(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.getByRole("button", { name: "版本历史", exact: true }).first().click();
  await expect(page.getByTestId("commit-graph")).toBeVisible();
  await page.getByRole("button", { name: "返回 Git 变更", exact: true }).click();
  const panel = page.getByTestId("git-page");
  await panel.getByRole("button", { name: "暂存区", exact: true }).click();
  const input = panel.getByLabel("提交说明");
  const submit = panel.getByRole("button", { name: "提交", exact: true });
  await input.fill(message);
  await submit.click();
  const dialog = page.getByRole("dialog", { name: "确认提交" });
  await expect(dialog.getByTestId("git-commit-message-review")).toHaveText(message);
  await expect(dialog.getByTestId("git-commit-paths").locator("li")).toHaveText([file]);
  const pin = dialog.getByTestId("git-commit-pin");
  const id = await pin.locator("code").first().innerText();
  const intentKey = await pin.locator("code").last().innerText();
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  expect(intentKey).toMatch(uuid);
  const { head, symbolicRef, index } = before;
  await expect(pin.locator("dd")).toHaveText([id, symbolicRef, head, index, intentKey]);
  const confirm = dialog.getByRole("button", { name: "确认提交", exact: true });
  await expect(confirm).toBeEnabled();
  const approved = { message, paths: [file], expected: { id, head, symbolicRef, index } };
  const assertOneWrite = (writes: CommitRequest[]) => {
    expect(writes).toEqual([
      {
        capability,
        input: approved,
        intentKey,
        idempotencyKey: expect.stringMatching(requestKey),
        requestId: expect.stringMatching(requestKey),
      },
    ]);
    const { idempotencyKey, requestId } = writes[0]!;
    expect(new Set([intentKey, idempotencyKey, requestId]).size).toBe(3);
  };
  return {
    confirm,
    input,
    submit,
    intentKey,
    assertOneWrite,
    receipt: panel.getByTestId("git-commit-receipt"),
  };
}

test("B03 真实提交后断线，自动回查也中断时保留说明，手动只查原提交一次", async () => {
  const { page, git, snapshot, close } = await openRepository();
  try {
    const before = snapshot();
    expect(before).toMatchObject({ working, draft: "未跟踪草稿\n", untracked: draft });
    expect(git("show", ":" + file)).toBe(staged);
    const { confirm, input, submit, intentKey, assertOneWrite, receipt } = await reviewCommit(page, before);
    const writes: CommitRequest[] = [];
    const accepted: { ok: boolean; data: { id: string }; opId: string }[] = [];
    await page.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON() as CommitRequest | null;
      if (request?.capability !== capability && request?.capability !== "git.commit") return route.continue();
      writes.push(request);
      if (writes.length !== 1) return route.abort("failed");
      // The real engine must finish before only the renderer's response is lost.
      const response = await route.fetch();
      try {
        accepted.push(await response.json());
      } finally {
        await response.dispose();
        await route.abort("failed");
      }
    });
    const checks: { method: string; query: Record<string, string> }[] = [];
    await page.route(
      (url) => url.pathname === "/api/v1/operations",
      async (route) => {
        const request = route.request();
        const query = Object.fromEntries(new URL(request.url()).searchParams);
        checks.push({ method: request.method(), query });
        if (checks.length === 1) return route.abort("failed");
        return route.continue();
      },
    );
    await confirm.click();
    await expect(receipt).toContainText("暂时无法读取原提交回执", { timeout: 20_000 });
    await expect(input).toHaveValue(message);
    await expect(input).toBeDisabled();
    await expect(submit).toBeDisabled();
    assertOneWrite(writes);
    const lookup = { method: "GET", query: { capability, intentKey } };
    expect(checks).toEqual([lookup]);
    const head = git("rev-parse", "HEAD");
    expect(head).not.toBe(before.head);
    expect(accepted).toMatchObject([{ ok: true, opId: expect.stringMatching(uuid), data: { id: head } }]);
    expect(snapshot()).toEqual({ ...before, head });
    const recovered = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/operations");
    await receipt.getByRole("button", { name: "回查原提交", exact: true }).click();
    expect(await (await recovered).json()).toMatchObject({
      ok: true,
      data: {
        capability,
        operationId: accepted[0]!.opId,
        state: "completed",
        result: { ok: true, data: { id: head } },
      },
    });
    await expect(receipt).toContainText("已创建提交");
    await expect(receipt.locator("code")).toHaveText(head);
    await expect(input).toBeEnabled();
    await expect(input).toHaveValue("");
    expect(checks).toEqual([lookup, lookup]);
    expect(writes).toHaveLength(1);
    expect(snapshot()).toEqual({ ...before, head });
    expect(git("log", "-1", "--format=%P")).toBe(before.head);
    expect(git("log", "-1", "--format=%B")).toBe(message);
    expect(git("diff", "--name-only", before.head, head)).toBe(file);
    expect(git("rev-parse", "HEAD:" + file)).toBe(before.blob);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(git("diff", "--name-only")).toBe(file);
  } finally {
    await close();
  }
});

test("B03 受邀 Web 确认提交后、请求到达前撤权，旧请求被拒且 HEAD、暂存与工作区不变", async () => {
  test.setTimeout(90_000);
  const { page, git, snapshot, close } = await openRepository();
  const release = Promise.withResolvers<void>();
  let browser: Browser | undefined;
  try {
    await engineReady(page);
    const access = await createWebAccess(page, await startLocalHost(page), "B03 提交前撤权");
    browser = await chromium.launch({ headless: true });
    const web = await browser.newPage({
      viewport: { width: 1360, height: 900 },
      locale: "zh-CN",
      reducedMotion: "reduce",
    });
    await connectWebWorkbench(web, access.link);
    const before = snapshot();
    const { confirm, assertOneWrite } = await reviewCommit(web, before);
    const writes: CommitRequest[] = [];
    const statuses: number[] = [];
    await web.route("**/api/v1/call", async (route) => {
      const request = route.request().postDataJSON() as CommitRequest | null;
      if (request?.capability !== capability && request?.capability !== "git.commit") return route.continue();
      writes.push(request);
      // Hold transport only. Admission and its refusal both belong to the real host.
      await release.promise;
      const response = await route.fetch();
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      await route.fulfill({ response });
      statuses.push(response.status());
    });
    await confirm.click();
    await expect.poll(() => writes.length).toBe(1);
    assertOneWrite(writes);
    expect(snapshot()).toEqual(before);
    expect(await call(page, "access.keys.revoke", { id: access.id })).toEqual({ revoked: true });
    await expect(web.getByRole("alert").filter({ hasText: "浏览器会话已失效" })).toBeVisible({ timeout: 12_000 });
    await expect(web.getByLabel("网页访问密钥", { exact: true })).toBeVisible();
    await expect(web.getByTestId("git-page")).toHaveCount(0);
    expect((await web.request.get(access.origin + "/api/v1/bootstrap")).status()).toBe(401);
    release.resolve();
    await expect.poll(() => statuses).toEqual([401]);
    await expect(web.getByText("已创建提交", { exact: true })).toHaveCount(0);
    await expect(web.getByLabel("提交说明")).toHaveCount(0);
    expect(writes).toHaveLength(1);
    expect(snapshot()).toEqual(before);
    expect(git("diff", "--cached", "--name-only")).toBe(file);
    expect(git("show", ":" + file)).toBe(staged);
    expect(git("diff", "--name-only")).toBe(file);
    expect(git("rev-list", "--count", "HEAD")).toBe("1");
  } finally {
    release.resolve();
    await browser?.close();
    await close();
  }
});
