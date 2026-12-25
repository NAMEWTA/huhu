// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import {
  PackageTransferProgress,
  usePackageTransferProgress,
  type PackageTransferOperation,
} from "../src/settings/PackageTransferProgress.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const firstId = "11111111-1111-4111-8111-111111111111";
const secondId = "22222222-2222-4222-8222-222222222222";

test("包真实进度空闲零读取，迟到、取消、换操作及换Engine均不能冒领进度", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  let resolveFirst!: (value: unknown) => void;
  const delayed = new Promise<unknown>((resolve) => {
    resolveFirst = resolve;
  });
  const call = vi.fn().mockReturnValueOnce(delayed);
  const nextCall = vi.fn().mockResolvedValueOnce({
    operationId: secondId,
    kind: "import",
    sequence: 1,
    progress: { phase: "unpack", processedBytes: 3, totalBytes: 12 },
  });
  const engine = { call } as unknown as PackageTransferOperation["engine"],
    next = { call: nextCall } as unknown as PackageTransferOperation["engine"];
  function View({
    client,
    operation,
  }: {
    client: PackageTransferOperation["engine"];
    operation?: PackageTransferOperation;
  }) {
    const value = usePackageTransferProgress(client, true, operation);
    return operation ? <PackageTransferProgress value={value} kind={operation.kind} /> : null;
  }
  const a = new AbortController(),
    b = new AbortController();
  const first = { engine, operationId: firstId, kind: "export" as const, signal: a.signal };
  const second = { engine: next, operationId: secondId, kind: "import" as const, signal: b.signal };
  try {
    act(() => root.render(<View client={engine} />));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(call).not.toHaveBeenCalled();
    act(() => root.render(<View client={engine} operation={first} />));
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(call).toHaveBeenCalledWith(
      "vault.packageProgress",
      { operationId: firstId },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    act(() => root.render(<View client={next} operation={second} />));
    await act(async () =>
      resolveFirst({
        operationId: firstId,
        kind: "export",
        sequence: 100,
        progress: { phase: "compress", processedBytes: 999, totalBytes: null },
      }),
    );
    expect(host.textContent).not.toContain("999");
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(nextCall).toHaveBeenCalledWith(
      "vault.packageProgress",
      { operationId: secondId },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const known = host.querySelector('[data-testid="package-dot-progress"]');
    expect(known?.getAttribute("aria-valuemax")).toBe("12");
    expect(known?.getAttribute("aria-valuenow")).toBe("3");
    expect(known?.querySelectorAll("[data-filled]")).toHaveLength(3);
    act(() => b.abort());
    expect(host.querySelector('[data-testid="package-dot-progress"]')).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(nextCall).toHaveBeenCalledTimes(1);
    act(() => root.render(<View client={next} />));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(nextCall).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

test("只有已知真实字节分母显示点阵，未知压缩量及发表核对状态不伪造完成百分比", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    act(() =>
      root.render(
        <PackageTransferProgress
          kind="export"
          value={{
            operationId: firstId,
            kind: "export",
            sequence: 1,
            progress: { phase: "compress", processedBytes: 1024, totalBytes: null },
          }}
        />,
      ),
    );
    expect(host.textContent).toContain("总量未知");
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    act(() =>
      root.render(
        <PackageTransferProgress
          kind="import"
          value={{
            operationId: secondId,
            kind: "import",
            sequence: 1,
            progress: { phase: "unpack", processedBytes: 0, totalBytes: 0 },
          }}
        />,
      ),
    );
    expect(host.textContent).toContain("0 B / 0 B");
    expect(host.textContent).not.toContain("总量未知");
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    act(() =>
      root.render(
        <PackageTransferProgress
          kind="import"
          value={{ operationId: secondId, kind: "import", sequence: 2, progress: { phase: "finalize" } }}
        />,
      ),
    );
    expect(host.textContent).toContain("尚未确认恢复结果");
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
