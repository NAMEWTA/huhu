import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export function serverCredentialFixture() {
  const directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-server-credentials-"));
  const vault = path.join(directory.path, "vault");
  try {
    mkdirSync(vault, { mode: 0o700 });
    return {
      directory,
      state: path.join(directory.path, "state"),
      vault,
      keyDirectory: path.join(vault, ".huhu", "module-credential-keys"),
    };
  } catch (error) {
    directory.remove();
    throw error;
  }
}
