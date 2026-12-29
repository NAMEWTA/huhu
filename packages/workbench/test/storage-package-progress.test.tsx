// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { QueryClient } from "@tanstack/react-query";
import { queryKey } from "../src/engine-client/query.js";
import { SettingsSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { EngineClient } from "../src/engine-client/client.js";
import { StoragePage } from "../src/settings/StoragePage.js";
import { SettingsDataContext } from "../src/settings/settings-data.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

let client: EngineClient;
const queries = new QueryClient();
const fixtureData = new Map<string, unknown>([
  ["vault.info", { name: "合成包资料库", counts: { files: 1 }, indexing: false, readOnly: false }],
  ["vault.managedFiles", { files: [], truncated: false }],
  ["vault.pendingOperations", []],
  ["settings.get", { dateTime: { zone: "Asia/Taipei", weekStartsOn: 1 }, storage: { promptBackupBeforeClose: false } }],
]);
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => client,
  useQueryClient: () => queries,
  useCapability: (name: string) => ({ data: fixtureData.get(name), isSuccess: fixtureData.has(name) }),
  useDiscoveredCapabilities: () => ({ data: [{ name: "vault.packageProgress" }] }),
}));

test.each([false, true])("桌面真实存储页导出用同一操作读字节、不伪造总量，取消=%s", async (cancelled) => {
  let operationId: string | undefined;
  let importIntent: string | undefined;
  let reads = 0;
  let exportSignal: AbortSignal | null | undefined;
  let finishExport!: (response: Response) => void;
  const progressIds: string[] = [];
  const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
    if (_url instanceof URL) {
      expect(_url.pathname).toBe("/api/v1/operations");
      if (importIntent) {
        expect(Object.fromEntries(_url.searchParams)).toEqual({
          capability: "vault.importPackage",
          intentKey: importIntent,
        });
        reads++;
        return Response.json({
          ok: true,
          data: {
            capability: "vault.importPackage",
            operationId: "restore",
            state: reads === 1 ? "accepted" : "completed",
            result: {
              ok: true,
              data: { targetDir: reads === 2 ? "/synthetic/other" : "/synthetic/new", files: 3, vaultId: "restored" },
            },
          },
        });
      }
      expect(Object.fromEntries(_url.searchParams)).toEqual({
        capability: "vault.exportPackage",
        intentKey: operationId,
      });
      return Response.json({
        ok: true,
        data: {
          capability: "vault.exportPackage",
          operationId: "published",
          state: "completed",
          result: {
            ok: true,
            data: {
              path: "/synthetic/fixture.zip",
              size: 123,
              sha256: "a".repeat(64),
              files: 1,
              vaultId: client.vaultId,
            },
          },
        },
      });
    }
    const body = JSON.parse(String(opts?.body));
    if (body.capability === "vault.importPackage") {
      importIntent = body.intentKey;
      throw new TypeError("lost response");
    }
    if (body.capability === "vault.exportPackage") {
      operationId = body.idempotencyKey;
      expect(body.input).toMatchObject({ dest: "/synthetic/fixture.zip", purpose: "backup", includeAttachments: true });
      exportSignal = opts?.signal;
      return new Promise<Response>((resolve, reject) => {
        finishExport = resolve;
        exportSignal?.addEventListener("abort", () => reject(exportSignal?.reason), { once: true });
      });
    }
    if (body.capability === "vault.packageProgress") {
      progressIds.push(body.input.operationId);
      return Response.json({
        ok: true,
        data: {
          operationId,
          kind: "export",
          sequence: 1,
          progress: { phase: "compress", processedBytes: 52, totalBytes: null },
        },
      });
    }
    throw Error("Unexpected synthetic capability");
  });
  client = new EngineClient(
    { baseUrl: "http://localhost", vaultId: "storage-progress-fixture", host: { kind: "desktop", token: "fixture" } },
    request,
  );
  const pickSavePath = vi.fn(async () => "/synthetic/fixture.zip");
  vi.stubGlobal("huhuHost", { pickSavePath });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 800, 600));
  vi.useFakeTimers();
  const originalInfo = fixtureData.get("vault.info") as { readOnly: boolean };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const button = (label: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((item) => item.textContent?.trim() === label)!;
  try {
    // This package-only fixture mounts the same explicit settings context as
    // SettingsModule. No prompt/settings write is part of either original case.
    const unexpectedSettingsWrite = async () => {
      throw new Error("package fixture must not submit settings");
    };
    const render = async (readOnly: boolean) => {
      fixtureData.set("vault.info", { ...originalInfo, readOnly });
      queries.setQueryData(queryKey(client.vaultId, "vault.info", {}), { ...originalInfo, readOnly });
      await act(async () =>
        root.render(
          <SettingsDataContext.Provider
            value={{
              s: SettingsSchema.parse({}),
              update: unexpectedSettingsWrite,
              updateAppearance: unexpectedSettingsWrite,
              previewAppearance: () => undefined,
              cancelAppearancePreview: () => undefined,
              densitySave: null,
            }}
          >
            <StoragePage />
          </SettingsDataContext.Provider>,
        ),
      );
    };
    await render(false);
    await act(async () => button("导出与迁移").click());
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(request).not.toHaveBeenCalled();
    expect(host.textContent).toContain("本机备份会带走模块凭据");
    expect(host.textContent).not.toContain("包内没有 SSH 解锁密钥");
    const exportButton = host.querySelector<HTMLButtonElement>("[data-testid=storage-export]")!;
    await act(async () => exportButton.click());
    expect(pickSavePath).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(button("对外分享").disabled).toBe(true);
    expect(JSON.parse(String(request.mock.calls[0]![1]?.body)).intentKey).toBe(operationId);
    expect(operationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(host.querySelector("[data-testid=package-progress-waiting]")).not.toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(progressIds).toEqual([operationId]);
    expect(host.querySelector("[data-testid=package-byte-progress]")?.textContent).toContain("52 B");
    expect(host.querySelector("[data-testid=package-byte-progress]")?.textContent).toContain("总量未知");
    expect(host.querySelector("[data-testid=package-dot-progress]")).toBeNull();
    expect(host.querySelector("[data-testid=storage-export-result]")).toBeNull();
    if (cancelled) {
      await act(async () => button("取消等待导出").click());
      expect(exportSignal?.aborted).toBe(true);
      expect(host.querySelector("[data-testid=storage-export-msg]")?.textContent).toContain("请求已取消");
      expect(host.querySelector("[data-testid=storage-export-result]")).toBeNull();
    } else {
      await act(async () =>
        finishExport(
          Response.json({
            ok: true,
            data: {
              path: "/synthetic/fixture.zip",
              size: 123,
              sha256: "a".repeat(64),
              files: 1,
              vaultId: client.vaultId,
            },
          }),
        ),
      );
      expect(host.querySelector("[data-testid=storage-export-result]")?.textContent).toContain(
        "/synthetic/fixture.zip",
      );
    }
    expect(host.querySelector("[data-testid=package-byte-progress]")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(request).toHaveBeenCalledTimes(2);
    expect(progressIds).toEqual([operationId]);
    if (cancelled) {
      expect(button("对外分享").disabled).toBe(true);
      await render(true);
      expect(button("核对原导出").disabled).toBe(false);
      await act(async () => button("核对原导出").click());
      await render(false);
      expect(request).toHaveBeenCalledTimes(3);
      expect(pickSavePath).toHaveBeenCalledTimes(1);
      expect(host.querySelector("[data-testid=storage-export-result]")?.textContent).toContain(
        "/synthetic/fixture.zip",
      );
    }
    expect(button("对外分享").disabled).toBe(false);
    await act(async () => button("对外分享").click());
    expect(host.textContent).not.toContain("本机备份会带走模块凭据");
    expect(host.textContent).toContain("SSH 主机配置和加密的凭据");
    expect(host.textContent).toContain("包内没有 SSH 解锁密钥");
    expect(host.textContent).toContain("持有原加密口令的人仍可解锁");
    await act(async () => button("本机备份").click());
    expect(host.textContent).toContain("本机备份会带走模块凭据");
    expect(host.textContent).not.toContain("包内没有 SSH 解锁密钥");
    await act(async () => button("对外分享").click());
    expect(host.querySelector("[data-testid=storage-export-result]")).toBeNull();
    expect(host.textContent).not.toContain("/synthetic/fixture.zip");
    if (!cancelled) {
      const input = async (id: string, value: string) =>
        act(async () => {
          const node = host.querySelector<HTMLInputElement>(`[data-testid=${id}]`)!;
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value);
          node.dispatchEvent(new Event("input", { bubbles: true }));
        });
      await input("storage-import-zip", "/synthetic/fixture.zip");
      await input("storage-import-target", "/synthetic/new");
      const submit = () => host.querySelector<HTMLButtonElement>("[data-testid=storage-import]")!;
      expect(submit().disabled).toBe(false);
      await render(true);
      expect(submit().disabled).toBe(true);
      await act(async () => submit().click());
      await render(false);
      expect(submit().disabled).toBe(false);
      expect(importIntent).toBeUndefined();
      expect(request).toHaveBeenCalledTimes(2);
      await act(async () => submit().click());
      expect(importIntent).toBeTruthy();
      await render(true);
      expect(button("核对原导入").disabled).toBe(false);
      for (let i = 0; i < 3; i++) {
        expect(host.querySelector("[data-testid=storage-import-result]")).toBeNull();
        await act(async () => button("核对原导入").click());
      }
      expect(host.querySelector("[data-testid=storage-import-result]")?.textContent).toContain("/synthetic/new");
      expect(request).toHaveBeenCalledTimes(6);
      await render(false);
      await input("storage-import-target", "/synthetic/next");
      expect(host.querySelector("[data-testid=storage-import-result]")).toBeNull();
    }
  } finally {
    queries.clear();
    fixtureData.set("vault.info", originalInfo);
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
