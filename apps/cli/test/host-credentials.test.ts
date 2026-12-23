import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ServerCredentialProtection } from "../../engine/src/server-credential-protection.js";
import { run } from "../src/main.js";

describe.skipIf(process.platform !== "linux")("huhu host init-credentials", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "huhu-credential-init-"));
    vi.stubEnv("XDG_STATE_HOME", path.join(root, "xdg"));
    vi.stubEnv("HUHU_CREDENTIAL_KEY_FILE", undefined);
    vi.stubEnv("HUHU_STATE_DIR", undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  async function init(...options: string[]) {
    const output: string[] = [];
    const errors: string[] = [];
    const code = await run(["host", "init-credentials", ...options], {
      out: (line) => output.push(line),
      err: (line) => errors.push(line),
    });
    return { code, output: output.join("\n"), errors: errors.join("\n") };
  }

  test("creates one private root in the selected state directory and opens it with the server provider", async () => {
    vi.stubEnv("HUHU_STATE_DIR", path.join(root, "environment"));
    const directory = path.join(root, "selected");
    const file = path.join(directory, "credential-root.key");
    const first = await init("--state-dir", directory);
    expect(first.code).toBe(0);
    expect(existsSync(path.join(root, "environment"))).toBe(false);
    expect(statSync(directory).mode & 0o777).toBe(0o700);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    const original = readFileSync(file);
    expect(original).toHaveLength(32);
    expect(first.output).not.toContain(original.toString("base64url"));
    const provider = new ServerCredentialProtection(directory, file);
    const wrapped = randomBytes(32);
    await provider.create("init-fixture", wrapped);
    await expect(new ServerCredentialProtection(directory, file).read("init-fixture")).resolves.toEqual(wrapped);
    const second = await init("--state-dir", directory);
    expect(second.code).toBeGreaterThan(0);
    expect(second.errors).toContain("已存在");
    expect(readFileSync(file)).toEqual(original);
  });

  test("uses the XDG default or the explicit mounted secret file", async () => {
    expect((await init()).code).toBe(0);
    expect(statSync(path.join(root, "xdg", "huhu", "credential-root.key")).size).toBe(32);
    const state = path.join(root, "private");
    const secret = path.join(root, "secret");
    vi.stubEnv("HUHU_STATE_DIR", state);
    vi.stubEnv("HUHU_CREDENTIAL_KEY_FILE", secret);
    expect((await init()).code).toBe(0);
    expect(statSync(secret).size).toBe(32);
    expect(existsSync(path.join(state, "credential-root.key"))).toBe(false);
    writeFileSync(secret, "already provisioned");
    expect((await init()).code).toBeGreaterThan(0);
    expect(readFileSync(secret, "utf8")).toBe("already provisioned");
  });

  test("rejects relative paths, shared writable state, and credentials inside a Vault", async () => {
    const vault = path.join(root, "vault");
    mkdirSync(path.join(vault, ".huhu"), { recursive: true });
    writeFileSync(path.join(vault, ".huhu", "vault.json"), "{}");
    const link = path.join(root, "alias");
    symlinkSync(vault, link);
    expect((await init("--state-dir", "relative")).errors).toContain("绝对路径");
    expect((await init("--state-dir", path.join(link, "credentials"))).errors).toContain("Vault 外");
    expect(existsSync(path.join(vault, "credentials"))).toBe(false);
    const state = path.join(root, "shared");
    mkdirSync(state);
    chmodSync(state, 0o777);
    expect((await init("--state-dir", state)).errors).toContain("当前用户");
    expect(existsSync(path.join(state, "credential-root.key"))).toBe(false);
    vi.stubEnv("HUHU_CREDENTIAL_KEY_FILE", path.join(link, "root.key"));
    expect((await init()).errors).toContain("Vault 外");
    expect(existsSync(path.join(vault, "root.key"))).toBe(false);
  });
});
