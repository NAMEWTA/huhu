import { mkdtempSync, readFileSync, rmSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, expect } from "vitest";
import { GatewayAudit, NotificationStore } from "../src/index.js";

test.each(["audit", "notifications"])("%s 超额后追加，重开不会延后压缩或破坏末尾窗口", (kind) => {
  const root = mkdtempSync(path.join(tmpdir(), "log-"));
  const file = path.join(root, "state.ndjson");
  const max = kind === "audit" ? 500 : 1000;
  const count = () => readFileSync(file, "utf8").trim().split("\n").length;
  const values = () =>
    kind === "audit"
      ? new GatewayAudit(file).list().map((r) => r.ms)
      : new NotificationStore(file)
          .list()
          .reverse()
          .map((r) => Number(r.title));
  const writer = () => {
    const a = new GatewayAudit(kind === "audit" ? file : undefined);
    const n = new NotificationStore(file);
    return (i: number) =>
      kind === "audit"
        ? a.add({ at: "", entry: "cli", capability: "test", code: "OK", ms: i })
        : n.create({ title: String(i), module: "test" }, "id" + (i % (max + 1)));
  };
  try {
    const add = writer();
    for (let i = 0; i < max + 20; i++) add(i);
    expect(count()).toBe(max + 20);
    expect(values()).toEqual(Array.from({ length: max }, (_, i) => i + 20));
    appendFileSync(file, '{"partial":');
    const reopened = writer();
    for (let i = max + 20; i < max + max / 4 + 5; i++) reopened(i);
    expect(count()).toBeLessThan(max + 10);
    expect(values()).toEqual(Array.from({ length: max }, (_, i) => i + max / 4 + 5));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
