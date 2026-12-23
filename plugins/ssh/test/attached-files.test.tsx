// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { FileSession } from "../src/shared/files.js";
import { AttachedFiles } from "../src/ui/FileWorkspace.js";

// Reuse the desktop renderer for the component test.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const session = (shellId: string | undefined): FileSession => ({
  fileSessionId: "files-1",
  connectionId: "connection",
  hostId: "host",
  name: "主机",
  host: "127.0.0.1",
  user: "wta",
  port: 22,
  state: "ready",
  ...(shellId ? { shellId } : {}),
});
const call = vi.fn(async (capability: string, input: Record<string, unknown> = {}): Promise<unknown> => {
  if (capability === "ssh.fileSessions.open") return session(input["shellId"] as string | undefined);
  if (capability === "ssh.fileSessions.bindShell") return session(input["shellId"] as string);
  return {};
});
const engine = { call };
vi.mock("@huhu/workbench", () => ({
  useEngine: () => engine,
  useEngineEvents: () => undefined,
  useQueryClient: () => ({}),
  useCapability: () => ({ data: undefined }),
  host: () => ({}),
}));
const mounts = vi.hoisted(() => ({ count: 0, shell: "", follow: false }));
vi.mock("../src/ui/FilesPanel.js", async () => {
  const { createElement, useEffect } = await import("react");
  return {
    FilesPanel: ({ session, followDirectory }: { session: FileSession; followDirectory: boolean }) => {
      mounts.shell = session.shellId ?? "";
      mounts.follow = followDirectory;
      useEffect(() => {
        mounts.count++;
      }, []);
      return createElement("div", { "data-testid": "files-panel", "data-shell": session.shellId ?? "" });
    },
  };
});

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  call.mockClear();
  mounts.count = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = (shellId: string | null) =>
  act(
    async () => void root.render(<AttachedFiles hostId="host" shellId={shellId} onOpen={() => {}} followDirectory />),
  );
const calls = (capability: string) => call.mock.calls.filter(([name]) => name === capability);

test("切换活动分栏只改绑目录跟随观察的 Shell：文件会话不关闭、不重建，面板不重新挂载", async () => {
  await render("shell-a");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(calls("ssh.fileSessions.open")).toEqual([
    ["ssh.fileSessions.open", { hostId: "host", shellId: "shell-a", attached: true }, { write: true }],
  ]);
  expect(mounts.shell).toBe("shell-a");

  await render("shell-b");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(calls("ssh.fileSessions.bindShell")).toEqual([
    ["ssh.fileSessions.bindShell", { fileSessionId: "files-1", shellId: "shell-b" }, { write: true }],
  ]);
  expect(calls("ssh.fileSessions.open")).toHaveLength(1);
  expect(calls("ssh.fileSessions.close")).toHaveLength(0);
  expect(mounts.shell).toBe("shell-b");
  expect(mounts.count).toBe(1);

  // 切回时同样只改绑，进行中的文件工作不被中断。
  await render("shell-a");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(calls("ssh.fileSessions.bindShell")).toHaveLength(2);
  expect(calls("ssh.fileSessions.close")).toHaveLength(0);
  expect(mounts.count).toBe(1);
});

test("初始没有活动 Shell 时先打开不带 Shell 的会话，Shell 出现后只改绑；卸载时才关闭会话", async () => {
  await render(null);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(calls("ssh.fileSessions.open")).toEqual([
    ["ssh.fileSessions.open", { hostId: "host", attached: true }, { write: true }],
  ]);
  await render("shell-a");
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(calls("ssh.fileSessions.bindShell")).toHaveLength(1);
  expect(calls("ssh.fileSessions.open")).toHaveLength(1);
  await act(() => root.render(<div />));
  expect(calls("ssh.fileSessions.close")).toEqual([
    ["ssh.fileSessions.close", { fileSessionId: "files-1", attached: true }, { write: true }],
  ]);
});

test("在改绑完成前切回原分栏，按顺序恢复观察目标并暂停目录跟随", async () => {
  await render("shell-a");
  let release!: (value: FileSession) => void;
  const pendingBind = new Promise<FileSession>((resolve) => {
    release = resolve;
  });
  call.mockImplementationOnce(() => pendingBind);
  await render("shell-b");
  await render("shell-a");
  expect(mounts.follow).toBe(false);
  expect(calls("ssh.fileSessions.bindShell")).toHaveLength(1);
  await act(async () => release(session("shell-b")));
  expect(calls("ssh.fileSessions.bindShell")).toEqual([
    ["ssh.fileSessions.bindShell", { fileSessionId: "files-1", shellId: "shell-b" }, { write: true }],
    ["ssh.fileSessions.bindShell", { fileSessionId: "files-1", shellId: "shell-a" }, { write: true }],
  ]);
  expect(mounts.shell).toBe("shell-a");
  expect(mounts.follow).toBe(true);
  expect(mounts.count).toBe(1);
});
