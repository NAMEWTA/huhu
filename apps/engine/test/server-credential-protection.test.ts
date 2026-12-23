import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  fstatSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { LocalProtectionError, ModuleCredentials, type LocalCredentialProtection } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { afterEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { createModuleCredentialHost } from "../src/module-credential-host.js";
import { ServerCredentialProtection } from "../src/server-credential-protection.js";
import { serverCredentialFixture } from "./fixtures/server-credentials.js";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return { ...fs, fstatSync: vi.fn(fs.fstatSync), linkSync: vi.fn(fs.linkSync) };
});

const roots: ReturnType<typeof serverCredentialFixture>["directory"][] = [];
const unavailable = { name: "Error", reason: "unavailable", message: "unavailable" };

afterEach(() => {
  vi.mocked(fstatSync).mockReset();
  vi.mocked(linkSync).mockReset();
  for (const root of roots.splice(0)) root.remove();
});

function fixture() {
  const opened = serverCredentialFixture();
  roots.push(opened.directory);
  return opened;
}

function entryPath(directory: string, keyId: string): string {
  return path.join(directory, `${createHash("sha256").update(keyId).digest("hex")}.json`);
}

async function matches(provider: LocalCredentialProtection, keyId: string, expected: Buffer): Promise<boolean> {
  const actual = await provider.read(keyId);
  try {
    return actual?.equals(expected) ?? false;
  } finally {
    actual?.fill(0);
  }
}

async function readOutcome(
  provider: LocalCredentialProtection,
  keyId: string,
): Promise<"present" | "absent" | "unexpected-error" | LocalProtectionError["reason"]> {
  try {
    const key = await provider.read(keyId);
    if (!key) return "absent";
    key.fill(0);
    return "present";
  } catch (error) {
    return error instanceof LocalProtectionError ? error.reason : "unexpected-error";
  }
}

