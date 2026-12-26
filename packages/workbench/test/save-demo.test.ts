import { expect, test, vi } from "vitest";
import type { EngineClient } from "../src/engine-client/client.js";
import type { VaultHostApi } from "../src/settings/host.js";
import type { ExitApproval } from "../src/state/exit-participants.js";
import { saveDemoAs } from "../src/shell/save-demo.js";

function fixture() {
  const current = vi.fn(() => true);
  const reserveDemo = vi.fn(async () => "private/copy.zip");
  const finishDemo = vi.fn(async () => ({ ok: true }));
  const call = vi.fn().mockResolvedValueOnce({ vaultId: "example-one" });
  const readOperation = vi.fn();
  const engine = {
    call,
    readOperation,
    endpoint: { host: { kind: "desktop" }, vaultId: "example-one" },
  } as unknown as EngineClient;
  const save = () =>
    saveDemoAs(
      engine,
      { reserveDemo, finishDemo } as unknown as VaultHostApi,
      { current } as ExitApproval,
      "demo",
      "new-vault",
    );
  return { current, call, readOperation, reserveDemo, finishDemo, save };
}

test("A17 另存复用带附件的完整备份，回执未知时只读原意图并核实身份", async () => {
  const { call, readOperation, finishDemo, save } = fixture();
  call.mockRejectedValueOnce(new TypeError("lost reply"));
  readOperation.mockResolvedValue({
    state: "completed",
    capability: "vault.importPackage",
    result: { ok: true, data: { vaultId: "new-id" } },
  });
  expect(await save()).toEqual({ ok: true });
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[0]?.slice(0, 2)).toEqual([
    "vault.exportPackage",
    { dest: "private/copy.zip", includeAttachments: true, purpose: "backup" },
  ]);
  expect(call.mock.calls[1]?.slice(0, 2)).toEqual([
    "vault.importPackage",
    { zipPath: "private/copy.zip", targetDir: "new-vault" },
  ]);
  expect(readOperation).toHaveBeenCalledWith({
    capability: "vault.importPackage",
    intentKey: call.mock.calls[1]![2].intentKey,
  });
  expect(finishDemo).toHaveBeenCalledExactlyOnceWith("private/copy.zip", "new-id");
});

test("A17 失去离场许可时不创建新库，核对失败或返回同一身份时保留原示例", async () => {
  const stale = fixture();
  stale.current.mockReturnValueOnce(true).mockReturnValue(false);
  await expect(stale.save()).rejects.toThrow(/编辑状态/);
  expect(stale.call).toHaveBeenCalledTimes(1);
  expect(stale.finishDemo).toHaveBeenCalledExactlyOnceWith("private/copy.zip");
  const unknown = fixture();
  unknown.call.mockRejectedValueOnce(new TypeError("interrupted"));
  unknown.readOperation.mockRejectedValueOnce(new Error("not available"));
  await expect(unknown.save()).rejects.toThrow(/未确认/);
  expect(unknown.call).toHaveBeenCalledTimes(2);
  expect(unknown.finishDemo).not.toHaveBeenCalled();
  const same = fixture();
  same.call.mockResolvedValueOnce({ vaultId: "example-one" });
  await expect(same.save()).rejects.toThrow(/身份/);
  expect(same.finishDemo).toHaveBeenCalledExactlyOnceWith("private/copy.zip");
});

test("A17 回复迟到，重新核对仍用原意图，绝不再次发送导入或导出", async () => {
  const { save, call, readOperation, finishDemo, reserveDemo } = fixture();
  call.mockRejectedValueOnce(new TypeError("interrupted"));
  readOperation
    .mockResolvedValueOnce({ capability: "vault.importPackage", state: "accepted" })
    .mockResolvedValueOnce({
      capability: "vault.importPackage",
      state: "completed",
      result: { ok: true, data: { vaultId: "new-id" } },
    });
  await expect(save()).rejects.toThrow(/未确认/);
  expect(finishDemo).not.toHaveBeenCalled();
  expect(await save()).toEqual({ ok: true });
  expect(reserveDemo).toHaveBeenCalledTimes(1);
  expect(call).toHaveBeenCalledTimes(2);
  expect(readOperation.mock.calls[0]).toEqual(readOperation.mock.calls[1]);
  expect(finishDemo).toHaveBeenCalledExactlyOnceWith("private/copy.zip", "new-id");
});
