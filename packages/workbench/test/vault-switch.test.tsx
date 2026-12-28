// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MotionProvider } from "@huhu/ui";
import { VaultPage } from "../src/settings/VaultPage.js";
import { VaultSwitchContext } from "../src/shell/vault-switch-context.js";
import { VaultMenu } from "../src/shell/VaultMenu.js";
import { VaultSwitchDialog } from "../src/shell/VaultSwitchDialog.js";
import type { VaultHostState } from "../src/settings/host.js";
import {
  checkExitParticipants,
  localExitRequest,
  registerExitParticipant,
  type ExitApproval,
  type ExitRequest,
} from "../src/state/exit-participants.js";
import {
  bindVaultExitScope,
  collectDirtyDocs,
  registerDirtyDoc,
  registerFlusher,
  runFlushers,
} from "../src/state/flushers.js";

const fixture = vi.hoisted(() => ({ backup: false, call: vi.fn(), open: vi.fn(), close: vi.fn(), state: vi.fn() }));
vi.mock("../src/engine-client/react.js", () => ({
  useOptionalEngine: () => ({ call: fixture.call }),
  useEngine: () => ({ call: fixture.call }),
  useQueryClient: () => ({}),
  useCapability(name: string) {
    if (name === "vault.info") return { data: { id: "here", name: "当前资料库", counts: {}, readOnly: false } };
    if (name === "vault.location") return { data: { root: "/current-vault", description: "" } };
    if (name === "home.summary") return { data: { tasksOpen: 0 } };
    return {
      data: name === "settings.get" ? { storage: { promptBackupBeforeClose: fixture.backup } } : [],
      error: null,
    };
  },
}));

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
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
  fixture.close.mockReset().mockResolvedValue(undefined);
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

const mount = async (onVaultChange: (vault: VaultHostState) => void, target = destination) => {
  let approval: ExitApproval | null = null;
  expect(
    await checkExitParticipants(localExitRequest("vault"), (accepted) => {
      approval = accepted;
    }),
  ).toBe(true);
  return act(async () =>
    root.render(
      <MotionProvider preference="reduced">
        <VaultSwitchDialog
          open
          approval={approval}
          target={target}
          onClose={() => undefined}
          onVaultChange={onVaultChange}
        />
      </MotionProvider>,
    ),
  );
};
const button = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;

test("资料库设置只请求返回启动页，不能将点击事件作为目标资料库", async () => {
  const request = vi.fn();
  await act(() => root.render(<VaultPage />));
  expect(button("svault-switch")).toBeNull();
  await act(() =>
    root.render(
      <VaultSwitchContext.Provider value={request}>
        <VaultPage />
      </VaultSwitchContext.Provider>,
    ),
  );
  await act(() => button("svault-switch").click());
  expect(request.mock.calls.map((args) => args.length)).toEqual([0]);
});

test("资料库菜单按组保留最近项和路径，选择只在浮层退出后结算一次", async () => {
  const current = { path: "/current-vault", name: "当前资料库" };
  fixture.state.mockResolvedValue({ ...nextVault, path: current.path, recent: [current, destination] });
  const onSwitch = vi.fn();
  await act(() => root.render(<VaultMenu vaultName={current.name} onSwitch={onSwitch} />));
  const trigger = button("vault-name");
  await act(async () =>
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })),
  );
  const menu = document.querySelector('[data-testid="vault-menu"]')!;
  const group = menu.querySelector('[role="group"]')!;
  expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("最近打开的资料库");
  const [selected, next] = [...group.querySelectorAll<HTMLButtonElement>('[data-testid="vault-recent-item"]')];
  expect(selected?.disabled).toBe(true);
  expect(next?.getAttribute("title")).toBe(destination.path);
  expect(document.getElementById(next!.getAttribute("aria-describedby")!)?.textContent).toBe(destination.path);

  let finish!: () => void;
  const exit = new Promise<void>((resolve) => (finish = resolve));
  const layer = menu.closest(".hu-anchored-popover")!;
  Object.defineProperty(layer, "getAnimations", { value: () => [{ finished: exit }] });
  await act(() => {
    next!.click();
    next!.click();
    menu.querySelector<HTMLButtonElement>('[data-testid="vault-close"]')!.click();
  });
  expect(onSwitch).not.toHaveBeenCalled();
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await act(() => finish());
  expect(onSwitch).toHaveBeenCalledExactlyOnceWith(destination);
  expect(document.activeElement).toBe(trigger);
});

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
  const unregister = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
    label: "第一份文档",
    isDirty: () => true,
    drain: async () => undefined,
    keepDraft,
    save,
  });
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

