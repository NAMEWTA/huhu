import { mkdtempDisposableSync, writeFileSync, utimesSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultFiles } from "@huhu/vault";
import { toJsonSchema } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { describeSchema, PluginPreferences, readSettingsFile } from "../src/index.js";
import { WebListener } from "../src/server/web-listener.js";

test("展示 schema 分开缓存输入与输出，返回值不会污染下次目录", () => {
  const schema = z.object({ title: z.string().default("untitled") });
  for (const io of ["input", "output"] as const) {
    const first = describeSchema(schema, io) as { properties: { title: unknown } };
    first.properties.title = "polluted";
    expect(describeSchema(schema, io)).toStrictEqual(toJsonSchema(schema, io));
  }
});

test("插件列表批内读取一次，写入和外部同长度、同 mtime 替换后重新读取", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-preferences-view-"));
  const files = new VaultFiles(dir.path);
  const preferences = new PluginPreferences(files);
  await preferences.update(new Map([["notes", true]]));
  const file = files.abs(".huhu/plugins.json");
  const instant = new Date("2026-01-01T00:00:00Z");
  const stamp = (id: string) => {
    writeFileSync(
      file + ".next",
      JSON.stringify({ formatVersion: 1, revision: 2, overrides: { [id]: { enabled: true } } }),
    );
    utimesSync(file + ".next", instant, instant);
    renameSync(file + ".next", file);
  };
  stamp("notes");
  const reads = vi.spyOn(files, "read");
  const list = () => preferences.forDisplay(() => ["notes", "tasks"].map((id) => preferences.selection(id)));
  expect(list()).toEqual([{ source: "user", enabled: true }, { source: "default" }]);
  list();
  expect(reads).toHaveBeenCalledTimes(1);
  stamp("tasks");
  expect(list()).toEqual([{ source: "default" }, { source: "user", enabled: true }]);
  expect(reads).toHaveBeenCalledTimes(2);
  list();
  expect(reads).toHaveBeenCalledTimes(2);
  stamp("notes");
  expect(preferences.selection("tasks")).toEqual({ source: "default" });
  expect(reads).toHaveBeenCalledTimes(3);
  await preferences.update(new Map([["tasks", false]]));
  expect(preferences.selection("tasks")).toMatchObject({ enabled: false });
});

test("设置读模型隔离调用者、时区更改和配置删除", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-settings-view-"));
  const file = path.join(dir.path, "settings.json");
  const defaults = readSettingsFile(file);
  const write = (zone: string) => writeFileSync(file, JSON.stringify({ dateTime: { zone } }));
  write("Asia/Taipei");
  const first = readSettingsFile(file, true);
  first.dateTime.zone = "UTC";
  expect(readSettingsFile(file, true).dateTime.zone).toBe("Asia/Taipei");
  write("America/New_York");
  expect(readSettingsFile(file, true).dateTime.zone).toBe("America/New_York");
  expect(readSettingsFile(file).dateTime.zone).toBe("America/New_York");
  rmSync(file);
  expect(readSettingsFile(file)).toEqual(defaults);
});

test("同轮展示复用网卡枚举，下一轮或重绑立即刷新", async () => {
  const interfaces = vi.fn(() => ({}));
  const web = new WebListener((_req, res) => res.end(), interfaces);
  try {
    expect(await web.start({ mode: "lan", port: 0 })).toMatchObject({ state: "running" });
    interfaces.mockClear();
    web.status();
    web.status();
    expect(interfaces).toHaveBeenCalledOnce();
    await Promise.resolve();
    web.status();
    expect(interfaces).toHaveBeenCalledTimes(2);
  } finally {
    await web.stop();
  }
});
