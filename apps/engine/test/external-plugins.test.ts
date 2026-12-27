/* oxlint-disable typescript/no-explicit-any */
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HuhuError, pluginUninstallTarget, type PluginStatus } from "@huhu/contracts";
import { NotesService } from "@huhu/plugin-notes/engine";
import { discoverSkillIndex } from "@huhu/vault/bundled-skills";
import { zipSync } from "fflate";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { run as runCli } from "../../cli/src/main.js";
import { PLUGIN_PREFERENCES_FILE } from "../../../packages/kernel/src/plugin-preferences.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { boot, type RunningEngine } from "../src/boot.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";

const EXAMPLES = path.resolve(import.meta.dirname, "../../../examples/plugins");
interface Reply {
  ok: boolean;
  data: any; // 测试里按用例直接取字段，形状由各用例的断言保证
  error?: { code: string; message: string };
}
const dirs: string[] = [];
const engines: RunningEngine[] = [];
beforeAll(() => {
  vi.stubEnv("HUHU_EXAMPLES_DIR", EXAMPLES);
  // 每个用例都启动真实 Engine。只装一份有效的随包技能，避免 Windows 多次同步整套手册挤占扩展测试时间。
  const source = mkdtempSync(path.join(tmpdir(), "huhu-plugin-skills-"));
  mkdirSync(path.join(source, "demo"));
  writeFileSync(path.join(source, "demo/SKILL.md"), "---\nname: demo\ndescription: example\n---\n# Demo\n");
  writeFileSync(path.join(source, "catalog.json"), JSON.stringify(discoverSkillIndex(source)));
  vi.stubEnv("HUHU_BUNDLED_SKILLS_DIR", source);
  return () => {
    vi.unstubAllEnvs();
    rmSync(source, { recursive: true, force: true });
  };
});
afterEach(async () => {
  for (const e of engines.splice(0)) await e.shutdown();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = () => {
  const d = mkdtempSync(path.join(tmpdir(), "huhu-x-"));
  dirs.push(d);
  return d;
};
const start = async (vault: string) => {
  const e = await boot({ vaultPath: vault, create: true });
  engines.push(e);
  return e;
};
let n = 0;
const call = (
  e: RunningEngine,
  capability: string,
  input: unknown = {},
  token = e.rendererToken,
  intentKey?: string,
): Promise<Reply> =>
  fetch(`http://127.0.0.1:${e.port}/api/v1/call`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ capability, input, requestId: `r${n++}`, idempotencyKey: `key-${n++}-xxxxxxxx`, intentKey }),
  }).then((r) => r.json() as Promise<Reply>);

async function uninstall(e: RunningEngine, id: string, eraseData?: boolean) {
  const rows: PluginStatus[] = (await call(e, "plugins.list")).data;
  const row = rows.find((plugin) => plugin.id === id);
  if (!row) throw new Error(`插件不存在：${id}`);
  return call(e, "plugins.uninstall", { ...pluginUninstallTarget(row), eraseData });
}

/** 写一个临时扩展到目录，返回目录。 */
function fixture(
  id: string,
  permissions: string[],
  code: string,
  extra: Record<string, unknown> = {},
  root = tmp(),
): string {
  const dir = path.join(root, id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, "huhu-plugin.json"),
    JSON.stringify({
      id,
      title: id,
      description: "测试扩展",
      version: "1.0.0",
      origin: "external",
      main: "main.mjs",
      permissions,
      ...extra,
    }),
  );
  writeFileSync(path.join(dir, "main.mjs"), code);
  return dir;
}

