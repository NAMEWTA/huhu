import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { desiredEnabled } from "@huhu/contracts";
import { Vault, versionOf, type OpenOptions, type VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { PLUGIN_PREFERENCES_FILE, PluginPreferences } from "../src/plugin-preferences.js";

const directories: ReturnType<typeof mkdtempDisposableSync>[] = [];
const openVaults = new Set<Vault>();
const preferencePath = (root: string) => path.join(root, PLUGIN_PREFERENCES_FILE);
const stored = (root: string) => JSON.parse(readFileSync(preferencePath(root), "utf8"));

function makeRoot(): string {
  const directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-plugin-preferences-"));
  directories.push(directory);
  return directory.path;
}

async function open(root: string, options: OpenOptions = { create: true }): Promise<Vault> {
  const vault = await Vault.open(root, options);
  openVaults.add(vault);
  return vault;
}

async function close(vault: Vault): Promise<void> {
  await vault.close();
  openVaults.delete(vault);
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const vault of openVaults) await close(vault);
  for (const directory of directories.splice(0)) directory.remove();
});

/** Inject an independent action after VaultFiles stages the write, then let the real commit run. */
function changeBeforePublication(files: VaultFiles, change: () => void): void {
  const write = files.write.bind(files);
  vi.spyOn(files, "write").mockImplementationOnce((relative, bytes, options) =>
    write(relative, bytes, {
      ...options,
      beforeCommit: () => {
        change();
        options?.beforeCommit?.();
      },
    }),
  );
}

test("reads missing preferences on both opens without creating a file", async () => {
  const root = makeRoot();
  seedPluginPreferences(root, {});
  for (let i = 0; i < 2; i++) {
    const vault = await open(root);
    const preferences = new PluginPreferences(vault.files);
    expect(preferences.status()).toEqual({ state: "missing", revision: 0 });
    expect(preferences.selection("example-plugin")).toEqual({ source: "default" });
    expect(await preferences.update(new Map())).toEqual({ revision: 0 });
    expect(existsSync(preferencePath(root))).toBe(false);
    await close(vault);
  }
});

test.each([
  { name: "legacy format", bytes: Buffer.from('{ "builtin": { "example-plugin": { "enabled": true } } }\n') },
  { name: "broken JSON", bytes: Buffer.from('{"formatVersion":1, "revision": 8,\n') },
  { name: "unknown format", bytes: Buffer.from('{"formatVersion":2,"revision":8,"overrides":{}}') },
  {
    name: "non-boolean override",
    bytes: Buffer.from('{"formatVersion":1,"revision":8,"overrides":{"example-plugin":{"enabled":"false"}}}'),
  },
  { name: "invalid UTF-8", bytes: Buffer.from([0x7b, 0xc3, 0x28, 0x7d]) },
])("preserves $name bytes until the next explicit update", async ({ bytes }) => {
  const root = makeRoot();
  const vault = await open(root);
  await vault.files.write(PLUGIN_PREFERENCES_FILE, bytes, { expectedVersion: null });
  const pathToTools = ".huhu/gateway/tool-access.json";
  const toolBytes = Buffer.from('{"formatVersion":1,"revision":1,"choices":{"example.read":true}}\n');
  await vault.files.write(pathToTools, toolBytes, { expectedVersion: null });

  for (const opened of [vault, await open(root, { readOnly: true })]) {
    const preferences = new PluginPreferences(opened.files);
    expect(preferences.status()).toEqual({ state: "unrecognized", revision: 0 });
    expect(preferences.selection("example-plugin")).toEqual({ source: "default" });
    expect(readFileSync(preferencePath(root))).toEqual(bytes);
  }

  const preferences = new PluginPreferences(vault.files);
  expect(await preferences.update(new Map([["user-choice", false]]))).toEqual({ revision: 1 });
  expect(stored(root)).toEqual({ formatVersion: 1, revision: 1, overrides: { "user-choice": { enabled: false } } });
  expect(vault.files.read(pathToTools)?.bytes).toEqual(toolBytes);
});