test("真实资料库切换在备份确认等待期间原离场许可失效时不调用宿主", async () => {
  fixture.backup = true;
  const opened = vi.fn();
  let revision = 1;
  const prepare = vi.fn((request: ExitRequest) => {
    const approved = revision;
    request.requireCurrent?.(() => revision === approved);
    return true;
  });
  const unregister = registerExitParticipant(prepare);
  try {
    await mount(opened);
    const input = host.querySelector<HTMLInputElement>('[data-testid="svault-backup-path"]')!;
    await act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "/backup.zip");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => button("svault-backup-export").click());
    await act(() => host.querySelector<HTMLInputElement>('[data-testid="svault-backup-confirm"]')!.click());
    revision++;
    await act(async () => button("svault-switch-confirm").click());
    expect(fixture.open).not.toHaveBeenCalled();
    expect(fixture.close).not.toHaveBeenCalled();
    expect(opened).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("离场许可已失效");
  } finally {
    unregister();
  }
});

test("实际文档保存等待中原离场许可改变，结算返回后不允许切换宿主", async () => {
  let revision = 1;
  let dirty = true;
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const save = vi.fn(async () => {
    await hold;
    dirty = false;
    return true;
  });
  const removeDoc = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
    label: "正在保存的文档",
    isDirty: () => dirty,
    drain: async () => undefined,
    keepDraft: async () => undefined,
    save,
  });
  const prepare = vi.fn((request: ExitRequest) => {
    const approved = revision;
    request.requireCurrent?.(() => revision === approved);
    return true;
  });
  const unregister = registerExitParticipant(prepare);
  try {
    const opened = vi.fn();
    await mount(opened);
    await act(() => button("svault-switch-save").click());
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    revision++;
    await act(() => release());
    await vi.waitFor(() => expect(host.textContent).toContain("离场许可已失效"));
    expect(fixture.open).not.toHaveBeenCalled();
    expect(fixture.close).not.toHaveBeenCalled();
    expect(opened).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledOnce();
    expect(dirty).toBe(false);
  } finally {
    release();
    unregister();
    removeDoc();
  }
});

test("保留 A 草稿切到 B 后，B 的返回请求不会排空 A 的断开会话", async () => {
  const leaveA = bindVaultExitScope("desktop:A");
  const keepDraft = vi.fn(async () => undefined);
  const drain = vi.fn(async () => undefined);
  const flush = vi.fn(async () => "draft" as const);
  const unregister = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
    label: "A 的草稿",
    isDirty: () => true,
    drain,
    keepDraft,
    save: async () => false,
  });
  const unregisterFlush = registerFlusher(flush);
  try {
    const switched = vi.fn();
    await mount(switched);
    await act(async () => button("svault-switch-draft").click());
    expect(keepDraft).toHaveBeenCalledTimes(1);
    expect(switched).toHaveBeenCalledTimes(1);
    await act(() => root.unmount());
    root = createRoot(host);
    fixture.open.mockClear();
    drain.mockReset().mockRejectedValue(new Error("A 的连接已关闭"));
    leaveA();

    const leaveB = bindVaultExitScope("desktop:B");
    try {
      const returned = vi.fn();
      const original = { path: "/original-vault", name: "最初的资料库" };
      const originalVault = { ...nextVault, path: original.path };
      fixture.state.mockResolvedValue(originalVault);
      await mount(returned, original);
      expect(host.querySelector("dialog")).toBeNull();
      expect(fixture.open).toHaveBeenCalledExactlyOnceWith(original.path);
      expect(returned).toHaveBeenCalledExactlyOnceWith(originalVault);
      expect(drain).not.toHaveBeenCalled();
      expect(await runFlushers()).toEqual({ files: 0, drafts: 0 });
      expect(flush).not.toHaveBeenCalled();
    } finally {
      leaveB();
    }
    const rejoinA = bindVaultExitScope("desktop:A");
    try {
      expect(await runFlushers()).toEqual({ files: 0, drafts: 1 });
    } finally {
      rejoinA();
    }
  } finally {
    unregister();
    unregisterFlush();
    leaveA();
  }
});

test("旧资料库在途的检查结束时，不会读取下一库的脏稿", async () => {
  const leaveA = bindVaultExitScope("desktop:A");
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const unregisterA = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
    label: "A 的草稿",
    drain: () => hold,
    isDirty: () => true,
    keepDraft: async () => undefined,
    save: async () => false,
  });
  const stale = collectDirtyDocs();
  const assertion = expect(stale).rejects.toHaveProperty("name", "AbortError");
  const leaveB = bindVaultExitScope("desktop:B");
  const unregisterB = registerDirtyDoc({
    revision: () => 1,
    saveRevision: async () => false,
    label: "B 的草稿",
    drain: async () => undefined,
    isDirty: () => true,
    keepDraft: async () => undefined,
    save: async () => false,
  });
  try {
    release();
    await assertion;
    expect((await collectDirtyDocs()).map(({ label }) => label)).toEqual(["B 的草稿"]);
  } finally {
    unregisterA();
    unregisterB();
    leaveB();
    leaveA();
  }
});