const objectSchema = (properties: Record<string, unknown> = {}, required: string[] = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const textSchema = { type: "string" };
const command = (owner: string, commandId: string, overrides: Record<string, unknown> = {}) => ({
  owner,
  commandId,
  title: commandId,
  description: "合成命令",
  scope: "read",
  risk: "normal",
  retry: "read-only",
  dependencies: [],
  input: objectSchema(),
  output: textSchema,
  ...overrides,
});
const declared = (...commandDescriptors: ReturnType<typeof command>[]) => ({
  defaultEnabled: true,
  contributes: { commandDescriptors },
});

describe("外部扩展（W16.2）", () => {
  test("发现页列出三个示例；检查清单时列出权限对应的能力", async () => {
    const e = await start(tmp());
    const ex = await call(e, "plugins.examples");
    expect((ex.data as { id: string }[]).map((x) => x.id).sort()).toEqual([
      "daily-review",
      "portable-export",
      "quick-clip",
    ]);
    const info = await call(e, "plugins.inspect", { source: path.join(EXAMPLES, "quick-clip") });
    expect(info.data.permissions).toEqual([
      {
        name: "notes.write",
        capabilities: ["notes.create", "notes.save", "notes.rename", "notes.move", "notes.duplicate", "notes.attach"],
      },
    ]);
  });

  test("发现和目录、zip 检查返回同一份作者预览，且不安装或执行扩展", async () => {
    const vault = tmp();
    const examplesDir = tmp();
    const executionMarker = path.join(vault, "preview-entry-executed");
    const code = `import { writeFileSync } from "node:fs";
      writeFileSync(${JSON.stringify(executionMarker)}, "executed");
      export function activate() {}`;
    const publisher = "测试作者";
    const tags = ["预览"];
    const permissions = ["notes.write"];
    const dependsOn = ["notes"];
    const previewFixture = (id: string, extra: Record<string, unknown> = {}) =>
      fixture(id, permissions, code, { publisher, tags, dependsOn, ...extra }, examplesDir);
    const enabled = previewFixture("preview-enabled", { defaultEnabled: true, activation: "on-demand" });
    const disabled = previewFixture("preview-disabled", { defaultEnabled: false, activation: "vault-open" });
    const omitted = previewFixture("preview-omitted");
    const invalid = ["false", 1, null].map((value, index) => ({
      source: previewFixture(`invalid-default-${index}`, { defaultEnabled: value }),
      field: "defaultEnabled",
    }));
    invalid.push({ source: previewFixture("invalid-activation", { activation: "eager" }), field: "activation" });

    const zip = path.join(tmp(), "preview-enabled.zip");
    writeFileSync(
      zip,
      zipSync({
        "huhu-plugin.json": readFileSync(path.join(enabled, "huhu-plugin.json")),
        "main.mjs": readFileSync(path.join(enabled, "main.mjs")),
      }),
    );

    vi.stubEnv("HUHU_EXAMPLES_DIR", examplesDir);
    const e = await start(vault).finally(() => vi.unstubAllEnvs());
    const inspect = (source: string) => call(e, "plugins.inspect", { source });
    const examples = await call(e, "plugins.examples");
    expect(examples.ok).toBe(true);
    expect(examples.data).toHaveLength(3);
    for (const { source, field } of invalid) {
      expect(await inspect(source)).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT", message: expect.stringContaining(field) },
      });
    }

    const cases = [
      { source: enabled, defaultEnabled: true, activation: "on-demand" },
      { source: disabled, defaultEnabled: false, activation: "vault-open" },
      { source: omitted, defaultEnabled: false, activation: "vault-open" },
    ];
    for (const { source, defaultEnabled, activation } of cases) {
      const id = path.basename(source);
      const manifest = {
        id,
        title: id,
        description: "测试扩展",
        version: "1.0.0",
        permissions,
        dependsOn,
        defaultEnabled,
        activation,
      };
      const data = {
        manifest,
        publisher,
        permissions: [
          {
            name: "notes.write",
            capabilities: [
              "notes.create",
              "notes.save",
              "notes.rename",
              "notes.move",
              "notes.duplicate",
              "notes.attach",
            ],
          },
        ],
      };
      const inspected = await inspect(source);
      expect(inspected.ok).toBe(true);
      expect(inspected.data).toEqual({ ...data, contentDigest: expect.stringMatching(/^1\.0\.0:[0-9a-f]{64}$/) });
      expect(examples.data).toContainEqual({ id, manifest, source, publisher, tags, installed: false });
      if (source === enabled) expect(await inspect(zip)).toMatchObject({ ok: true, data: inspected.data });
    }

    for (const file of [
      ".huhu/plugins/external",
      ".huhu/plugins/external.json",
      ".huhu/local/external-trust.json",
      PLUGIN_PREFERENCES_FILE,
    ]) {
      expect(existsSync(path.join(vault, file)), file).toBe(false);
    }
    expect(existsSync(executionMarker)).toBe(false);
  });

  test("目录与 ZIP 预览绑定同一源摘要，过期确认须重读后再安装", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "preview-checked";
    const source = fixture(id, [], "export function activate() {}", { defaultEnabled: false });
    const file = path.join(source, "main.mjs");
    const zip = path.join(tmp(), "preview-checked.zip");
    const pack = () =>
      writeFileSync(
        zip,
        zipSync({
          "huhu-plugin.json": readFileSync(path.join(source, "huhu-plugin.json")),
          "main.mjs": readFileSync(file),
        }),
      );
    pack();
    const directory = await call(e, "plugins.inspect", { source });
    expect(directory).toMatchObject({
      ok: true,
      data: { contentDigest: expect.stringMatching(/^1\.0\.0:[0-9a-f]{64}$/) },
    });
    expect(await call(e, "plugins.inspect", { source: zip })).toEqual(directory);
    writeFileSync(file, "export function activate() { /* new content */ }");
    pack();
    for (const candidate of [source, zip]) {
      expect(
        await call(e, "plugins.install", {
          source: candidate,
          grants: [],
          enable: true,
          expectedDigest: directory.data.contentDigest,
        }),
      ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    }
    expect(existsSync(path.join(vault, ".huhu/plugins/external.json"))).toBe(false);
    expect(existsSync(path.join(vault, PLUGIN_PREFERENCES_FILE))).toBe(false);
    const latest = await call(e, "plugins.inspect", { source: zip });
    expect(latest.data.contentDigest).not.toBe(directory.data.contentDigest);
    expect(
      await call(e, "plugins.install", { source: zip, grants: [], expectedDigest: latest.data.contentDigest }),
    ).toMatchObject({
      ok: true,
      data: { id, runtimeState: "inactive", contentDigest: latest.data.contentDigest, selectionSource: "default" },
    });
  });

  test("目录和 ZIP 安装按清单或明确选择运行，按需命令等首调，卸载清除覆盖并等待 Host 退出", async () => {
    const vault = tmp();
    const marker = path.join(vault, "host-starts");
    const create = (id: string, extra: Record<string, unknown> = {}) =>
      fixture(
        id,
        [],
        `
      import { appendFileSync } from "node:fs";
      export function activate(api) {
        ${id === "installed-cold" ? 'process.on("SIGTERM", () => {});' : ""}
        appendFileSync(${JSON.stringify(marker)}, ${JSON.stringify(id + "\n")});
        api.registerCommand("pid", () => process.pid);
      }`,
        { contributes: { commandDescriptors: [command(id, "pid", { output: { type: "integer" } })] }, ...extra },
      );
    const enabled = create("default-on", { defaultEnabled: true });
    const disabled = create("default-off", { defaultEnabled: false });
    const omitted = create("default-omitted");
    const onDemand = create("installed-cold", { defaultEnabled: true, activation: "on-demand" });
    const zip = path.join(tmp(), "no-default.zip");
    writeFileSync(
      zip,
      zipSync({
        "huhu-plugin.json": readFileSync(path.join(omitted, "huhu-plugin.json")),
        "main.mjs": readFileSync(path.join(omitted, "main.mjs")),
      }),
    );
    const preferenceFile = path.join(vault, PLUGIN_PREFERENCES_FILE);
    const started = () => readFileSync(marker, "utf8").trim().split("\n");
    let e = await start(vault);
    const install = (source: string, enable?: true) =>
      call(e, "plugins.install", { source, grants: [], ...(enable && { enable }) });
    const runPid = (plugin: string) => call(e, `extensions.${plugin}.pid`);

    expect(await install(enabled)).toMatchObject({
      ok: true,
      data: { selectionSource: "default", desiredEnabled: true, runtimeState: "active" },
    });
    expect(await install(disabled)).toMatchObject({
      ok: true,
      data: { selectionSource: "default", desiredEnabled: false, runtimeState: "inactive" },
    });
    expect(await install(zip)).toMatchObject({
      ok: true,
      data: { selectionSource: "default", desiredEnabled: false, runtimeState: "inactive" },
    });
    expect(await install(onDemand)).toMatchObject({
      ok: true,
      data: { selectionSource: "default", desiredEnabled: true, reasonCode: "awaiting-activation" },
    });
    expect(started()).toEqual(["default-on"]);
    expect(existsSync(preferenceFile)).toBe(false);
    expect(await call(e, "plugins.commands.list")).toMatchObject({
      ok: true,
      data: expect.arrayContaining([expect.objectContaining({ pluginId: "installed-cold" })]),
    });
    expect(started()).toEqual(["default-on"]);

    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    e = await start(vault);
    expect(started()).toEqual(["default-on", "default-on"]);
    const blocked = await runPid("default-off");
    expect(blocked).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
    const calls = await Promise.all([runPid("installed-cold"), runPid("installed-cold")]);
    expect(calls).toEqual([
      { ok: true, data: expect.any(Number) },
      { ok: true, data: calls[0]!.data },
    ]);
    expect(started().filter((id) => id === "installed-cold")).toHaveLength(1);
    expect(await call(e, "plugins.setEnabled", { id: "installed-cold", enabled: false })).toMatchObject({
      ok: true,
      data: { runtimeState: "inactive" },
    });
    expect(() => process.kill(calls[0]!.data as number, 0)).toThrow(expect.objectContaining({ code: "ESRCH" }));
    expect(await runPid("installed-cold")).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });

    expect(await uninstall(e, "default-off")).toMatchObject({ ok: true });
    expect(await install(disabled, true)).toMatchObject({
      ok: true,
      data: { selectionSource: "user", desiredEnabled: true, runtimeState: "active" },
    });
    const pid = (await runPid("default-off")).data as number;
    const sentinel = path.join(vault, ".huhu/plugins/data/default-off/kept");
    writeFileSync(sentinel, "保留业务数据");
    expect(await uninstall(e, "default-off")).toMatchObject({ ok: true });
    expect(() => process.kill(pid, 0)).toThrow(expect.objectContaining({ code: "ESRCH" }));
    expect(readFileSync(sentinel, "utf8")).toBe("保留业务数据");
    expect(JSON.parse(readFileSync(preferenceFile, "utf8")).overrides).toEqual({
      "installed-cold": { enabled: false },
    });
    expect(await install(disabled)).toMatchObject({
      ok: true,
      data: { selectionSource: "default", desiredEnabled: false, runtimeState: "inactive" },
    });
    const records = JSON.parse(readFileSync(path.join(vault, ".huhu/plugins/external.json"), "utf8"));
    expect(records["default-off"]).toEqual({ version: "1.0.0", installationId: expect.any(String), grants: [] });
  }, 12_000);

  test("已安装的非法清单保留原名称和定位诊断，卸载后保留数据", async () => {
    const vault = tmp();
    const id = "invalid-installed";
    const canonical = "fixture.broken.read";
    const source = fixture(id, [], "export function activate() { throw new Error('不得启动'); }", {
      contributes: { capabilities: [canonical] },
    });
    let e = await start(vault);
    expect(await call(e, "plugins.install", { source, grants: [] })).toMatchObject({
      ok: true,
      data: { runtimeState: "inactive" },
    });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    const manifest = path.join(vault, `.huhu/plugins/external/${id}/1.0.0/huhu-plugin.json`);
    const parsed = JSON.parse(readFileSync(manifest, "utf8"));
    writeFileSync(manifest, JSON.stringify({ ...parsed, defaultEnabled: "false" }));
    seedPluginPreferences(vault, { [id]: true });
    const keep = path.join(vault, ".huhu/plugins/data", id, "kept");
    mkdirSync(path.dirname(keep), { recursive: true });
    writeFileSync(keep, "保留");
    e = await start(vault);
    const row = (await call(e, "plugins.list")).data.find((plugin: { id: string }) => plugin.id === id);
    expect(row).toMatchObject({
      id,
      version: "1.0.0",
      desiredEnabled: true,
      runtimeState: "inactive",
      reasonCode: "invalid-manifest",
      installationId: expect.any(String),
      contentDigest: expect.any(String),
      error: expect.stringContaining("defaultEnabled"),
    });
    expect(await call(e, "plugins.setEnabled", { id, enabled: true })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    const challenger = fixture("invalid-challenger", [], "export function activate() {}", {
      contributes: { capabilities: ["fixture.broken_read"] },
    });
    expect(await call(e, "plugins.install", { source: challenger, grants: [] })).toMatchObject({
      ok: false,
      error: { code: "NAME_CONFLICT" },
    });
    expect(await call(e, "plugins.uninstall", pluginUninstallTarget(row))).toMatchObject({ ok: true });
    expect((await call(e, "plugins.list")).data.find((plugin: { id: string }) => plugin.id === id)).toBeUndefined();
    expect(readFileSync(keep, "utf8")).toBe("保留");
  });

  test("ACC-PL-03：安装快速剪藏并运行命令后可读回普通笔记", async () => {
    const vault = tmp();
    seedPluginPreferences(vault, { notes: true, "quick-clip": true });
    const e = await start(vault);
    const src = path.join(EXAMPLES, "quick-clip");
    const bad = await call(e, "plugins.install", { source: src, grants: [] });
    expect(bad.ok).toBe(false); // 授权必须与请求的权限一致
    const ok = await call(e, "plugins.install", { source: src, grants: ["notes.write"] });
    expect(ok.ok).toBe(true);
    const list = await call(e, "plugins.list");
    expect(list.data.find((p: { id: string }) => p.id === "quick-clip")).toMatchObject({
      origin: "external",
      runtimeState: "active",
    });
    const cmds = await call(e, "plugins.commands.list");
    expect(cmds.data).toEqual([{ pluginId: "quick-clip", id: "clip", title: "快速剪藏：收集一条想法" }]);
    const run = await call(e, "plugins.commands.run", {
      pluginId: "quick-clip",
      commandId: "clip",
      args: { text: "路上的想法" },
    });
    expect(run.ok, JSON.stringify(run)).toBe(true);
    expect(run.data.result).toMatchObject({ id: expect.any(String), path: "路上的想法.md" });
    expect((await call(e, "notes.read", { path: run.data.result.path })).data.text).toContain("路上的想法");
  });

  test("超出权限的调用得到 PERMISSION_DENIED（notes.save），且不产生副作用", async () => {
    const e = await start(tmp());
    const dir = fixture(
      "probe",
      ["notes.read"],
      `export function activate(api) {
         api.registerCommand("probe", async (_args, context) => {
           const out = {};
           for (const [key, cap, input] of [["note", "notes.save", { path: "x.md", text: "x", expectedVersion: "v" }], ["task", "tasks.create", { title: "不该存在" }], ["safe", "safe.accounts.reveal", { id: "x" }], ["agent", "homecli.sessions.kill", { id: "x" }]]) {
             try { await context.call(cap, input); out[key] = "ok"; } catch (e) { out[key] = e.code; }
           }
           return out;
         });
       }`,
      declared(
        command("probe", "probe", {
          output: objectSchema({ note: textSchema, task: textSchema, safe: textSchema, agent: textSchema }),
        }),
      ),
    );
    expect((await call(e, "plugins.install", { source: dir, grants: ["notes.read"] })).ok).toBe(true);
    const r = await call(e, "plugins.commands.run", { pluginId: "probe", commandId: "probe" });
    expect(r.data.result).toEqual({
      note: "PERMISSION_DENIED",
      task: "PERMISSION_DENIED",
      safe: "PERMISSION_DENIED",
      agent: "PERMISSION_DENIED",
    });
    expect((await call(e, "tasks.list", {})).data).toEqual([]);
  });

  test("ACC-PL-04：卸载默认保留数据；单独选择擦除", async () => {
    const vault = tmp();
    seedPluginPreferences(vault, { "quick-clip": true });
    const e = await start(vault);
    const src = path.join(EXAMPLES, "quick-clip");
    await call(e, "plugins.install", { source: src, grants: ["notes.write"] });
    const data = path.join(vault, ".huhu/plugins/data/quick-clip");
    writeFileSync(path.join(data, "state.json"), "{}");
    expect((await uninstall(e, "quick-clip")).ok).toBe(true);
    expect(existsSync(path.join(vault, ".huhu/plugins/external/quick-clip"))).toBe(false);
    expect(existsSync(path.join(data, "state.json"))).toBe(true);
    expect((await call(e, "plugins.list")).data.some((p: { id: string }) => p.id === "quick-clip")).toBe(false);
    // 重新安装后再卸载并擦除
    await call(e, "plugins.install", { source: src, grants: ["notes.write"] });
    expect((await uninstall(e, "quick-clip", true)).ok).toBe(true);
    expect(existsSync(data)).toBe(false);
  });

  test("同 ID 复装后，旧卸载确认不能停用新包或擦除数据", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "reinstalled";
    const install = (value: string) =>
      call(e, "plugins.install", {
        source: fixture(id, [], `export function activate() {} // ${value}`),
        grants: [],
        enable: true,
      });
    const first = await install("first");
    expect(first).toMatchObject({ ok: true, data: { runtimeState: "active" } });
    const stale = pluginUninstallTarget(first.data);
    expect(await call(e, "plugins.uninstall", stale)).toMatchObject({ ok: true });
    const next = await install("second");
    expect(next).toMatchObject({ ok: true, data: { runtimeState: "active" } });
    const current = pluginUninstallTarget(next.data);
    expect(current.expectedVersion).toBe(stale.expectedVersion);
    expect(current.expectedInstallationId).not.toBe(stale.expectedInstallationId);
    expect(current.expectedDigest).not.toBe(stale.expectedDigest);
    const keep = path.join(vault, ".huhu/plugins/data", id, "kept");
    writeFileSync(keep, "新数据");
    const changes: unknown[] = [];
    const off = e.events.subscribe((event) => {
      if (event.type === "plugin.stateChanged" && (event.payload as { id: string }).id === id)
        changes.push(event.payload);
    });
    try {
      for (const target of [
        stale,
        { ...current, expectedVersion: "0.9.0" },
        { ...current, expectedDigest: stale.expectedDigest },
        { ...current, expectedDigest: null },
        { ...current, expectedInstallationId: null },
      ]) {
        expect(await call(e, "plugins.uninstall", { ...target, eraseData: true })).toMatchObject({
          ok: false,
          error: { code: "VERSION_CONFLICT" },
        });
      }
      for (const target of [
        { id },
        { id, expectedVersion: current.expectedVersion, expectedDigest: current.expectedDigest },
        { id, expectedVersion: current.expectedVersion, expectedInstallationId: current.expectedInstallationId },
      ]) {
        expect(await call(e, "plugins.uninstall", { ...target, eraseData: true })).toMatchObject({
          ok: false,
          error: { code: "INVALID_INPUT" },
        });
      }
    } finally {
      off();
    }
    expect(changes).toEqual([]);
    expect(readFileSync(keep, "utf8")).toBe("新数据");
    expect((await call(e, "plugins.list")).data).toContainEqual(expect.objectContaining(next.data));
    expect(await call(e, "plugins.uninstall", { ...current, eraseData: true })).toMatchObject({ ok: true });
    expect(existsSync(keep)).toBe(false);
  });

  test("原包重装生成新的安装标识，调整授权和重启保持标识不变", async () => {
    const vault = tmp();
    const id = "same-package";
    const source = fixture(id, ["notes.read"], "export function activate() {}");
    let e = await start(vault);
    const install = () => call(e, "plugins.install", { source, grants: ["notes.read"] });
    const first = await install();
    expect(first).toMatchObject({ ok: true, data: { installationId: expect.any(String) } });
    const old = pluginUninstallTarget(first.data);
    expect(await call(e, "plugins.grants.update", { id, grants: [] })).toMatchObject({ ok: true });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    e = await start(vault);
    expect((await call(e, "plugins.list")).data).toContainEqual(expect.objectContaining(first.data));
    expect(await call(e, "plugins.uninstall", old)).toMatchObject({ ok: true });
    const next = await install();
    expect(next).toMatchObject({ ok: true, data: { installationId: expect.any(String) } });
    const current = pluginUninstallTarget(next.data);
    expect(current.expectedInstallationId).not.toBe(old.expectedInstallationId);
    expect(current).toEqual({ ...old, expectedInstallationId: next.data.installationId });
    const data = path.join(vault, ".huhu/plugins/data", id);
    mkdirSync(data, { recursive: true });
    const keep = path.join(data, "new-data");
    writeFileSync(keep, "新数据");
    expect(await call(e, "plugins.uninstall", { ...old, eraseData: true })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(readFileSync(keep, "utf8")).toBe("新数据");
    expect((await call(e, "plugins.list")).data).toContainEqual(expect.objectContaining(next.data));
    expect(await call(e, "plugins.uninstall", { ...current, eraseData: true })).toMatchObject({ ok: true });
    expect(existsSync(keep)).toBe(false);
  });

  test("安装记录无效时仅允许移除损坏包，不能运行或擦除数据", async () => {
    const vault = tmp();
    const id = "invalid-installation";
    let e = await start(vault);
    const source = fixture(id, [], "export function activate() {}", { defaultEnabled: true });
    const installed = await call(e, "plugins.install", { source, grants: [] });
    expect(installed).toMatchObject({ ok: true, data: { runtimeState: "active" } });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    const records = path.join(vault, ".huhu/plugins/external.json");
    const index = JSON.parse(readFileSync(records, "utf8"));
    delete index[id].installationId;
    const broken = JSON.stringify(index);
    writeFileSync(records, broken);
    const keep = path.join(vault, ".huhu/plugins/data", id, "kept");
    writeFileSync(keep, "保留");
    e = await start(vault);
    const row = (await call(e, "plugins.list")).data.find((plugin: PluginStatus) => plugin.id === id);
    expect(row).toMatchObject({ id, reasonCode: "invalid-manifest", runtimeState: "inactive", permissions: [] });
    expect(row.installationId).toBeUndefined();
    const target = pluginUninstallTarget(row);
    expect(await call(e, "plugins.uninstall", { ...target, eraseData: true })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(readFileSync(records, "utf8")).toBe(broken);
    expect(await call(e, "plugins.uninstall", target)).toMatchObject({ ok: true });
    expect(readFileSync(keep, "utf8")).toBe("保留");
    expect(existsSync(path.join(vault, ".huhu/plugins/external", id))).toBe(false);
  });

  test("停用期间包内容变化，移动扩展包和数据前再次核对摘要", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "changed-while-stopping";
    const source = fixture(id, [], "export function activate() {}");
    const installed = await call(e, "plugins.install", { source, grants: [], enable: true });
    expect(installed).toMatchObject({ ok: true, data: { runtimeState: "active" } });
    const main = path.join(vault, ".huhu/plugins/external", id, "1.0.0/main.mjs");
    const keep = path.join(vault, ".huhu/plugins/data", id, "kept");
    writeFileSync(keep, "保留");
    const off = e.events.subscribe((event) => {
      if (event.type !== "plugin.stateChanged") return;
      const changed = event.payload as { id: string; state: string };
      if (changed.id === id && changed.state === "disabled") writeFileSync(main, "// 新内容");
    });
    try {
      const input = { ...pluginUninstallTarget(installed.data), eraseData: true };
      expect(await call(e, "plugins.uninstall", input)).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
    } finally {
      off();
    }
    expect(readFileSync(main, "utf8")).toBe("// 新内容");
    expect(readFileSync(keep, "utf8")).toBe("保留");
    expect((await call(e, "plugins.list")).data).toContainEqual(
      expect.objectContaining({ id, selectionSource: "user", desiredEnabled: true, reasonCode: "hash-mismatch" }),
    );
  });

  test("缺包仍可卸载，缺摘要的确认不能擦除已恢复的同版本包", async () => {
    const vault = tmp();
    const id = "missing-package";
    const source = fixture(id, [], "export function activate() {}");
    let e = await start(vault);
    expect(await call(e, "plugins.install", { source, grants: [] })).toMatchObject({ ok: true });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    const dir = path.join(vault, ".huhu/plugins/external", id, "1.0.0");
    rmSync(dir, { recursive: true });
    const data = path.join(vault, ".huhu/plugins/data", id);
    mkdirSync(data, { recursive: true });
    const keep = path.join(data, "kept");
    writeFileSync(keep, "保留");
    e = await start(vault);
    const row = (await call(e, "plugins.list")).data.find((plugin: PluginStatus) => plugin.id === id);
    expect(row).toMatchObject({ id, reasonCode: "invalid-manifest" });
    const missing = pluginUninstallTarget(row);
    expect(missing.expectedDigest).toBeNull();
    cpSync(source, dir, { recursive: true });
    expect(await call(e, "plugins.uninstall", { ...missing, eraseData: true })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(existsSync(dir)).toBe(true);
    rmSync(dir, { recursive: true });
    expect(await uninstall(e, id)).toMatchObject({ ok: true });
    expect(readFileSync(keep, "utf8")).toBe("保留");
    expect((await call(e, "plugins.list")).data).not.toContainEqual(expect.objectContaining({ id }));
  });

  test("清单校验：与内置冲突、未知权限、main 越界/缺失、符号链接都被拒绝，且不留文件", async () => {
    const vault = tmp();
    const e = await start(vault);
    const cases: [string, string[], string, Record<string, unknown>][] = [
      ["tasks", [], "export function activate() {}", {}],
      ["kernel", [], "export function activate() {}", {}],
      ["bad-perm", ["root.all"], "export function activate() {}", {}],
      ["dup-perm", ["notes.write", "notes.write"], "export function activate() {}", {}],
      ["escape", [], "export function activate() {}", { main: "../x.mjs" }],
      ["nomain", [], "export function activate() {}", { main: "other.mjs" }],
    ];
    for (const [id, perms, code, extra] of cases) {
      const r = await call(e, "plugins.install", { source: fixture(id, perms, code, extra), grants: perms });
      expect(r.ok, id).toBe(false);
      expect(r.error?.code, id).toBe("INVALID_INPUT");
    }
    const source = fixture("linked-assets", [], "export function activate() {}");
    const valid = await call(e, "plugins.inspect", { source });
    expect(valid.ok).toBe(true);
    const external = tmp();
    const asset = path.join(external, "sample.txt");
    writeFileSync(asset, "合成内容");
    const linked = path.join(source, "assets");
    symlinkSync(external, linked, process.platform === "win32" ? "junction" : "dir");
    try {
      expect(lstatSync(linked).isSymbolicLink()).toBe(true);
      expect(readFileSync(path.join(linked, "sample.txt"), "utf8")).toBe("合成内容");
      const rejected = { ok: false, error: { code: "INVALID_INPUT" } };
      expect(await call(e, "plugins.inspect", { source })).toMatchObject(rejected);
      expect(await call(e, "plugins.install", { source, grants: [] })).toMatchObject(rejected);
    } finally {
      unlinkSync(linked);
    }
    expect(readFileSync(asset, "utf8")).toBe("合成内容");
    expect(await call(e, "plugins.inspect", { source })).toEqual(valid);
    expect(existsSync(path.join(vault, ".huhu/plugins/external.json"))).toBe(false);
    expect(existsSync(path.join(vault, ".huhu/plugins/external"))).toBe(false);
  });

  test("安装目标已存在时保留原目录，清除冲突后可安装", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "already-copied";
    const source = fixture(id, [], "export function activate() {}");
    const installed = path.join(vault, ".huhu/plugins/external", id, "1.0.0");
    mkdirSync(installed, { recursive: true });
    writeFileSync(path.join(installed, "kept"), "既有目录");
    expect(await call(e, "plugins.install", { source, grants: [], enable: true })).toMatchObject({
      ok: false,
      error: { code: "NAME_CONFLICT" },
    });
    expect(readFileSync(path.join(installed, "kept"), "utf8")).toBe("既有目录");
    expect(existsSync(path.join(vault, ".huhu/plugins/external.json"))).toBe(false);
    rmSync(installed, { recursive: true });
    expect(await call(e, "plugins.install", { source, grants: [] })).toMatchObject({
      ok: true,
      data: { runtimeState: "inactive" },
    });
  });

  test("版本号不能夹带路径（../ 穿越）；包内容被替换后不再自动运行", async () => {
    const vault = tmp();
    seedPluginPreferences(vault, { "quick-clip": true });
    let e = await start(vault);
    const evil = fixture("evil-version", [], "export function activate() {}", {
      version: "1.0.0/../../../../../../outside",
    });
    const r = await call(e, "plugins.install", { source: evil, grants: [] });
    expect(r.ok).toBe(false);
    expect(existsSync(path.join(vault, ".huhu/plugins/external"))).toBe(false);

    await call(e, "plugins.install", { source: path.join(EXAMPLES, "quick-clip"), grants: ["notes.write"] });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    // 同版本、文件被换掉：信任绑定内容哈希，重启后不自动运行
    writeFileSync(
      path.join(vault, ".huhu/plugins/external/quick-clip/1.0.0/main.mjs"),
      "export function activate() {}",
    );
    e = await start(vault);
    expect(
      ((await call(e, "plugins.list")).data as { id: string; runtimeState: string }[]).find(
        (p) => p.id === "quick-clip",
      )?.runtimeState,
    ).toBe("inactive");
  });

  test("激活失败后仍保留已经确认的安装；`constructor` 不会被误判为已安装", async () => {
    const e = await start(tmp());
    const dir = fixture("broken", [], "export function activate() { throw new Error('boom'); }", {
      defaultEnabled: true,
    });
    expect(await call(e, "plugins.install", { source: dir, grants: [] })).toMatchObject({
      ok: true,
      data: { id: "broken", runtimeState: "failed", reasonCode: "activation-failed" },
    });
    expect((await call(e, "plugins.list")).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "broken", runtimeState: "failed", error: expect.stringContaining("boom") }),
      ]),
    );
    const missing = pluginUninstallTarget({ id: "constructor", version: "1.0.0" });
    expect(await call(e, "plugins.uninstall", missing)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  test("安装失败的回滚不会删掉卸载时保留的旧数据", async () => {
    const vault = tmp();
    const e = await start(vault);
    const good = fixture("keeper", [], "export function activate() {}", { defaultEnabled: true });
    await call(e, "plugins.install", { source: good, grants: [] });
    const keep = path.join(vault, ".huhu/plugins/data/keeper/keep.txt");
    writeFileSync(keep, "保留");
    expect(await uninstall(e, "keeper")).toMatchObject({ ok: true });
    vi.spyOn(e.registry, "confirmPluginInstall").mockImplementationOnce(() => {
      throw new HuhuError("INVALID_INPUT", "合成安装提交失败");
    });
    expect(await call(e, "plugins.install", { source: good, grants: [] })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "合成安装提交失败" },
    });
    expect(existsSync(keep)).toBe(true);
  });

  test("安装提交失败后释放尚无历史归属的名称，另一扩展可在同一 Engine 使用", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "failed-owner";
    const capability = "fixture.rollback.read";
    const extra = { defaultEnabled: true, contributes: { capabilities: [capability] } };
    const failed = fixture(id, [], "export function activate() {}", extra);
    const replacement = fixture("replacement-owner", [], "export function activate() {}", extra);
    const data = path.join(vault, ".huhu/plugins/data", id);
    mkdirSync(data, { recursive: true });
    writeFileSync(path.join(data, "keep.txt"), "保留");

    vi.spyOn(e.registry, "confirmPluginInstall").mockImplementationOnce(() => {
      throw new HuhuError("INVALID_INPUT", "合成安装提交失败");
    });
    expect(await call(e, "plugins.install", { source: failed, grants: [] })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "合成安装提交失败" },
    });
    expect(existsSync(path.join(vault, ".huhu/plugins/external", id))).toBe(false);
    for (const file of [
      ".huhu/plugins/external.json",
      ".huhu/local/external-trust.json",
      ".huhu/plugins/external-owners.json",
    ])
      expect(existsSync(path.join(vault, file))).toBe(false);
    expect(readFileSync(path.join(data, "keep.txt"), "utf8")).toBe("保留");
    expect((await call(e, "plugins.list")).data).not.toEqual(expect.arrayContaining([expect.objectContaining({ id })]));
    expect((await call(e, "capabilities.list", { includeInactive: true })).data).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: capability })]),
    );
    expect(await call(e, "gateway.check", { capability })).toMatchObject({
      ok: true,
      data: { found: false, availability: "not-found" },
    });

    expect(await call(e, "plugins.install", { source: replacement, grants: [] })).toMatchObject({
      ok: true,
      data: { id: "replacement-owner" },
    });
    expect((await call(e, "capabilities.list", { includeInactive: true })).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: capability, plugin: "replacement-owner", availability: "handler-missing" }),
      ]),
    );
  });

  test("名称确认后偏好提交失败，恢复文件字节、数据和已有归属，并允许重试", async () => {
    const vault = tmp();
    const e = await start(vault);
    const id = "retry-install";
    const oldName = "fixture.retry.retained";
    const newName = "fixture.retry.released";
    const original = fixture(id, [], "export function activate() {}", { contributes: { capabilities: [oldName] } });
    expect(await call(e, "plugins.install", { source: original, grants: [] })).toMatchObject({ ok: true });
    expect(await uninstall(e, id)).toMatchObject({ ok: true });
    seedPluginPreferences(vault, { tasks: true });
    const stable = [
      ".huhu/plugins/external.json",
      ".huhu/local/external-trust.json",
      ".huhu/plugins/external-owners.json",
      PLUGIN_PREFERENCES_FILE,
    ].map((file) => path.join(vault, file));
    const bytes = stable.map((file) => readFileSync(file));
    const marker = path.join(vault, "attempt-started");
    const replacement = fixture(
      id,
      [],
      `import { writeFileSync } from "node:fs";
      export function activate() { writeFileSync(${JSON.stringify(marker)}, "started"); }`,
      { contributes: { capabilities: [oldName, newName] } },
    );
    const data = path.join(vault, `.huhu/plugins/data/${id}/keep`);
    mkdirSync(path.dirname(data), { recursive: true });
    writeFileSync(data, "仍归用户");
    let enter!: () => void;
    let finish!: () => void;
    const entered = new Promise<void>((resolve) => {
      enter = resolve;
    });
    const release = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const files = e.vault.files;
    const write = files.write.bind(files);
    const fail = vi.spyOn(files, "write").mockImplementation(async (file, contents, options) => {
      if (file !== PLUGIN_PREFERENCES_FILE) return write(file, contents, options);
      enter();
      await release;
      throw new HuhuError("VERSION_CONFLICT", "合成偏好提交冲突");
    });
    const installing = call(e, "plugins.install", { source: replacement, grants: [], enable: true });
    try {
      await Promise.race([
        entered,
        installing.then((outcome) => {
          throw new Error(JSON.stringify(outcome));
        }),
      ]);
      expect(e.registry.knownPlugin(newName)).toBe(id);
      expect((await call(e, "plugins.list")).data.find((plugin: { id: string }) => plugin.id === id)).toBeUndefined();
      expect(existsSync(marker)).toBe(false);
    } finally {
      finish();
      await installing;
      fail.mockRestore();
    }
    expect(await installing).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(stable.map((file) => readFileSync(file))).toEqual(bytes);
    expect(readFileSync(data, "utf8")).toBe("仍归用户");
    expect(existsSync(path.join(vault, ".huhu/plugins/external", id))).toBe(false);
    expect(e.registry.knownPlugin(newName)).toBeUndefined();
    const challenger = fixture("foreign-retry", [], "export function activate() {}", {
      contributes: { capabilities: ["fixture.retry_retained"] },
    });
    expect(await call(e, "plugins.install", { source: challenger, grants: [] })).toMatchObject({
      ok: false,
      error: { code: "NAME_CONFLICT" },
    });
    expect(await call(e, "plugins.install", { source: replacement, grants: [], enable: true })).toMatchObject({
      ok: true,
      data: { selectionSource: "user", runtimeState: "active" },
    });
    expect(readFileSync(marker, "utf8")).toBe("started");
    const installedFiles = stable.map((file) => readFileSync(file));
    const blockRemoval = vi.spyOn(files, "write").mockImplementation(async (file, contents, options) => {
      if (file === PLUGIN_PREFERENCES_FILE) throw new HuhuError("VERSION_CONFLICT", "合成卸载偏好冲突");
      return write(file, contents, options);
    });
    try {
      expect(await uninstall(e, id, true)).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
    } finally {
      blockRemoval.mockRestore();
    }
    expect(stable.map((file) => readFileSync(file))).toEqual(installedFiles);
    expect(readFileSync(data, "utf8")).toBe("仍归用户");
    expect((await call(e, "plugins.list")).data.find((plugin: { id: string }) => plugin.id === id)).toMatchObject({
      desiredEnabled: true,
      runtimeState: "active",
    });
  });

  test("失败的复装保留已安装过的归属，并释放复装时新声明的名称", async () => {
    const e = await start(tmp());
    const id = "historical-owner";
    const oldName = "fixture.history.read";
    const newName = "fixture.history.write";
    const install = (source: string) => call(e, "plugins.install", { source, grants: [] });
    const good = (owner: string, name: string) =>
      fixture(owner, [], "export function activate() {}", { contributes: { capabilities: [name] } });
    const original = good(id, oldName);
    const conflict = { ok: false, error: { code: "NAME_CONFLICT" } };
    const canonical = good("canonical-challenger", oldName);
    const alias = good("mcp-challenger", "fixture.history_read");

    expect(await install(original)).toMatchObject({ ok: true });
    expect(await install(canonical)).toMatchObject(conflict);
    expect(await install(alias)).toMatchObject(conflict);
    expect(await uninstall(e, id)).toMatchObject({ ok: true });

    const failed = fixture(id, [], "export function activate() {}", {
      contributes: { capabilities: [oldName, newName] },
    });
    vi.spyOn(e.registry, "confirmPluginInstall").mockImplementationOnce(() => {
      throw new HuhuError("INVALID_INPUT", "合成复装提交失败");
    });
    expect(await install(failed)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT", message: "合成复装提交失败" },
    });
    expect(await install(canonical)).toMatchObject(conflict);
    expect(await install(alias)).toMatchObject(conflict);
    expect(await install(good("new-owner", newName))).toMatchObject({ ok: true });
    expect(await install(original)).toMatchObject({ ok: true });
  });

  test("ACC-PL-02：内置插件没有卸载入口；直接调用 plugins.uninstall 返回错误且无副作用", async () => {
    const vault = tmp();
    const e = await start(vault);
    const before = JSON.stringify((await call(e, "plugins.list")).data);
    for (const id of ["tasks", "notes", "automations"]) {
      const r = await uninstall(e, id, true);
      expect(r.ok, id).toBe(false);
      expect(r.error?.code, id).toBe("NOT_FOUND");
    }
    expect(JSON.stringify((await call(e, "plugins.list")).data)).toBe(before);
    expect(existsSync(path.join(vault, ".huhu/plugins/external"))).toBe(false);
  });

  test("zip 安装；含 ../ 的恶意 zip 被拒绝", async () => {
    const e = await start(tmp());
    const dir = tmp();
    const q = path.join(EXAMPLES, "quick-clip");
    const good = path.join(dir, "quick-clip.zip");
    writeFileSync(
      good,
      zipSync({
        "huhu-plugin.json": readFileSync(path.join(q, "huhu-plugin.json")),
        "main.mjs": readFileSync(path.join(q, "main.mjs")),
      }),
    );
    expect((await call(e, "plugins.install", { source: good, grants: ["notes.write"] })).ok).toBe(true);
    const evil = path.join(dir, "evil.zip");
    writeFileSync(
      evil,
      zipSync({
        "../../evil.txt": new Uint8Array([1]),
        "huhu-plugin.json": readFileSync(path.join(q, "huhu-plugin.json")),
      }),
    );
    const r = await call(e, "plugins.inspect", { source: evil });
    expect(r.ok).toBe(false);
    expect(existsSync(path.join(dir, "..", "evil.txt"))).toBe(false);
  });

  test("崩溃隔离：扩展进程退出只让它变为 failed，Engine 继续可用", async () => {
    const e = await start(tmp());
    const dir = fixture(
      "crasher",
      [],
      `export function activate(api) { api.registerCommand("die", async () => { setTimeout(() => process.exit(3), 10); return "bye"; }); }`,
      declared(command("crasher", "die")),
    );
    await call(e, "plugins.install", { source: dir, grants: [] });
    await call(e, "plugins.commands.run", { pluginId: "crasher", commandId: "die" });
    await expect
      .poll(
        async () =>
          ((await call(e, "plugins.list")).data as { id: string; runtimeState: string }[]).find(
            (p) => p.id === "crasher",
          )?.runtimeState,
        { timeout: 5000 },
      )
      .toBe("failed");
    expect((await call(e, "vault.info")).ok).toBe(true);
    // 重试：重新启用
    expect((await call(e, "plugins.setEnabled", { id: "crasher", enabled: true })).data.runtimeState).toBe("active");
  });

  test("重启后保持启用；同步来的（本机未信任）扩展以停用状态加载", async () => {
    const vault = tmp();
    seedPluginPreferences(vault, { "quick-clip": true });
    let e = await start(vault);
    await call(e, "plugins.install", { source: path.join(EXAMPLES, "quick-clip"), grants: ["notes.write"] });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    e = await start(vault);
    expect(
      ((await call(e, "plugins.list")).data as { id: string; runtimeState: string }[]).find(
        (p) => p.id === "quick-clip",
      )?.runtimeState,
    ).toBe("active");
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    const replica = tmp();
    const replicatedState = path.join(replica, ".huhu");
    mkdirSync(replicatedState);
    cpSync(path.join(vault, ".huhu/plugins"), path.join(replicatedState, "plugins"), { recursive: true });
    copyFileSync(path.join(vault, PLUGIN_PREFERENCES_FILE), path.join(replica, PLUGIN_PREFERENCES_FILE));
    e = await start(replica);
    expect(
      ((await call(e, "plugins.list")).data as { id: string; runtimeState: string }[]).find(
        (p) => p.id === "quick-clip",
      )?.runtimeState,
    ).toBe("inactive");
    // 偏好与本机信任各自保存。
    const list = await call(e, "plugins.list");
    const plugin = list.data.find((row: { id: string }) => row.id === "quick-clip");
    expect(plugin).toMatchObject({ reasonCode: "untrusted", contentDigest: expect.any(String) });
    expect(await call(e, "plugins.setEnabled", { id: "quick-clip", enabled: true })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(existsSync(path.join(replica, ".huhu/local/external-trust.json"))).toBe(false);
    expect(existsSync(path.join(vault, ".huhu/local/external-trust.json"))).toBe(true);
    expect(
      await call(e, "plugins.setEnabled", { id: "quick-clip", enabled: true, trustContent: "stale-digest" }),
    ).toMatchObject({ ok: false, error: { code: "VERSION_CONFLICT" } });
    expect(
      await call(e, "plugins.setEnabled", { id: "quick-clip", enabled: true, trustContent: plugin.contentDigest }),
    ).toMatchObject({ ok: true, data: { runtimeState: "active" } });
  });

  test("重新信任绑定确认的字节，过期或写入间再次替换都不会启动", async () => {
    const vault = tmp();
    const id = "changed-bytes";
    const marker = path.join(vault, "accepted-bytes");
    const code = (value: string) => `import { writeFileSync } from "node:fs";
      export function activate(api) {
        writeFileSync(${JSON.stringify(marker)}, ${JSON.stringify(value)});
        api.registerCommand("read", () => ${JSON.stringify(value)});
      }`;
    const source = fixture(id, [], code("old"), declared(command(id, "read")));
    const e = await start(vault);
    expect(await call(e, "plugins.install", { source, grants: [] })).toMatchObject({
      ok: true,
      data: { runtimeState: "active" },
    });
    expect(await call(e, "plugins.setEnabled", { id, enabled: false })).toMatchObject({ ok: true });
    const main = path.join(vault, ".huhu/plugins/external", id, "1.0.0/main.mjs");
    const trustFile = path.join(vault, ".huhu/local/external-trust.json");
    const trust = readFileSync(trustFile);
    const commandName = `extensions.${id}.read`;
    const originalCommand = e.registry.getDescriptor(commandName)?.commandInvocation;
    const digest = async (): Promise<string> =>
      (await call(e, "plugins.list")).data.find((row: { id: string }) => row.id === id).contentDigest;
    const instant = new Date("2026-01-02T03:04:05Z");
    utimesSync(main, instant, instant);
    const before = statSync(main);
    const originalDigest = await digest();
    writeFileSync(main, code("alt"));
    utimesSync(main, instant, instant);
    expect(statSync(main)).toMatchObject({ size: before.size, mtimeMs: before.mtimeMs });
    const reviewed = await digest();
    expect(reviewed).not.toBe(originalDigest);
    expect(await call(e, "plugins.setEnabled", { id, enabled: true, trustContent: originalDigest })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    expect(
      await call(e, "plugins.setEnabled", { id, enabled: true, trustContent: reviewed }, e.cliToken),
    ).toMatchObject({ ok: false, error: { code: "CAPABILITY_NOT_EXPOSED" } });
    expect(await call(e, "gateway.update", { capability: "plugins.setEnabled", exposed: true })).toMatchObject({
      ok: true,
    });
    expect(
      await call(
        e,
        "plugins.setEnabled",
        { id, enabled: true, expectedVersion: "1.0.0", trustContent: reviewed },
        e.cliToken,
        randomUUID(),
      ),
    ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
    expect(await call(e, "plugins.setEnabled", { id, enabled: true, trustContent: "stale" })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });

    const files = e.vault.files;
    const write = files.write.bind(files);
    const replace = vi.spyOn(files, "write").mockImplementation(async (file, contents, options) => {
      const result = await write(file, contents, options);
      if (file === PLUGIN_PREFERENCES_FILE) writeFileSync(main, code("newest"));
      return result;
    });
    try {
      expect(await call(e, "plugins.setEnabled", { id, enabled: true, trustContent: reviewed })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
    } finally {
      replace.mockRestore();
    }
    expect(readFileSync(trustFile)).toEqual(trust);
    expect(readFileSync(marker, "utf8")).toBe("old");
    expect(await call(e, `extensions.${id}.read`)).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
    expect(await call(e, "plugins.setEnabled", { id, enabled: true, trustContent: await digest() })).toMatchObject({
      ok: true,
      data: { runtimeState: "active" },
    });
    expect(e.registry.getDescriptor(commandName)?.commandInvocation).not.toEqual(originalCommand);
    expect(readFileSync(marker, "utf8")).toBe("newest");
    expect(await call(e, `extensions.${id}.read`)).toMatchObject({ ok: true, data: "newest" });
  });

  test("旧外部 enabled 与旧偏好不参与启动，读取保留包、授权、信任和数据", async () => {
    const vault = tmp();
    const code = "export function activate() {}";
    const off = fixture("legacy-off", [], code);
    const on = fixture("legacy-on", [], code, { defaultEnabled: true });
    let e = await start(vault);
    expect(await call(e, "plugins.install", { source: off, grants: [] })).toMatchObject({ ok: true });
    expect(await call(e, "plugins.install", { source: on, grants: [] })).toMatchObject({ ok: true });
    await e.shutdown();
    engines.splice(engines.indexOf(e), 1);
    const records = path.join(vault, ".huhu/plugins/external.json");
    const legacy = JSON.parse(readFileSync(records, "utf8"));
    legacy["legacy-off"].enabled = true;
    legacy["legacy-on"].enabled = false;
    writeFileSync(records, JSON.stringify(legacy));
    const preferences = path.join(vault, PLUGIN_PREFERENCES_FILE);
    writeFileSync(preferences, '{"legacy-off":true,"legacy-on":false}\n');
    const data = path.join(vault, ".huhu/plugins/data/legacy-on/keep");
    writeFileSync(data, "仍保留");
    const files = [records, preferences, path.join(vault, ".huhu/local/external-trust.json"), data];
    const original = files.map((file) => readFileSync(file));

    const reader = await boot({ vaultPath: vault, readOnly: true });
    expect(await call(reader, "plugins.preferences.status")).toMatchObject({
      ok: true,
      data: { state: "unrecognized", revision: 0 },
    });
    expect(await call(reader, "plugins.list")).toMatchObject({
      ok: true,
      data: expect.arrayContaining([
        expect.objectContaining({ id: "legacy-on", desiredEnabled: true, reasonCode: "read-only" }),
      ]),
    });
    await reader.shutdown();
    e = await start(vault);
    expect(await call(e, "plugins.list")).toMatchObject({
      ok: true,
      data: expect.arrayContaining([
        expect.objectContaining({ id: "legacy-off", selectionSource: "default", runtimeState: "inactive" }),
        expect.objectContaining({ id: "legacy-on", selectionSource: "default", runtimeState: "active" }),
      ]),
    });
    expect(files.map((file) => readFileSync(file))).toEqual(original);
    expect(await call(e, "plugins.setEnabled", { id: "legacy-off", enabled: true })).toMatchObject({
      ok: true,
      data: { selectionSource: "user" },
    });
    expect(JSON.parse(readFileSync(preferences, "utf8"))).toMatchObject({
      formatVersion: 1,
      overrides: { "legacy-off": { enabled: true } },
    });
    expect(await call(e, "plugins.resetToDefault", { id: "legacy-off" })).toMatchObject({
      ok: true,
      data: { selectionSource: "default", runtimeState: "inactive" },
    });
    expect([records, files[2]!, data].map((file) => readFileSync(file))).toEqual([
      original[0],
      original[2],
      original[3],
    ]);
  });

  for (const scratch of [true, false]) {
    test.skipIf(scratch && (process.platform === "win32" || process.getuid?.() === 0))(
      `只读 Vault ${scratch ? "回退临时运行目录" : "沿用原运行目录"}时仍列出外部包，拒绝运行和修改`,
      async () => {
        const vault = tmp();
        const id = "readonly-ext";
        const grants = ["notes.write"];
        const source = fixture(
          id,
          grants,
          `import { appendFileSync } from "node:fs";
           import path from "node:path";
           export function activate(api) {
             appendFileSync(path.join(api.dataDir, "started.txt"), "started\\n");
             api.registerCommand("check", () => "ready");
           }`,
          declared(command(id, "check")),
        );
        const writable = await start(vault);
        const stateDir = writable.vault.stateDir;
        expect(await call(writable, "plugins.install", { source, grants })).toMatchObject({ ok: true, data: { id } });
        expect((await call(writable, "plugins.commands.list")).data).toEqual([
          { pluginId: id, id: "check", title: "check" },
        ]);
        await writable.shutdown();
        engines.splice(engines.indexOf(writable), 1);
        seedPluginPreferences(vault, { [id]: true });

        const installed = `plugins/external/${id}/1.0.0`;
        const startMarker = `plugins/data/${id}/started.txt`;
        const protectedFiles = [
          "plugins/external.json",
          "local/external-trust.json",
          "plugins.json",
          `${installed}/huhu-plugin.json`,
          `${installed}/main.mjs`,
          startMarker,
        ];
        const originalBytes = () => protectedFiles.map((file) => readFileSync(path.join(stateDir, file)));
        const before = originalBytes();
        expect(readFileSync(path.join(stateDir, startMarker), "utf8")).toBe("started\n");
        expect(JSON.parse(readFileSync(path.join(stateDir, "plugins/external.json"), "utf8"))).toMatchObject({
          [id]: { version: "1.0.0", grants },
        });

        const mode = statSync(stateDir).mode & 0o777;
        if (scratch) chmodSync(stateDir, 0o555);
        try {
          const reader = await boot({ vaultPath: vault, readOnly: true });
          engines.push(reader);
          const runtimeStateDir = reader.vault.stateDir;
          if (runtimeStateDir !== stateDir) dirs.push(path.dirname(runtimeStateDir));
          expect(reader.vault.readOnly).toBe(true);
          expect(runtimeStateDir !== stateDir).toBe(scratch);
          const listing = await call(reader, "plugins.list");
          const row = {
            id,
            version: "1.0.0",
            origin: "external",
            permissions: grants,
            runtimeState: "inactive",
            reasonCode: "read-only",
          };
          expect(listing.ok).toBe(true);
          expect(listing.data.find((plugin: { id: string }) => plugin.id === id)).toMatchObject(row);
          expect(await call(reader, "plugins.commands.list")).toMatchObject({ ok: true, data: [] });
          const listener = (await call(reader, "gateway.get")).data.mcp;

          const operations = [
            { capability: "plugins.install", input: { source, grants } },
            { capability: "plugins.grants.update", input: { id, grants: [] } },
            { capability: "plugins.setEnabled", input: { id, enabled: false } },
            { capability: "plugins.setEnabled", input: { id, enabled: true } },
            { capability: "plugins.resetToDefault", input: { id } },
            { capability: "plugins.setEnabled", input: { id: "mcp", enabled: false } },
            { capability: "plugins.uninstall", input: { ...pluginUninstallTarget(row), eraseData: true } },
          ];
          for (const { capability, input } of operations) {
            expect(await call(reader, capability, input), `${capability} ${JSON.stringify(input)}`).toMatchObject({
              ok: false,
              error: { code: "READ_ONLY_VAULT" },
            });
          }

          expect(await call(reader, "plugins.commands.list")).toMatchObject({ ok: true, data: [] });
          expect((await call(reader, "plugins.list")).data).toEqual(listing.data);
          expect((await call(reader, "gateway.get")).data.mcp).toEqual(listener);
          expect(originalBytes()).toEqual(before);
          if (scratch) {
            for (const file of ["plugins", "plugins.json", "local/external-trust.json"]) {
              expect(existsSync(path.join(runtimeStateDir, file)), file).toBe(false);
            }
          }
        } finally {
          if (scratch) chmodSync(stateDir, mode);
        }
      },
    );
  }

  test("扩展令牌随停用撤销；其他身份不能调用 plugins.install", async () => {
    const e = await start(tmp());
    const r = await call(
      e,
      "plugins.install",
      { source: path.join(EXAMPLES, "quick-clip"), grants: ["notes.write"] },
      e.cliToken,
    );
    expect(r.ok).toBe(false);
  });
});

test("扩展拒绝整份冲突、超长和不支持的 schema 声明", async () => {
  const e = await start(tmp());
  const install = (id: string, descriptors: ReturnType<typeof command>[]) =>
    call(e, "plugins.install", {
      source: fixture(id, [], "export function activate() {}", declared(...descriptors)),
      grants: [],
    });
  expect(await install("fixture", [command("fixture", "same"), command("fixture", "same")])).toMatchObject({
    ok: false,
    error: { code: "NAME_CONFLICT" },
  });
  expect(await install("fixture", [command("fixture", "a".repeat(128))])).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await install("fixture", [command("other", "foreign")])).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(await install("fixture", [command("fixture", "unknown", { input: { $ref: "schema.json" } })])).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  const reserved = fixture("reservation", [], "export function activate() {}", {
    contributes: { capabilities: ["extensions_fixture_reserved"] },
  });
  expect(await call(e, "plugins.install", { source: reserved, grants: [] })).toMatchObject({ ok: true });
  expect(await install("fixture", [command("fixture", "other"), command("fixture", "reserved")])).toMatchObject({
    ok: false,
    error: { code: "NAME_CONFLICT" },
  });
  expect(await call(e, "gateway.check", { capability: "extensions.fixture.other" })).toMatchObject({
    data: { found: false },
  });
});