describe.skipIf(process.getuid === undefined)("server credential protection", () => {
  test("foreground startup validates the existing root without creating keys or envelopes", () => {
    const { state, rootFile, protectedDirectory } = fixture();
    vi.stubEnv("HUHU_CREDENTIAL_KEY_FILE", rootFile);
    try {
      expect(ServerCredentialProtection.open(state).stateRoot).toBe(state);
      expect(existsSync(protectedDirectory)).toBe(false);
      chmodSync(rootFile, 0o644);
      expect(() => ServerCredentialProtection.open(state)).toThrow();
      chmodSync(rootFile, 0o600);
      writeFileSync(rootFile, Buffer.alloc(3));
      expect(() => ServerCredentialProtection.open(state)).toThrow();
      expect(statSync(rootFile).size).toBe(3);
      unlinkSync(rootFile);
      expect(() => ServerCredentialProtection.open(state)).toThrow();
      expect(existsSync(rootFile)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("wraps the key privately, opens it from a new provider, and returns caller-owned bytes", async () => {
    const { rootFile, protectedDirectory, provider } = fixture();
    chmodSync(rootFile, 0o400);
    const rootBefore = readFileSync(rootFile);
    const keyId = "nested/../credential";
    const key = randomBytes(32);
    const expected = Buffer.from(key);
    try {
      expect(await readOutcome(provider(), keyId)).toBe("absent");
      await provider().remove(keyId);
      expect(existsSync(protectedDirectory)).toBe(false);
      await provider().create(keyId, key);
      expect(key.equals(expected)).toBe(true);

      const file = entryPath(protectedDirectory, keyId);
      expect(readdirSync(protectedDirectory)).toEqual([path.basename(file)]);
      expect(statSync(protectedDirectory).mode & 0o777).toBe(0o700);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      const bytes = readFileSync(file);
      expect(bytes.includes(key) || bytes.includes(key.toString("base64url")) || bytes.includes(rootBefore)).toBe(
        false,
      );
      const reopened = provider();
      expect(await matches(reopened, keyId, expected)).toBe(true);
      expect(await matches(reopened, keyId, expected)).toBe(true);

      await reopened.remove(keyId);
      await reopened.remove(keyId);
      expect(await readOutcome(provider(), keyId)).toBe("absent");
      expect(readFileSync(rootFile).equals(rootBefore)).toBe(true);
    } finally {
      expected.fill(0);
      key.fill(0);
      rootBefore.fill(0);
    }
  });

  test("concurrent creates publish exactly one complete entry", async () => {
    const { protectedDirectory, provider } = fixture();
    const first = randomBytes(32);
    const second = randomBytes(32);
    const keyId = "shared-entry";
    try {
      const results = await Promise.allSettled([provider().create(keyId, first), provider().create(keyId, second)]);
      const winner = results.findIndex(({ status }) => status === "fulfilled");
      expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(results.find(({ status }) => status === "rejected")).toMatchObject({ reason: unavailable });
      expect(await matches(provider(), keyId, winner === 0 ? first : second)).toBe(true);
      expect(readdirSync(protectedDirectory)).toEqual([path.basename(entryPath(protectedDirectory, keyId))]);
    } finally {
      first.fill(0);
      second.fill(0);
    }
  });

  test("keeps existing files intact when publication fails and permits a retry", async () => {
    const { rootFile, protectedDirectory, provider } = fixture();
    const protection = provider();
    const originalKey = randomBytes(32);
    const contenderKey = randomBytes(32);
    const rootBefore = readFileSync(rootFile);
    try {
      await protection.create("existing", originalKey);
      const existing = entryPath(protectedDirectory, "existing");
      const existingBytes = readFileSync(existing);
      const before = readdirSync(protectedDirectory);
      vi.mocked(linkSync).mockImplementationOnce(() => {
        throw new Error("injected link failure");
      });

      await expect(protection.create("new", contenderKey)).rejects.toMatchObject(unavailable);
      expect(readdirSync(protectedDirectory)).toEqual(before);
      expect(readFileSync(existing).equals(existingBytes) && readFileSync(rootFile).equals(rootBefore)).toBe(true);
      expect(await readOutcome(protection, "new")).toBe("absent");
      await protection.create("new", contenderKey);
      expect(await matches(protection, "new", contenderKey)).toBe(true);
    } finally {
      originalKey.fill(0);
      contenderKey.fill(0);
      rootBefore.fill(0);
    }
  });

  test("cannot publish a staged entry after the supplied root changes", async () => {
    const { rootFile, protectedDirectory, provider } = fixture();
    const key = randomBytes(32);
    try {
      const creating = provider().create("staged-entry", key);
      const changed = randomBytes(32);
      try {
        writeFileSync(rootFile, changed);
        await expect(creating).rejects.toMatchObject(unavailable);
        expect(readFileSync(rootFile).equals(changed)).toBe(true);
        expect(readdirSync(protectedDirectory)).toEqual([]);
      } finally {
        changed.fill(0);
      }
    } finally {
      key.fill(0);
    }
  });

  test.each([
    { condition: "missing", change: (file: string) => unlinkSync(file) },
    { condition: "too short", change: (file: string) => writeFileSync(file, Buffer.alloc(31)) },
    { condition: "too long", change: (file: string) => writeFileSync(file, Buffer.alloc(33)) },
    { condition: "readable by its group", change: (file: string) => chmodSync(file, 0o640) },
    { condition: "owner executable", change: (file: string) => chmodSync(file, 0o700) },
    {
      condition: "a directory",
      change: (file: string) => {
        unlinkSync(file);
        mkdirSync(file, { mode: 0o700 });
      },
    },
    {
      condition: "a symlink",
      change: (file: string) => {
        const referent = `${file}.copy`;
        copyFileSync(file, referent);
        unlinkSync(file);
        symlinkSync(referent, file);
      },
    },
  ])("fails closed when the provided root is $condition", async ({ change }) => {
    const { rootFile, protectedDirectory, provider } = fixture();
    change(rootFile);
    const protection = provider();
    const key = randomBytes(32);
    try {
      expect(await readOutcome(protection, "missing")).toBe("unavailable");
      await expect(protection.create("missing", key)).rejects.toMatchObject(unavailable);
      await expect(protection.remove("missing")).rejects.toMatchObject(unavailable);
      expect(existsSync(protectedDirectory)).toBe(false);
    } finally {
      key.fill(0);
    }
  });

  test("checks the opened root file's owner and requires absolute paths", async () => {
    const { state, rootFile, protectedDirectory, provider } = fixture();
    expect(() => new ServerCredentialProtection("relative-state", rootFile)).toThrow(LocalProtectionError);
    expect(() => new ServerCredentialProtection(state, "relative-root.key")).toThrow(LocalProtectionError);
    const foreign = statSync(rootFile, { bigint: true });
    foreign.uid += 1n;
    vi.mocked(fstatSync).mockReturnValueOnce(foreign);
    expect(await readOutcome(provider(), "missing")).toBe("unavailable");
    expect(existsSync(protectedDirectory)).toBe(false);
  });

  test("refuses a credential directory symlink and a writable state root", async () => {
    const { state, vault, rootFile, provider } = fixture();
    const modules = path.join(state, "module-credentials");
    const protection = provider();
    const key = randomBytes(32);
    try {
      symlinkSync(vault, modules);
      await expect(protection.create("entry", key)).rejects.toMatchObject(unavailable);
      expect(readdirSync(vault)).toEqual([]);
      expect(readdirSync(state)).toEqual(["module-credentials"]);
      unlinkSync(modules);

      chmodSync(state, 0o720);
      await expect(protection.create("entry", key)).rejects.toMatchObject(unavailable);
      expect(readdirSync(state)).toEqual([]);
      expect(existsSync(rootFile)).toBe(true);
    } finally {
      key.fill(0);
    }
  });

  test("protects existing material against wrong roots, changed ciphertext, and copied envelopes", async () => {
    const { state, rootFile, protectedDirectory, provider } = fixture();
    const protection = provider();
    const key = randomBytes(32);
    const keyId = "original";
    try {
      await protection.create(keyId, key);
      const original = entryPath(protectedDirectory, keyId);
      const originalBytes = readFileSync(original);
      const wrongRoot = path.join(state, "other-root.key");
      writeFileSync(wrongRoot, randomBytes(32), { flag: "wx", mode: 0o600 });
      const wrong = new ServerCredentialProtection(state, wrongRoot);
      expect(await readOutcome(wrong, keyId)).toBe("unavailable");
      await expect(wrong.remove(keyId)).rejects.toMatchObject(unavailable);
      await expect(wrong.create(keyId, key)).rejects.toMatchObject(unavailable);
      expect(readFileSync(original).equals(originalBytes)).toBe(true);

      const other = entryPath(protectedDirectory, "copy");
      copyFileSync(original, other);
      chmodSync(other, 0o600);
      expect(await readOutcome(protection, "copy")).toBe("unavailable");
      await expect(protection.remove("copy")).rejects.toMatchObject(unavailable);
      expect(readFileSync(other).equals(originalBytes)).toBe(true);

      chmodSync(original, 0o644);
      expect(await readOutcome(protection, keyId)).toBe("unavailable");
      await expect(protection.remove(keyId)).rejects.toMatchObject(unavailable);
      chmodSync(original, 0o600);
      const envelope = JSON.parse(originalBytes.toString("utf8")) as { ciphertext: string };
      const first = envelope.ciphertext.startsWith("A") ? "B" : "A";
      envelope.ciphertext = first + envelope.ciphertext.slice(1);
      const changed = Buffer.from(JSON.stringify(envelope));
      writeFileSync(original, changed);
      expect(await readOutcome(protection, keyId)).toBe("unavailable");
      await expect(protection.remove(keyId)).rejects.toMatchObject(unavailable);
      expect(readFileSync(original).equals(changed)).toBe(true);
      writeFileSync(original, originalBytes);
      expect(await matches(protection, keyId, key)).toBe(true);
      expect(existsSync(rootFile)).toBe(true);
    } finally {
      key.fill(0);
    }
  });

  test("persists and revokes a module credential through the existing host and Vault transaction", async () => {
    const { state, vault: vaultPath, rootFile, protectedDirectory, provider } = fixture();
    const rootBefore = readFileSync(rootFile);
    const target = { host: "fixture.invalid" };
    const value = randomBytes(24).toString("base64url");
    const otherValue = randomBytes(24).toString("base64url");
    const makeOwner = (vault: Vault, pluginId: string) => {
      const host = createModuleCredentialHost(vault, state, provider());
      if (!host) throw new Error("Test module credential host was unavailable");
      return new ModuleCredentials({
        ...host,
        vault,
        pluginId,
        definition: z.strictObject({ host: z.string() }),
        targets: ({ host }) => ({ password: host }),
      });
    };

    let vault = await Vault.open(vaultPath, { create: true });
    try {
      const first = makeOwner(vault, "test.first-module");
      const saved = await first.save({
        entityId: "endpoint",
        expectedRevision: null,
        definition: target,
        actions: [{ purpose: "password", action: "replace", value }],
      });
      const originalEntries = readdirSync(protectedDirectory);
      expect(saved.authState.password).toBe("configured");
      expect(originalEntries).toHaveLength(1);
      const other = makeOwner(vault, "test.other-module");
      await other.save({
        entityId: "endpoint",
        expectedRevision: null,
        definition: target,
        actions: [{ purpose: "password", action: "replace", value: otherValue }],
      });
      const otherEntry = readdirSync(protectedDirectory).find((name) => !originalEntries.includes(name));
      if (!otherEntry) throw new Error("Second module should have its own protected key");
      const otherFile = path.join(protectedDirectory, otherEntry);
      const otherBytes = readFileSync(otherFile);

      await vault.close();
      vault = await Vault.open(vaultPath);
      const reopened = makeOwner(vault, "test.first-module");
      expect(await reopened.use("endpoint", ["password"], async (_, keys) => keys.get("password") === value)).toBe(
        true,
      );
      const cleared = await reopened.save({
        entityId: "endpoint",
        expectedRevision: saved.revision,
        definition: target,
        actions: [{ purpose: "password", action: "clear" }],
      });
      expect(cleared.authState.password).toBe("unconfigured");
      expect(readdirSync(protectedDirectory)).toEqual([otherEntry]);
      expect(readFileSync(otherFile).equals(otherBytes) && readFileSync(rootFile).equals(rootBefore)).toBe(true);
      expect(
        await makeOwner(vault, "test.other-module").use(
          "endpoint",
          ["password"],
          async (_, keys) => keys.get("password") === otherValue,
        ),
      ).toBe(true);
    } finally {
      rootBefore.fill(0);
      await vault.close();
    }
  });
});