test("keeps opposite choices on two Vaults and removes only the requested override", async () => {
  const firstRoot = makeRoot();
  const secondRoot = makeRoot();
  const firstVault = await open(firstRoot);
  const secondVault = await open(secondRoot);
  const pluginId = "example-plugin";
  const currentManifest = { defaultEnabled: true };
  const nextManifest = { defaultEnabled: false };

  const firstChoices = new PluginPreferences(firstVault.files);
  const secondChoices = new PluginPreferences(secondVault.files);
  await firstChoices.update(
    new Map([
      [pluginId, true],
      ["other-plugin", false],
    ]),
  );
  await secondChoices.update(new Map([[pluginId, false]]));
  expect(firstChoices.selection(pluginId)).toEqual({ source: "user", enabled: true });
  expect(desiredEnabled(currentManifest, firstChoices.selection(pluginId))).toBe(true);
  expect(desiredEnabled(currentManifest, secondChoices.selection(pluginId))).toBe(false);
  await close(firstVault);
  await close(secondVault);

  const first = new PluginPreferences((await open(firstRoot)).files);
  const second = new PluginPreferences((await open(secondRoot)).files);
  expect(second.selection(pluginId)).toEqual({ source: "user", enabled: false });
  expect(desiredEnabled(nextManifest, first.selection(pluginId))).toBe(true);
  expect(desiredEnabled(currentManifest, second.selection("absent-plugin"))).toBe(true);
  expect(desiredEnabled(nextManifest, second.selection("absent-plugin"))).toBe(false);
  const secondBytes = readFileSync(preferencePath(secondRoot));

  expect(await first.update(new Map([[pluginId, null]]))).toEqual({ revision: 2 });
  expect(first.selection(pluginId)).toEqual({ source: "default" });
  expect(desiredEnabled(nextManifest, first.selection(pluginId))).toBe(false);
  expect(first.selection("other-plugin")).toEqual({ source: "user", enabled: false });
  expect(readFileSync(preferencePath(secondRoot))).toEqual(secondBytes);
});

test("serializes one owner's requests and commits each whole batch in one write", async () => {
  const root = makeRoot();
  const vault = await open(root);
  const preferences = new PluginPreferences(vault.files);
  const write = vi.spyOn(vault.files, "write");
  const first = preferences.update(
    new Map([
      ["first", true],
      ["reset-me", true],
    ]),
  );
  const second = preferences.update(
    new Map<string, boolean | null>([
      ["second", false],
      ["reset-me", null],
    ]),
  );

  expect(await Promise.all([first, second])).toEqual([{ revision: 1 }, { revision: 2 }]);
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls.map(([, , options]) => options?.expectedVersion)).toEqual([null, expect.any(String)]);
  expect(stored(root)).toEqual({
    formatVersion: 1,
    revision: 2,
    overrides: { first: { enabled: true }, second: { enabled: false } },
  });
});

test("a concurrent create conflicts and the winner's complete batch stays on disk", async () => {
  const root = makeRoot();
  const vault = await open(root);
  const first = new PluginPreferences(vault.files);
  const second = new PluginPreferences(vault.files);
  const winner = first.update(
    new Map([
      ["first", true],
      ["first-extra", false],
    ]),
  );
  const contender = second.update(
    new Map([
      ["second", false],
      ["second-extra", true],
    ]),
  );

  await expect(contender).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  await expect(winner).resolves.toEqual({ revision: 1 });
  expect(stored(root)).toEqual({
    formatVersion: 1,
    revision: 1,
    overrides: { first: { enabled: true }, "first-extra": { enabled: false } },
  });
  expect(second.status()).toEqual({ state: "ready", revision: 1 });
  expect(await second.update(new Map([["second", false]]))).toEqual({ revision: 2 });
  expect(first.selection("first-extra")).toEqual({ source: "user", enabled: false });
});

test("preserves an external replacement made during publication even when the revision is unchanged", async () => {
  const root = makeRoot();
  seedPluginPreferences(root, { original: true });
  const vault = await open(root);
  const preferences = new PluginPreferences(vault.files);
  const external = Buffer.from('{"formatVersion":1,"revision":1,"overrides":{"external":{"enabled":false}}}\n');
  const replaceFrom = path.join(root, "replacement.json");
  writeFileSync(replaceFrom, external);
  changeBeforePublication(vault.files, () => renameSync(replaceFrom, preferencePath(root)));

  await expect(
    preferences.update(
      new Map([
        ["fresh", true],
        ["other", false],
      ]),
    ),
  ).rejects.toMatchObject({ code: "VERSION_CONFLICT", details: { currentVersion: versionOf(external) } });
  expect(readFileSync(preferencePath(root))).toEqual(external);
  expect(preferences.status()).toEqual({ state: "ready", revision: 1 });
  expect(preferences.selection("external")).toEqual({ source: "user", enabled: false });
  expect(preferences.selection("fresh")).toEqual({ source: "default" });
});

