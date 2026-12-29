import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { WorkspaceRun } from "../../../plugins/ssh/src/shared/workspace.js";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { approve, desktopCall, expectSshWindowStyles, openSsh, saveHost, sshTool } from "./workbench.js";

test("H4.3 原生窗口接管同一 SSH 终端并回放，启动失败保留原窗口输入", async () => {
  test.skip(!["linux", "win32"].includes(process.platform), "需要 Linux 或 Windows 桌面");
  test.setTimeout(65_000);
  const password = randomUUID();
  let keys = "";
  const server = await startFakeSsh({
    password,
    onShellInput: (text) => {
      keys += text;
    },
  });
  try {
    const fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { app, page } = fixture;
    try {
      await openSsh(page);
      const { hostId } = await saveHost(page, "换窗终端", server.port, password);
      await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
        name: "换窗工作区",
        layout: { kind: "one" },
        panes: [{ hostId }],
      });
      await sshTool(page, "工作区模板");
      await page.getByRole("button", { name: /换窗工作区.*代次 1/ }).click();
      const run = page.getByTestId("ssh-workspace-run");
      await run.getByRole("button", { name: "信任并连接", exact: true }).click();
      const pane = run.getByTestId("ssh-workspace-run-pane");
      const terminal = pane.getByTestId("terminal-view");
      const move = pane.getByRole("button", { name: "将终端移至新窗口", exact: true });
      await expect(terminal.locator(".xterm-rows")).toContainText("welcome");
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("handoff-history");
      await expect(terminal.locator(".xterm-rows")).toContainText("handoff-history");

      const [destination] = await Promise.all([app.waitForEvent("window"), move.click()]);
      const view = destination.getByTestId("ssh-terminal-window");
      const shellId = await pane.getAttribute("data-session-id");
      await expect(view).toHaveAttribute("data-shell-id", shellId!);
      await expectSshWindowStyles(destination, "terminal");
      await expect(terminal.getByTestId("terminal-observer")).toBeVisible();
      await expect(view.getByTestId("terminal-view")).not.toHaveAttribute("inert");
      await expect(view.locator(".xterm-rows")).toContainText("handoff-history");
      await expect(view.locator(".xterm-helper-textarea")).toBeFocused();
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("blocked-source");
      await view.locator(".xterm-helper-textarea").focus();
      await destination.keyboard.insertText("destination-control");
      await expect.poll(() => keys).toBe("handoff-historydestination-control");
      await destination.close();
      await expect(terminal.getByTestId("terminal-observer")).toHaveCount(0);

      await page.context().routeWebSocket(
        (url) => url.pathname.endsWith(`/${shellId}`) && url.searchParams.get("mode") === "observe",
        (socket) => socket.close(),
      );
      await move.click();
      await expect(pane.getByRole("alert")).toContainText("原窗口仍可使用", { timeout: 18_000 });
      await terminal.locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("source-retained");
      await expect.poll(() => keys).toBe("handoff-historydestination-controlsource-retained");
      await expect(pane).toHaveAttribute("data-session-id", shellId!);
      expect(server.conns).toHaveLength(1);
    } finally {
      await fixture.close();
    }
  } finally {
    await server.close();
  }
});

