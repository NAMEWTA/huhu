// @vitest-environment jsdom
import { CrossfadeSwitch } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DirectoryFollowState, FileSession, PreparedFileDirectory } from "../src/shared/files.js";
import { FilesPanel } from "../src/ui/FilesPanel.js";
import { saveDevicePreferences } from "../src/ui/device-preferences.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

const session: FileSession = {
  fileSessionId: "files",
  connectionId: "connection",
  hostId: "host",
  name: "test",
  host: "localhost",
  user: "test",
  port: 22,
  state: "ready",
  shellId: "shell",
};
const entries = [{ name: "docs", type: "dir" as const, size: 0, mtime: 0, mode: "755" }];
const ready = (cwd = "/"): DirectoryFollowState => ({ state: "ready", revision: 1, cwd });
const observe = vi.fn<() => Promise<DirectoryFollowState>>();
const prepare = vi.fn<() => Promise<PreparedFileDirectory>>();
const call = vi.fn(async (cap: string, input?: Record<string, unknown>, _options?: { signal?: AbortSignal }) => {
  if (cap === "ssh.fileSessions.directory") return observe();
  if (cap === "ssh.fileSessions.prepareDirectory") return prepare();
  if (cap === "ssh.fileSessions.commitDirectory") return { applied: true };
  if (cap === "ssh.fileSessions.bookmarks.get") return { paths: [] };
  if (cap === "ssh.sftp.list") return { path: input?.path || "/", entries };
  return {};
});
const engine = { call };
vi.mock("@huhu/workbench", () => ({
  useEngine: () => engine,
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
  useCapability: () => ({ data: undefined, isPending: true, refetch: async () => ({}) }),
  useEngineEvents: () => undefined,
  CapabilityError: class CapabilityError extends Error {},
  createRequestId: () => "request",
  host: () => undefined,
}));

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let hidden: boolean;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("huhuHost", { pickOpenPath: async () => null });
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  localStorage.setItem(
    "huhu.ssh.device-preferences.v1",
    JSON.stringify({ followShellDirectory: true, followFileDirectory: true }),
  );
  call.mockClear();
  observe.mockReset().mockResolvedValue(ready());
  prepare.mockReset();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  localStorage.removeItem("huhu.ssh.device-preferences.v1");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((accept) => {
    resolve = accept;
  });
  return { promise, resolve };
}
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const visibility = (value: boolean) =>
  act(async () => {
    hidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  });
const render = (shown: boolean, pane = "files") =>
  act(async () => {
    const files = <FilesPanel session={session} followDirectory previewActive={shown} compact />;
    root.render(
      <CrossfadeSwitch
        mode="instant"
        activeKey={pane}
        panes={[
          { key: "files", node: files },
          { key: "other", node: null },
        ]}
      />,
    );
  });
const rows = (key: string) => call.mock.calls.filter(([cap]) => cap === key);
const clickDocs = () =>
  act(async () => {
    const button = [...container.querySelectorAll<HTMLButtonElement>("[data-testid='files-open']")].find(
      (item) => item.textContent === "docs",
    );
    expect(button).toBeDefined();
    button!.click();
  });

test("retained SSH file panels stop the 500ms follow observer across tab, drawer and document visibility", async () => {
  await render(false);
  await tick(1500);
  expect(observe).not.toHaveBeenCalled();
  await render(true);
  expect(observe).toHaveBeenCalledTimes(1);
  await tick(499);
  expect(observe).toHaveBeenCalledTimes(1);
  await tick(1);
  expect(observe).toHaveBeenCalledTimes(2);
  await render(true, "other");
  await tick(1500);
  expect(observe).toHaveBeenCalledTimes(2);
  await render(true);
  expect(observe).toHaveBeenCalledTimes(3);
  await visibility(true);
  await tick(1500);
  expect(observe).toHaveBeenCalledTimes(3);
  await visibility(false);
  expect(observe).toHaveBeenCalledTimes(4);
  await render(false);
  await tick(1500);
  expect(observe).toHaveBeenCalledTimes(4);
  expect(container.querySelector("[data-testid='files-panel']")).not.toBeNull();
});

test("a late result from before hiding cannot publish a shell path or start a second polling chain", async () => {
  const stale = pending<DirectoryFollowState>();
  observe.mockImplementationOnce(() => stale.promise).mockResolvedValue(ready("/fresh"));
  await render(true);
  const oldSignal = rows("ssh.fileSessions.directory")[0]?.[2]?.signal;
  expect(oldSignal?.aborted).toBe(false);
  await render(false);
  expect(oldSignal?.aborted).toBe(true);
  await render(true);
  expect(rows("ssh.sftp.list").some(([, input]) => input?.path === "/fresh")).toBe(true);
  await act(async () => stale.resolve(ready("/stale")));
  expect(rows("ssh.sftp.list").some(([, input]) => input?.path === "/stale")).toBe(false);
  await tick(500);
  expect(observe).toHaveBeenCalledTimes(3);
});

test("a prepared file-to-shell change cannot regain ownership after a hide and return to the same shell", async () => {
  const first = pending<PreparedFileDirectory>();
  const response = { path: "/docs", entries, skipped: false, follow: "11111111-1111-4111-8111-111111111111" };
  prepare.mockImplementationOnce(() => first.promise).mockResolvedValue({ ...response, path: "/docs/docs" });
  await render(true);
  await clickDocs();
  expect(prepare).toHaveBeenCalledTimes(1);
  await render(false);
  await render(true);
  await act(async () => first.resolve(response));
  expect(rows("ssh.fileSessions.commitDirectory")).toHaveLength(0);
  await clickDocs();
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(rows("ssh.fileSessions.commitDirectory")).toHaveLength(1);
});

test("turning off and back on only the reverse direction retires an earlier prepared change without restarting observation", async () => {
  const gate = pending<PreparedFileDirectory>();
  const response = { path: "/docs", entries, skipped: false, follow: "11111111-1111-4111-8111-111111111111" };
  prepare.mockImplementationOnce(() => gate.promise).mockResolvedValue({ ...response, path: "/docs/docs" });
  await render(true);
  const initialReadCount = observe.mock.calls.length;
  await clickDocs();
  expect(prepare).toHaveBeenCalledTimes(1);
  await act(() => {
    saveDevicePreferences({ followFileDirectory: false });
  });
  await act(() => {
    saveDevicePreferences({ followFileDirectory: true });
  });
  expect(observe).toHaveBeenCalledTimes(initialReadCount);
  await act(async () => gate.resolve(response));
  expect(rows("ssh.fileSessions.commitDirectory")).toHaveLength(0);
  await clickDocs();
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(rows("ssh.fileSessions.commitDirectory")).toHaveLength(1);
});
