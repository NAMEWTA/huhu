// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { SettingsSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { EngineClient } from "../src/engine-client/client.js";
import { StoragePage } from "../src/settings/StoragePage.js";
import { SettingsDataContext } from "../src/settings/settings-data.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

let client: EngineClient;
const fixtureData = new Map<string, unknown>([
  ["vault.info", { name: "合成包资料库", counts: { files: 1 }, indexing: false, readOnly: false }],
  ["vault.managedFiles", { files: [], truncated: false }],
  ["vault.pendingOperations", []],
  ["settings.get", { dateTime: { zone: "Asia/Taipei", weekStartsOn: 1 }, storage: { promptBackupBeforeClose: false } }],
]);
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => client,
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
  useCapability: (name: string) => ({ data: fixtureData.get(name), isSuccess: fixtureData.has(name) }),
  useDiscoveredCapabilities: () => ({ data: [{ name: "vault.packageProgress" }] }),
}));

test.each([false, true])("桌面真实存储页导出用同一操作读字节、不伪造总量，取消=%s", async (cancelled) => {
  let operationId: string | undefined;
  let exportSignal: AbortSignal | null | undefined;
  let finishExport!: (response: Response) => void;
  const progressIds: string[] = [];
  const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
    const body = JSON.parse(String(opts?.body));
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
    await act(async () => button("导出与迁移").click());
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(request).not.toHaveBeenCalled();
    const exportButton = host.querySelector<HTMLButtonElement>("[data-testid=storage-export]")!;
    await act(async () => exportButton.click());
    expect(pickSavePath).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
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
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