test.each(["cli", "http"] as const)(
  "G3.4 %s 原主体、逐项转发、撤销、持久步骤和换库",
  { timeout: 45_000 },
  async (entry) => {
    const vault = tmp();
    seedPluginPreferences(vault, { mcp: true, notes: true });
    const e = await start(vault);
    const id = "delegation-fixture";
    const write = `extensions.${id}.write`;
    const peek = `extensions.${id}.peek`;
    const proxy = "plugins.commands.run";
    const grants = ["notes.write", "tasks.write"];
    const set = async (capability: string, exposed = true) => {
      expect(await call(e, "gateway.update", { capability, exposed })).toMatchObject({ ok: true });
    };
    const setGrants = async (next: string[]) => {
      expect(await call(e, "plugins.grants.update", { id, grants: next })).toMatchObject({ ok: true });
    };
    const inputSchema = objectSchema({ text: textSchema, gate: textSchema }, ["text"]);
    const definitions = [
      command(id, "write", {
        scope: "write",
        retry: "durable-steps",
        input: inputSchema,
        output: textSchema,
        dependencies: ["notes.create", "tasks.create"],
      }),
      command(id, "peek"),
    ];
    const code = `import { copyFileSync, existsSync, writeFileSync } from "node:fs";
    import path from "node:path";
    export function activate(api) {
      if (api.call !== undefined) throw new Error("lifecycle cannot invoke Engine");
      api.registerCommand("peek", async () => "peek");
      api.registerCommand("write", async ({ text, gate }, context) => {
const saved=await context.call("notes.create",{name:text,body:text},"first-note");
        if (gate) {
          writeFileSync(path.join(api.dataDir, gate + "-ready"), "");
          while (!existsSync(path.join(api.dataDir, gate + "-go"))) await new Promise((resolve) => setTimeout(resolve, 10));
        }
        await context.call("tasks.create", { title: text }, "second-task");
        return saved.id;
      });
    }`;
    const source = fixture(id, grants, code, declared(...definitions));
    expect(await call(e, "plugins.install", { source, grants })).toMatchObject({ ok: true });
    const token = (await call(e, "access.keys.create", { purpose: "tool", name: "G3.4 fixture" })).data.token as string;
    expect(await call(e, "gateway.mcp.update", { enabled: true })).toMatchObject({ ok: true });
    const endpoint = (engine: RunningEngine) => `http://127.0.0.1:${engine.port}/mcp`;
    let handle = entry === "http" ? await openMcpSession(endpoint(e), token) : undefined;
    type ExternalReply = { data?: unknown; opId?: string; error?: { code: string; details?: Record<string, unknown> } };
    const invoke = async (name: string, args: unknown, intent?: string, engine = e): Promise<ExternalReply> => {
      if (entry === "cli") {
        const output: string[] = [];
        await runCli(
          [
            "call",
            name,
            "--vault",
            engine.vault.root,
            "--input-json",
            JSON.stringify(args),
            "--json",
            ...(intent ? ["--intent-key", intent] : []),
          ],
          {
            out: (line) => output.push(line),
            err: (line) => {
              throw new Error(line);
            },
          },
        );
        return JSON.parse(output.join("")) as ExternalReply;
      }
      const response = await mcpRequest(
        endpoint(engine),
        token,
        mcpRpc("tools/call", {
          name: name.replaceAll(".", "_"),
          arguments: args,
          ...(intent && { _meta: { "huhu.dev/intent-key": intent } }),
        }),
        handle,
      );
      expect(response.status).toBe(200);
      const { result } = (await response.json()) as {
        result: { isError?: boolean; content: { text: string }[]; structuredContent?: ExternalReply };
      };
      return result.isError ? { error: JSON.parse(result.content[0]!.text) } : result.structuredContent!;
    };
    const via = (name: string, args: unknown, intent?: string) =>
      invoke(proxy, { pluginId: id, commandId: name, args }, intent);
    const expectError = (code: string) => ({ error: { code } });
    const notes = async () => (await call(e, "notes.list")).data as { path: string }[];
    const tasks = async () => (await call(e, "tasks.list")).data as { title: string }[];
    const get = e.registry.get.bind(e.registry);
    const createNote = get("notes.create")!;
    const observed: Parameters<typeof createNote.handler>[0][] = [];
    const wrapped: typeof createNote = {
      ...createNote,
      handler(context, input) {
        if (context.delegatedBy) observed.push(context);
        return createNote.handler(context, input);
      },
    };
    const handler = vi
      .spyOn(e.registry, "get")
      .mockImplementation((name) => (name === "notes.create" && get(name) === createNote ? wrapped : get(name)));
    try {
      expect(await invoke(write, { text: "off" })).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
      expect(await via("write", { text: "off" })).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
      await set(proxy);
      await set(write);
      await set("notes.create");
      await set("tasks.create");
      const discovered =
        entry === "http"
          ? (
              (await (await mcpRequest(endpoint(e), token, mcpRpc("tools/list"), handle)).json()) as {
                result: { tools: { name: string }[] };
              }
            ).result.tools.map(({ name }) => name)
          : (
              (await (
                await fetch(`http://127.0.0.1:${e.port}/api/v1/capabilities`, {
                  headers: { authorization: `Bearer ${e.cliToken}` },
                })
              ).json()) as { name: string }[]
            ).map(({ name }) => name);
      const tool = (name: string) => (entry === "http" ? name.replaceAll(".", "_") : name);
      expect(discovered).toContain(tool(write));
      expect(discovered).not.toContain(tool(peek));
      expect(await invoke(peek, {})).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
      expect(await via("peek", {})).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
      expect(await invoke(write, { text: 4 })).toMatchObject(expectError("INVALID_INPUT"));

      const intent = randomUUID();
      const [direct, forwarded] = await Promise.all([
        invoke(write, { text: "one" }, intent),
        via("write", { text: "one" }, intent),
      ]);
      expect(direct).toMatchObject({ data: expect.any(String), opId: expect.any(String) });
      expect(forwarded).toMatchObject({ data: { result: direct.data, operationId: direct.opId } });
      expect(await notes()).toMatchObject([{ path: "one.md" }]);
      expect(await tasks()).toMatchObject([{ title: "one" }]);
      expect(observed).toHaveLength(1);
      expect(observed[0]).toMatchObject({
        caller: entry,
        delegatedBy: {
          pluginId: id,
          caller: entry,
          command: write,
          vaultInstance: expect.stringContaining(e.vault.id),
        },
        parentOperationId: direct.opId,
      });
      expect(observed[0]?.subject).toBe(observed[0]?.delegatedBy?.subject);
      if (entry === "http")
        expect(observed[0]?.session).toMatchObject({
          entry: "mcp-http",
          vaultInstance: observed[0]?.delegatedBy?.vaultInstance,
        });
      else expect(observed[0]?.subject).toBe("cli");

      if (entry === "http") {
        const otherSession = await openMcpSession(endpoint(e), token);
        const first = invoke(write, { text: "same-token-a" }, intent + "-parallel");
        const original = handle;
        handle = otherSession;
        const second = invoke(write, { text: "same-token-b" }, intent + "-parallel");
        handle = original;
        const [a, b] = await Promise.all([first, second]);
        expect(a.opId).toBeTruthy();
        expect(b.opId).toBeTruthy();
        expect(a.opId).not.toBe(b.opId);
        const subjects = observed.slice(1).map(({ subject }) => subject);
        expect(subjects).toHaveLength(2);
        expect(new Set(subjects).size).toBe(2);
      }

      const dataDir = path.join(e.vault.stateDir, "plugins", "data", id);
      const waiting = (gate: string) => expect.poll(() => existsSync(path.join(dataDir, gate + "-ready"))).toBe(true);
      const open = (gate: string) => writeFileSync(path.join(dataDir, gate + "-go"), "");
      const scenarios = [
        {
          gate: "command",
          revoke: () => set(write, false),
          restore: () => set(write),
          error: "CAPABILITY_NOT_EXPOSED",
        },
        {
          gate: "target",
          revoke: () => set("tasks.create", false),
          restore: () => set("tasks.create"),
          error: "CAPABILITY_NOT_EXPOSED",
        },
        {
          gate: "grant",
          revoke: () => setGrants(["notes.write"]),
          restore: () => setGrants(grants),
          error: "PERMISSION_DENIED",
        },
        { gate: "proxy", revoke: () => set(proxy, false), restore: () => set(proxy), error: "CAPABILITY_NOT_EXPOSED" },
      ];
      for (const scenario of scenarios) {
        const { gate } = scenario;
        const args = { text: gate, gate };
        const key = randomUUID();
        const pending = via("write", args, key);
        await waiting(gate);
        await scenario.revoke();
        open(gate);
        const denied = await pending;
        expect(denied).toMatchObject(expectError(scenario.error));
        expect((await tasks()).filter(({ title }) => title === gate)).toHaveLength(0);
        await scenario.restore();
        expect(await via("write", args, key)).toMatchObject({
          data: { result: expect.any(String), operationId: denied.error?.details?.["operationId"] },
        });
        expect((await notes()).filter((row) => row.path === gate + ".md")).toHaveLength(1);
        expect((await tasks()).filter(({ title }) => title === gate)).toHaveLength(1);
      }

      const args = { text: "stop", gate: "stop" };
      const key = randomUUID();
      const pending = invoke(write, args, key);
      await waiting(args.gate);
      expect(await call(e, "plugins.setEnabled", { id, enabled: false })).toMatchObject({ ok: true });
      expect((await pending).error).toBeDefined();
      expect((await tasks()).filter(({ title }) => title === "stop")).toHaveLength(0);
      expect(await invoke(write, args, key)).toMatchObject(expectError("PLUGIN_DISABLED"));
      expect(await call(e, "capabilities.list", { includeInactive: true })).toMatchObject({
        data: expect.arrayContaining([
          expect.objectContaining({ name: write, availability: "plugin-disabled", scope: "write" }),
        ]),
      });
      await set(peek);
      expect(await call(e, "plugins.setEnabled", { id, enabled: true })).toMatchObject({ ok: true });
      expect(await invoke(peek, {})).toMatchObject({ data: "peek" });
      expect(await via("peek", {})).toMatchObject({ data: { result: "peek" } });
      expect(await invoke(write, args, key)).toMatchObject(expectError("INTERNAL"));

      const otherRoot = tmp();
      seedPluginPreferences(otherRoot, { notes: true, ...(entry === "http" && { mcp: true }) });
      let other = await start(otherRoot);
      expect(await call(other, "plugins.install", { source, grants })).toMatchObject({ ok: true });
      if (entry === "http") {
        const root = other.vault.root;
        const file = path.join(other.vault.stateDir, "gateways.json");
        await other.shutdown();
        engines.splice(engines.indexOf(other), 1);
        copyFileSync(path.join(e.vault.stateDir, "gateways.json"), file);
        other = await start(root);
        expect((await mcpRequest(endpoint(other), token, mcpRpc("tools/list"), handle)).status).toBe(404);
        const otherSession = await openMcpSession(endpoint(other), token);
        expect(otherSession).not.toBe(handle);
      } else {
        expect(await invoke(write, { text: "one" }, intent, other)).toMatchObject(
          expectError("CAPABILITY_NOT_EXPOSED"),
        );
      }
      expect(await call(other, "notes.list")).toMatchObject({ data: [] });

      const nextSchema = objectSchema({ text: textSchema, gate: textSchema, revision: textSchema }, [
        "text",
        "revision",
      ]);
      const update = fixture(
        id,
        grants,
        code.replace(
          'api.registerCommand("peek"',
          'api.registerCommand("new-tool", () => "new"); api.registerCommand("peek"',
        ),
        {
          ...declared(
            command(id, "write", { ...definitions[0], input: nextSchema }),
            definitions[1]!,
            command(id, "new-tool"),
          ),
          version: "1.1.0",
        },
      );
      expect(await uninstall(e, id)).toMatchObject({ ok: true });
      expect(await call(e, "plugins.install", { source: update, grants })).toMatchObject({ ok: true });
      if (entry === "http") handle = await openMcpSession(endpoint(e), token);
      expect(await invoke(write, { text: "old-schema" })).toMatchObject(expectError("INVALID_INPUT"));
      expect(await via("write", { text: "old-schema" })).toMatchObject(expectError("INVALID_INPUT"));
      expect(await invoke(`extensions.${id}.new-tool`, {})).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
      expect(await via("new-tool", {})).toMatchObject(expectError("CAPABILITY_NOT_EXPOSED"));
    } finally {
      handler.mockRestore();
    }
  },
);

