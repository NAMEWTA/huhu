import { chmodSync, existsSync, mkdirSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { ensureServerState } from "../src/server-state.js";
import { serverCredentialFixture } from "./fixtures/server-credentials.js";

describe.skipIf(process.platform !== "linux")("server runtime state", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("creates only the requested state directory, respecting CLI, environment and XDG precedence", () => {
    const { directory, vault, state } = serverCredentialFixture();
    using _directory = directory;
    const xdg = path.join(directory.path, "xdg");
    const selected = path.join(directory.path, "explicit", "state");
    vi.stubEnv("XDG_STATE_HOME", xdg);
    vi.stubEnv("HUHU_STATE_DIR", state);
    expect(ensureServerState(vault, selected)).toBe(selected);
    expect(existsSync(state)).toBe(false);
    expect(ensureServerState(vault)).toBe(state);
    expect(existsSync(xdg)).toBe(false);
    vi.stubEnv("HUHU_STATE_DIR", undefined);
    expect(ensureServerState(vault)).toBe(path.join(xdg, "huhu"));
    for (const location of [selected, state, path.join(xdg, "huhu")]) {
      expect(statSync(location).mode & 0o777).toBe(0o700);
      expect(readdirSync(location)).toEqual([]);
    }
    const marker = path.join(state, "device");
    writeFileSync(marker, "fixture");
    expect(ensureServerState(vault, state)).toBe(state);
    expect(existsSync(marker)).toBe(true);
  });

  test("rejects both the selected empty Vault and other existing Vaults before creating any directories", () => {
    const { directory, vault } = serverCredentialFixture();
    using _directory = directory;
    const other = path.join(directory.path, "other");
    mkdirSync(path.join(other, ".huhu"), { recursive: true });
    writeFileSync(path.join(other, ".huhu", "vault.json"), "{}");
    for (const root of [vault, other]) {
      const alias = root + "-link";
      symlinkSync(root, alias);
      for (const target of [root, alias]) {
        expect(() => ensureServerState(vault, target)).toThrow("Vault 外");
        expect(() => ensureServerState(vault, path.join(target, "device", "state"))).toThrow("Vault 外");
        expect(existsSync(path.join(root, "device"))).toBe(false);
      }
    }
  });

  test("refuses relative, shared writable and redirected state directories", () => {
    const { directory, vault, state } = serverCredentialFixture();
    using _directory = directory;
    expect(() => ensureServerState(vault, "relative")).toThrow("绝对路径");
    mkdirSync(state);
    chmodSync(state, 0o770);
    expect(() => ensureServerState(vault, state)).toThrow("当前用户");
    chmodSync(state, 0o700);
    const alias = state + "-link";
    symlinkSync(state, alias);
    expect(() => ensureServerState(vault, alias)).toThrow("当前用户");
    expect(readdirSync(state)).toEqual([]);
  });
});
