// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "@huhu/ui";
import { VaultSwitchDialog } from "../src/shell/VaultSwitchDialog.js";
import type { VaultHostState } from "../src/settings/host.js";
import { registerDirtyDoc } from "../src/state/flushers.js";

const fixture = vi.hoisted(() => ({ backup: false, call: vi.fn(), open: vi.fn(), close: vi.fn(), state: vi.fn() }));
vi.mock("../src/engine-client/react.js", () => ({
  useOptionalEngine: () => ({ call: fixture.call }),
  useEngine: () => ({ call: fixture.call }),
  useCapability: (name: string) => ({ data: name === "settings.get" ? { storage: { promptBackupBeforeClose: fixture.backup } } : [], error: null }),
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(host: Element): { render(node: ReactNode): void; unmount(): void };
};

const destination = { path: "/new-vault", name: "新资料库" };
const nextVault = { path: destination.path, readOnly: false, recent: [] };
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("huhuHost", { vault: { open: fixture.open, close: fixture.close, state: fixture.state } });
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  fixture.backup = false;
  fixture.open.mockReset().mockResolvedValue({ ok: true });
  fixture.state.mockReset().mockResolvedValue(nextVault);
  fixture.call.mockReset().mockResolvedValue({ path: "/backup.zip", sha256: "abc" });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = (onVaultChange: (vault: VaultHostState) => void) =>
  act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <VaultSwitchDialog open target={destination} onClose={() => undefined} onVaultChange={onVaultChange} />
      </MotionProvider>,
    ),
  );
const button = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;

test("干净资料库在备份策略就绪后直接切换，无需挂载确认框", async () => {
  const opened = vi.fn();
  await mount(opened);
  expect(host.querySelector("dialog")).toBeNull();
  expect(fixture.open).toHaveBeenCalledExactlyOnceWith(destination.path);
  expect(opened).toHaveBeenCalledExactlyOnceWith(nextVault);
});

test("有未保存内容时先等选择，保留草稿再切换", async () => {
  const keepDraft = vi.fn(async () => undefined);
  const save = vi.fn(async () => true);
  const unregister = registerDirtyDoc({ label: "第一份文档", isDirty: () => true, drain: async () => undefined, keepDraft, save });
  try {
    const opened = vi.fn();
    await mount(opened);
    expect(host.querySelector('[data-testid="svault-dirty-list"]')?.textContent).toBe("第一份文档");
    expect(fixture.open).not.toHaveBeenCalled();
    await act(async () => button("svault-switch-draft").click());
    expect(keepDraft).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(opened).toHaveBeenCalledExactlyOnceWith(nextVault);
  } finally {
    unregister();
  }
});

test("开启备份要求时把干净切换留在确认框，导出且确认后才放行", async () => {
  fixture.backup = true;
  const opened = vi.fn();
  await mount(opened);
  expect(fixture.open).not.toHaveBeenCalled();
  expect(button("svault-switch-confirm").disabled).toBe(true);
  const input = host.querySelector<HTMLInputElement>('[data-testid="svault-backup-path"]')!;
  await act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "/backup.zip");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("svault-backup-export").click());
  expect(button("svault-switch-confirm").disabled).toBe(true);
  await act(() => host.querySelector<HTMLInputElement>('[data-testid="svault-backup-confirm"]')!.click());
  await act(async () => button("svault-switch-confirm").click());
  expect(opened).toHaveBeenCalledExactlyOnceWith(nextVault);
});
