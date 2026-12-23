import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ServerCredentialProtection } from "../../src/server-credential-protection.js";

export function serverCredentialFixture() {
  const directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-server-credentials-"));
  const state = path.join(directory.path, "state");
  const vault = path.join(directory.path, "vault");
  const rootFile = path.join(directory.path, "provided-root.key");
  const protectedDirectory = path.join(state, "module-credentials", "protected");
  try {
    mkdirSync(state, { mode: 0o700 });
    mkdirSync(vault, { mode: 0o700 });
    const rootKey = randomBytes(32);
    try {
      writeFileSync(rootFile, rootKey, { flag: "wx", mode: 0o600 });
    } finally {
      rootKey.fill(0);
    }
    return {
      directory,
      state,
      vault,
      rootFile,
      protectedDirectory,
      provider: () => new ServerCredentialProtection(state, rootFile),
    };
  } catch (error) {
    directory.remove();
    throw error;
  }
}