test("reports a concurrent deletion without recreating the file or leaving staged bytes", async () => {
  const root = makeRoot();
  seedPluginPreferences(root, { original: true });
  const vault = await open(root);
  const preferences = new PluginPreferences(vault.files);
  const removed = preferencePath(root);
  const before = readdirSync(path.dirname(removed))
    .filter((name) => name !== path.basename(removed))
    .sort();
  changeBeforePublication(vault.files, () => unlinkSync(removed));

  await expect(
    preferences.update(
      new Map([
        ["fresh", true],
        ["other", false],
      ]),
    ),
  ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  expect(existsSync(removed)).toBe(false);
  expect(readdirSync(path.dirname(removed)).sort()).toEqual(before);
  expect(preferences.status()).toEqual({ state: "missing", revision: 0 });
});

test("failed publication leaves the previous bytes and revision intact and unblocks the next update", async () => {
  const root = makeRoot();
  seedPluginPreferences(root, { existing: true });
  const vault = await open(root);
  const preferences = new PluginPreferences(vault.files);
  const file = preferencePath(root);
  const bytes = readFileSync(file);
  const entries = readdirSync(path.dirname(file)).sort();
  const failure = Object.assign(new Error("injected publication failure"), { code: "EIO" });
  changeBeforePublication(vault.files, () => {
    throw failure;
  });

  await expect(
    preferences.update(
      new Map([
        ["fresh", true],
        ["other", false],
      ]),
    ),
  ).rejects.toBe(failure);
  expect(readFileSync(file)).toEqual(bytes);
  expect(readdirSync(path.dirname(file)).sort()).toEqual(entries);
  expect(preferences.status()).toEqual({ state: "ready", revision: 1 });
  expect(await preferences.update(new Map([["fresh", true]]))).toEqual({ revision: 2 });
  expect(preferences.selection("other")).toEqual({ source: "default" });
});

test("treats a directory occupying the preference path as unrecognized and refuses to replace it", async () => {
  const root = makeRoot();
  const vault = await open(root);
  const occupied = preferencePath(root);
  mkdirSync(occupied);
  const preferences = new PluginPreferences(vault.files);

  expect(preferences.status()).toEqual({ state: "unrecognized", revision: 0 });
  expect(preferences.selection("example-plugin")).toEqual({ source: "default" });
  await expect(preferences.update(new Map([["example-plugin", true]]))).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  expect(statSync(occupied).isDirectory()).toBe(true);
});

test.skipIf(process.platform === "win32")(
  "rejects a symlink substituted at commit without touching its referent",
  async () => {
    const root = makeRoot();
    seedPluginPreferences(root, { original: true });
    const vault = await open(root);
    const preferences = new PluginPreferences(vault.files);
    const file = preferencePath(root);
    const bytes = readFileSync(file);
    const referent = path.join(root, "unrelated.json");
    writeFileSync(referent, bytes);
    changeBeforePublication(vault.files, () => {
      unlinkSync(file);
      symlinkSync(referent, file);
    });

    await expect(preferences.update(new Map([["fresh", true]]))).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(readFileSync(referent)).toEqual(bytes);
    expect(preferences.status()).toEqual({ state: "unrecognized", revision: 0 });
  },
);

test("reads the Vault's own choices when opened read-only and refuses enable, disable and reset", async () => {
  const root = makeRoot();
  seedPluginPreferences(root, { recorded: false });
  const writable = await open(root);
  const stateDir = writable.stateDir;
  const file = preferencePath(root);
  const bytes = readFileSync(file);
  const mode = statSync(stateDir).mode & 0o777;
  await close(writable);

  const canUseModeBits = process.platform !== "win32" && process.getuid?.() !== 0;
  if (canUseModeBits) chmodSync(stateDir, 0o555);
  const readonly = await open(root, { readOnly: true });
  try {
    if (canUseModeBits) {
      expect(readonly.stateDir).not.toBe(stateDir);
      writeFileSync(
        path.join(readonly.stateDir, "plugins.json"),
        '{"formatVersion":1,"revision":9,"overrides":{"recorded":{"enabled":true}}}',
      );
    }
    const preferences = new PluginPreferences(readonly.files);
    expect(preferences.status()).toEqual({ state: "ready", revision: 1 });
    expect(preferences.selection("recorded")).toEqual({ source: "user", enabled: false });
    for (const enabled of [true, false, null]) {
      await expect(preferences.update(new Map([["recorded", enabled]]))).rejects.toMatchObject({
        code: "READ_ONLY_VAULT",
      });
    }
    expect(readFileSync(file)).toEqual(bytes);
  } finally {
    if (canUseModeBits) chmodSync(stateDir, mode);
    if (readonly.stateDir !== stateDir) rmSync(path.dirname(readonly.stateDir), { recursive: true, force: true });
  }
});
