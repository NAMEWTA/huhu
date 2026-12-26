import { expect, test } from "vitest";
import { bindOpenRequestSource, discardPendingOpenRequests } from "../src/state/open-request.js";
import { createPackageTransferEntry, takePackageTransferEntry } from "../src/settings/transfer-navigation.js";

test("数据包跳转只在守卫放行后消费一次，切库、重连和源权限变化使旧请求失效", () => {
  const owner = { vaultId: "first", connectionGeneration: 1 };
  const release = bindOpenRequestSource(owner, (id) => id === "versioning");
  try {
    const blocked = createPackageTransferEntry(owner, () => false);
    expect(blocked.isCurrent()).toBe(false);
    expect(takePackageTransferEntry(owner)).toBe(false);
    const allowed = createPackageTransferEntry(owner, () => true);
    expect(allowed.isCurrent()).toBe(true);
    expect(takePackageTransferEntry(owner)).toBe(false);
    allowed.beforeEnter();
    expect(takePackageTransferEntry({ ...owner })).toBe(false);
    expect(takePackageTransferEntry(owner)).toBe(true);
    expect(takePackageTransferEntry(owner)).toBe(false);
    createPackageTransferEntry(owner, () => true).beforeEnter();
    owner.connectionGeneration++;
    expect(takePackageTransferEntry(owner)).toBe(false);
    createPackageTransferEntry(owner, () => true).beforeEnter();
    owner.vaultId = "next";
    expect(takePackageTransferEntry(owner)).toBe(false);
    createPackageTransferEntry(owner, () => true).beforeEnter();
    discardPendingOpenRequests(owner, "versioning");
    expect(takePackageTransferEntry(owner)).toBe(false);
  } finally {
    release();
  }
});