test("每日回顾保存步骤明确未受理时，重交只保存已创建的原路径", async () => {
  const vault = tmp();
  seedPluginPreferences(vault, { "daily-review": true });
  const e = await start(vault);
  const name = "extensions.daily-review.generate";
  const grants = ["tasks.read", "notes.read", "notes.write"];
  expect(await call(e, "plugins.install", { source: path.join(EXAMPLES, "daily-review"), grants })).toMatchObject({
    ok: true,
  });
  const save = vi.spyOn(NotesService.prototype, "save").mockImplementationOnce(() => {
    throw new HuhuError("WRITE_PARTIAL", "合成的保存受理失败", { details: { outcome: "not-accepted" } });
  });
  const intentKey = randomUUID();
  const run = () =>
    fetch(`http://127.0.0.1:${e.port}/api/v1/call`, {
      method: "POST",
      headers: { authorization: `Bearer ${e.rendererToken}`, "content-type": "application/json" },
      body: JSON.stringify({ capability: name, requestId: randomUUID(), input: {}, intentKey }),
    }).then((reply) => reply.json());
  try {
    expect(await run()).toMatchObject({
      ok: false,
      error: { code: "WRITE_PARTIAL", details: { outcome: "not-accepted" } },
    });
    const before = (await call(e, "notes.list")).data;
    expect(before).toHaveLength(1);
    const originalPath = before[0].path;
    expect(await run()).toMatchObject({ ok: true, data: { path: originalPath } });
    expect((await call(e, "notes.list")).data).toHaveLength(1);
    expect((await call(e, "notes.read", { path: originalPath })).data.text).toContain("未完成任务");
    expect(save).toHaveBeenCalledTimes(2);
  } finally {
    save.mockRestore();
  }
});

