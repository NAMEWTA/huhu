import { chromium, expect, test, type Browser } from "@playwright/test";
import type { Host } from "../../../plugins/ssh/src/ui/host-record.js";
import { startWorkbenchTopology } from "../../../plugins/ssh/test/workbench-topology.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { browserBinary, desktopCall, localWebLink, sshSessionPanel, sshSidebar } from "./workbench.js";

test("B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界", async () => {
  test.skip(!browserBinary, "需要 Playwright Chromium 或 Microsoft Edge");
  test.setTimeout(90_000);
  const topology = await startWorkbenchTopology();
  const { page: desktop, close } = await openApp({}, withPluginChoices({ ssh: true }));
  let browser: Browser | undefined;
  try {
    await expect(desktop.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    const invite = await localWebLink(desktop);
    if (!browserBinary) throw new Error("未找到原 Chromium 测试夹具可执行文件");
    browser = await chromium.launch({ executablePath: browserBinary });
    const web = await browser.newPage({ viewport: { width: 960, height: 720 } });
    await web.goto(invite);
    await web.getByRole("button", { name: "远程连接", exact: true }).first().click();
    const ssh = web.getByTestId("ssh-module");
    const form = web.getByTestId("ssh-host-dialog");
    for (const [index, node] of topology.nodes.entries()) {
      await (await sshSidebar(web)).getByRole("button", { name: "新建主机", exact: true }).click();
      await form.getByLabel("显示名称").fill(node.name);
      await form.getByLabel("主机名或 IP").fill(node.host);
      await form.getByLabel("端口", { exact: true }).fill(String(node.port));
      await form.getByLabel("用户名").fill(node.user);
      await form.getByLabel("密码", { exact: true }).fill(node.password);
      if (index === 0) {
        await form.getByLabel("独立加密口令").fill("ssh-fixture-wrap");
        await form.getByLabel("再次输入口令").fill("ssh-fixture-wrap");
      }
      await expect(form.getByRole("button", { name: "仅内存临时连接" })).toHaveCount(0);
      if (index > 0) {
        await form.getByRole("radio", { name: "经跳板" }).check();
        await form
          .getByLabel("添加跳板")
          .selectOption({ label: topology.nodes[index - 1]!.name + " · " + topology.nodes[index - 1]!.host });
      }
      await form.getByTestId("ssh-host-save").click();
      await expect(form).toBeHidden();
    }

    const profile = (await desktopCall<Host[]>(desktop, "ssh.hosts.list")).find(({ name }) => name === "D")!;
    await ssh.getByTestId("ssh-host-edit").click();
    await form.getByLabel("显示名称").fill("Web 的旧草稿");
    const { id, revision, auth, authState: _authState, configured: _configured, ...input } = profile;
    await desktopCall(desktop, "ssh.hosts.configure", {
      ...input,
      name: "D 已由桌面保存",
      hostId: id,
      expectedRevision: revision,
      authKind: auth.kind,
      credentials: [],
    });
    await form.getByTestId("ssh-host-save").click();
    await expect(form.getByRole("alert")).toContainText("当前草稿已保留");
    await expect(form.getByLabel("显示名称")).toHaveValue("Web 的旧草稿");
    await form.getByRole("button", { name: "取消", exact: true }).click();

    await ssh.getByRole("button", { name: "连接", exact: true }).click();
    for (const node of topology.nodes) {
      const review = web.getByTestId("hostkey-dialog");
      await expect(review).toContainText(node.server.fingerprint);
      await review.getByRole("button", { name: "信任并连接", exact: true }).click();
    }
    await expect(ssh.getByRole("button", { name: "断开连接", exact: true })).toBeVisible();
    await expect(ssh.getByTestId("terminal-view")).toHaveAttribute("data-state", "open");
    await sshSessionPanel(web, "文件");
    const files = ssh.getByTestId("files-panel");
    await expect(files.getByTestId("files-upload-from")).toHaveCount(0);
    const bytes = Buffer.from([0, 255, 21]);
    await files.getByRole("button", { name: "上传", exact: true }).click();
    const upload = web.getByRole("dialog", { name: "上传文件", exact: true });
    await upload
      .getByLabel("浏览器客户端文件")
      .setInputFiles({ name: "隔离 D.bin", mimeType: "application/octet-stream", buffer: bytes });
    await upload.getByRole("button", { name: "从浏览器上传" }).click();
    await expect(upload.getByText("已发布 1 个文件。", { exact: true })).toBeVisible();
    await upload.getByRole("button", { name: "关闭", exact: true }).click();
    expect(topology.nodes[3]!.server.fs.files.get("/home/test/隔离 D.bin")).toEqual(bytes);

    await sshSessionPanel(web, "隧道");
    await web.getByRole("button", { name: "新建规则" }).click();
    const rule = web.getByRole("dialog", { name: "新建转发规则" });
    await rule.getByLabel("规则名称").fill("获邀 Web 监听");
    await rule.getByRole("combobox", { name: "SSH 主机", exact: true }).selectOption(id);
    await rule.getByRole("combobox", { name: "转发模式", exact: true }).selectOption("socks5");
    await expect(rule.getByRole("combobox", { name: "出口中继", exact: true })).toHaveValue("ssh");
    await rule.getByLabel("自动分配监听端口").check();
    await rule.getByRole("button", { name: "保存规则" }).click();
    await expect(rule).toBeHidden();
    const row = web.getByTestId("ssh-forward-rule").filter({ hasText: "获邀 Web 监听" });
    const toggle = row.getByRole("switch", { name: "获邀 Web 监听 启用转发", exact: true });
    const [started] = await Promise.all([
      web.waitForResponse(
        (response) =>
          response.url().endsWith("/api/v1/call") &&
          response.request().method() === "POST" &&
          response.request().postDataJSON()?.capability === "ssh.forwarding.runs.start",
      ),
      toggle.click(),
    ]);
    expect(await started.json()).toMatchObject({ ok: true });
    await expect(row).toContainText(/服务端实际监听 127\.0\.0\.1:[1-9]/);
    await toggle.click();
    await expect(row.getByRole("status")).toHaveText("已停止");
  } finally {
    await browser?.close();
    await close();
    await topology.close();
  }
});
