import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { expect, test } from "vitest";
import { durableWait } from "./fixtures/durable-wait.js";

async function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-b11-create-note-"));
  const folder = "项目/深层";
  mkdirSync(path.join(root, folder), { recursive: true });
  writeFileSync(path.join(root, folder, "原笔记.md"), "原有普通内容");
  let engine: RunningEngine | undefined;
  const launch = async (readOnly = false) => {
    await engine?.shutdown();
    engine = undefined;
    engine = await boot({ vaultPath: root, create: !readOnly, readOnly });
  };
  const call = async (capability: string, input: unknown) =>
    engine!.dispatcher.call(
      "desktop",
      { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
      undefined,
      "desktop",
    );
  const close = async () => {
    try {
      await engine?.shutdown();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  return { root, folder, launch, call, close };
}

test(
  "B11 真实缺失且普通父目录可写：明确确认才新建、取消零写、同一目标不重复创建",
  { timeout: durableWait(5_000) },
  async () => {
    const f = await fixture();
    const target = f.folder + "/新建 纪要.md";
    const local = path.join(f.root, target);
    const invoke = (input: unknown) => f.call("notes.referenceCreate", input);
    try {
      await f.launch();
      const prepare = await invoke({ action: "prepare", path: target });
      expect(prepare).toMatchObject({
        ok: true,
        data: { state: "ready", path: target, confirmation: expect.any(String) },
      });
      if (!prepare.ok) throw new Error("prepare failed");
      const token = (prepare.data as { confirmation: string }).confirmation;
      expect(existsSync(local)).toBe(false);
      expect(await invoke({ action: "cancel", path: target, confirmation: token })).toMatchObject({
        ok: true,
        data: { state: "cancelled" },
      });
      expect(existsSync(local)).toBe(false);
      const second = await invoke({ action: "prepare", path: target });
      expect(second).toMatchObject({
        ok: true,
        data: { state: "ready", path: target, confirmation: expect.any(String) },
      });
      if (!second.ok) throw new Error("second prepare failed");
      const confirmation = (second.data as { confirmation: string }).confirmation;
      expect(confirmation).not.toBe(token);
      const created = await invoke({ action: "create", path: target, confirmation });
      expect(created).toMatchObject({ ok: true, data: { state: "created", path: target } });
      const bytes = readFileSync(local, "utf8");
      expect(bytes).toContain("新建 纪要");
      expect(await f.call("notes.read", { path: target })).toMatchObject({
        ok: true,
        data: { path: target, text: bytes },
      });
      expect(await invoke({ action: "prepare", path: target })).toMatchObject({
        ok: true,
        data: { state: "unavailable" },
      });
      expect(await invoke({ action: "create", path: target, confirmation })).toMatchObject({
        ok: true,
        data: { state: "unavailable" },
      });
      expect(readdirSync(path.join(f.root, f.folder)).sort()).toEqual(["原笔记.md", "新建 纪要.md"].sort());
      expect(readFileSync(path.join(f.root, f.folder, "原笔记.md"), "utf8")).toBe("原有普通内容");
    } finally {
      await f.close();
    }
  },
);

test(
  "B11 普通现有目标、不存在父目录、MDX和只读均不能确认新建，原内容保持",
  { timeout: durableWait(5_000) },
  async () => {
    const f = await fixture();
    const target = f.folder + "/未来.mdx";
    const missing = "尚未建立文件夹/未来.md";
    const invoke = (input: unknown) => f.call("notes.referenceCreate", input);
    try {
      await f.launch();
      // A normal external editor creates a file; confirmation must use the
      // physical parent, not assume a lagging projected page list is exhaustive.
      const existing = f.folder + "/外部新文.md";
      writeFileSync(path.join(f.root, existing), "原地外部创建");
      expect(await invoke({ action: "prepare", path: existing })).toMatchObject({
        ok: true,
        data: { state: "unavailable" },
      });
      expect(await invoke({ action: "prepare", path: missing })).toMatchObject({
        ok: true,
        data: { state: "unavailable" },
      });
      expect(await invoke({ action: "prepare", path: target })).toMatchObject({
        ok: true,
        data: { state: "unavailable" },
      });
      expect(existsSync(path.join(f.root, "尚未建立文件夹"))).toBe(false);
      expect(existsSync(path.join(f.root, f.folder, "未来.md"))).toBe(false);
      await f.launch(true);
      const readOnly = f.folder + "/只读新建.md";
      const result = await invoke({ action: "prepare", path: readOnly });
      expect(result.ok && (result.data as { state: string }).state === "ready").toBe(false);
      expect(existsSync(path.join(f.root, readOnly))).toBe(false);
      expect(readFileSync(path.join(f.root, existing), "utf8")).toBe("原地外部创建");
    } finally {
      await f.close();
    }
  },
);