test("S2 委派写命令中相同命名搜索步骤重新核实整页，写步骤仍只执行一次", async () => {
  const root = tmp();
  seedPluginPreferences(root, { notes: true });
  const e = await start(root);
  const id = "rank-step";
  const grants = ["vault.read", "notes.write"];
  const paths = ["hit.md", "outside.md", "x.md", "y.md", "z.md"];
  for (const p of paths) writeFileSync(path.join(root, p), p === "hit.md" ? "distinctranktoken" : "other");
  expect(e.index.refreshPaths(paths)).toEqual(new Set());
  const descriptor = command(id, "write", {
    scope: "write",
    retry: "durable-steps",
    dependencies: ["notes.create", "vault.search"],
  });
  const code = `import { writeFileSync } from "node:fs";
 export function activate(api){
   api.registerCommand("write",async(_,context)=>{
     const once=()=>context.call("notes.create",{name:"singleproof",body:"independent"},"write-once");
     const read=async(step)=>{try{return (await context.call("vault.search",{query:"distinctranktoken",limit:1},step)).hits}
       catch(e){return e.code}};
     const first=await once();
     const before=await read("ranked-search");
     writeFileSync(${JSON.stringify(path.join(root, "outside.md"))},"huhu://knowledge/memory/old");
     const current=await read();
     const next=await read("ranked-search");
     writeFileSync(${JSON.stringify(path.join(root, "hit.md"))},"updated");
     const repeated=await Promise.all([read("ranked-search"),read("ranked-search")]);
     const mismatch=await context.call("vault.search",{query:"other"},"ranked-search").then(()=>"accepted",e=>e.code);
     return JSON.stringify({before,current,next,repeated,mismatch,once:first.id===(await once()).id});
   });
 }`;
  const source = fixture(id, grants, code, declared(descriptor));
  expect(await call(e, "plugins.install", { source, grants })).toMatchObject({ ok: true });
  const intent = randomUUID();
  const run = () => call(e, "extensions." + id + ".write", {}, e.rendererToken, intent);
  const result = await run();
  expect(result).toMatchObject({ ok: true });
  const page = JSON.parse(result.data);
  expect(page.before).toMatchObject([{ path: "hit.md" }]);
  expect(page.current).toMatchObject([{ path: "hit.md" }]);
  expect(page.current[0].score).not.toBe(page.before[0].score);
  expect(page.next).toStrictEqual(page.current);
  for (const hits of page.repeated) expect([[], "NOT_FOUND"]).toContainEqual(hits);
  expect(page.repeated).toHaveLength(2);
  expect(page.mismatch).toBe("IDEMPOTENCY_MISMATCH");
  expect(page.once).toBe(true);
  expect((await run()).data).toBe(result.data);
  expect(
    (await call(e, "notes.list")).data.filter((row: { path: string }) => row.path.startsWith("singleproof")),
  ).toHaveLength(1);
});