test("H4.3 整工作区换窗和移回保留布局、全部分栏与焦点，目标分栏失败时保持原窗口", async () => {
  test.skip(!["linux", "win32"].includes(process.platform), "需要 Linux 或 Windows 桌面");
  test.setTimeout(65_000);
  const password = randomUUID();
  const keys: string[][] = [[], []];
  const left = await startFakeSsh({ password, onShellInput: (text) => keys[0]!.push(text) });
  const right = await startFakeSsh({ password, onShellInput: (text) => keys[1]!.push(text) });
  try {
    const fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { app, page } = fixture;
    try {
      await openSsh(page);
      const a = await saveHost(page, "迁移左栏", left.port, password);
      const b = await saveHost(page, "迁移右栏", right.port, password);
      const started = await desktopCall<WorkspaceRun>(page, "ssh.workspace.runs.start", {
        name: "整组迁移",
        layout: { kind: "two" },
        panes: [{ hostId: a.hostId }, { hostId: b.hostId }],
      });
      await approve(page, a.hostId);
      await approve(page, b.hostId);
      await sshTool(page, "工作区模板");
      await page.getByRole("button", { name: /整组迁移/ }).click();
      const source = page.getByTestId("ssh-workspace-run");
      // 「将工作区移至新窗口」在分栏操作菜单里：先打开菜单再点选；Esc 收起后焦点回到触发器，不占用终端输入。
      const paneMenu = source.getByRole("button", { name: "分栏操作", exact: true });
      const move = page
        .getByRole("menu", { name: "分栏操作", exact: true })
        .getByRole("menuitem", { name: "将工作区移至新窗口" });
      const openMove = async () => {
        await paneMenu.click();
        await move.click();
      };
      const expectMovable = async () => {
        await paneMenu.click();
        await expect(move).toBeEnabled();
        await page.keyboard.press("Escape");
        await expect(move).toBeHidden();
      };
      await expectMovable();
      const original = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
        ({ id }) => id === started.id,
      )!;
      const sourcePanes = source.getByTestId("ssh-workspace-run-pane");
      for (const [index, text] of ["left-history", "right-history"].entries()) {
        await sourcePanes.nth(index).locator(".xterm-helper-textarea").focus();
        await page.keyboard.insertText(text);
        await expect(sourcePanes.nth(index).locator(".xterm-rows")).toContainText(text);
      }
      const [destination] = await Promise.all([app.waitForEvent("window"), openMove()]);
      const moved = destination.getByTestId("ssh-workspace-window");
      await expect(moved).toHaveAttribute("data-layout-revision", original.layoutRevision ?? original.id);
      await expectSshWindowStyles(destination, "workspace");
      await expect(source.getByText("工作区已移至新窗口。关闭该窗口可移回。")).toBeVisible();
      const movedPanes = moved.getByTestId("ssh-workspace-run-pane");
      for (const [index, pane] of original.panes.entries()) {
        await expect(movedPanes.nth(index)).toHaveAttribute("data-pane-id", pane.paneId);
        await expect(movedPanes.nth(index)).toHaveAttribute("data-session-id", pane.sessionId!);
        await expect(movedPanes.nth(index).getByTestId("terminal-view")).not.toHaveAttribute("inert");
        await expect(movedPanes.nth(index).locator(".xterm-rows")).toContainText(
          index === 0 ? "left-history" : "right-history",
        );
      }
      await expect(movedPanes.last().locator(".xterm-helper-textarea")).toBeFocused();
      await destination.keyboard.insertText("moved-right");
      await movedPanes.first().locator(".xterm-helper-textarea").focus();
      await destination.keyboard.insertText("moved-left");
      await moved.getByRole("button", { name: "将工作区移回" }).click();
      await expect(sourcePanes.first().locator(".xterm-helper-textarea")).toBeFocused();
      await page.keyboard.insertText("restored-left");
      await expect
        .poll(() => keys.map((chunks) => chunks.join("")))
        .toEqual(["left-historymoved-leftrestored-left", "right-historymoved-right"]);
      await expectMovable();

      const failedShell = original.panes[1]!.sessionId!;
      await page.context().routeWebSocket(
        (url) => url.pathname.endsWith(`/${failedShell}`) && url.searchParams.get("mode") === "observe",
        (socket) => socket.close(),
      );
      await openMove();
      await expect(source.getByRole("alert")).toContainText("原窗口仍可使用", { timeout: 18_000 });
      await sourcePanes.last().locator(".xterm-helper-textarea").focus();
      await page.keyboard.insertText("source-right");
      await expect.poll(() => keys[1]!.join("")).toBe("right-historymoved-rightsource-right");
      const current = (await desktopCall<WorkspaceRun[]>(page, "ssh.workspace.runs.list")).find(
        ({ id }) => id === started.id,
      )!;
      expect(current).toEqual(original);
      expect(left.conns).toHaveLength(1);
      expect(right.conns).toHaveLength(1);
    } finally {
      await fixture.close();
    }
  } finally {
    await left.close();
    await right.close();
  }
});
