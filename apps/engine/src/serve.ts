import path from "node:path";
import { realpathSync } from "node:fs";
import type { PublicHostConfig } from "@huhu/contracts";
import { runEngine } from "./run-engine.js";
import { ServerCredentialProtection } from "./server-credential-protection.js";

export interface ServeOptions {
  vaultPath: string;
  stateDir?: string;
  overrides?: Partial<PublicHostConfig>;
}

interface ForegroundReady {
  type: "ready";
  pid: number;
  vaultId: string;
  addresses: string[];
}

/** The foreground command owns the Vault lock and both listeners for its entire process lifetime. */
export async function serve(options: ServeOptions, ready: (status: ForegroundReady) => void): Promise<void> {
  const vaultPath = realpathSync.native(options.vaultPath);
  const { stateRoot, protection } = ServerCredentialProtection.open(options.stateDir, vaultPath);
  await runEngine({
    vaultPath,
    create: true,
    mode: "resident",
    moduleCredentialRoot: stateRoot,
    moduleCredentialProtection: protection,
    webAssetsDir: process.env["HUHU_WEB_ASSETS_DIR"] || path.resolve(import.meta.dirname, "../../web/out/standalone"),
    publicHost: { mode: "required", ...(options.overrides && { overrides: options.overrides }) },
    onReady(engine) {
      const status = engine.publicHost.status();
      if (status.state !== "running") throw new Error("公开 Host 尚未就绪");
      const addresses = [
        ...new Set([...(status.publicOrigin ? [status.publicOrigin] : []), ...status.addresses.map(({ url }) => url)]),
      ];
      ready({ type: "ready", pid: process.pid, vaultId: engine.vault.id, addresses });
    },
  });
}
