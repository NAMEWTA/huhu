import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { electronEnvironment, root, stopVaultCore, testEnv } from "../e2e/helpers/launch.js";

/** 固定路径的 Vault（界面会显示 Vault 名称，随机目录名会让截图每次不同）。每次运行先清空重建。 */
export const FIXED_VAULT = path.join(tmpdir(), "huhu-visual", "固定库");

const HERDR = process.env["HUHU_HOMECLI_HC_BIN"] ?? "";

export async function openFixedApp(
  seed: (vault: string) => void,
  applicationRoot?: string,
): Promise<{ app: ElectronApplication; page: Page; vault: string; close(): Promise<void> }> {
  rmSync(path.dirname(FIXED_VAULT), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  mkdirSync(FIXED_VAULT, { recursive: true });
  seed(FIXED_VAULT);
  const env = {
    ...(applicationRoot ? testEnv() : process.env),
    HUHU_VAULT: FIXED_VAULT,
    ...(existsSync(HERDR) ? { HUHU_HOMECLI_HC_BIN: HERDR } : {}),
  };
  const app = await electron.launch({
    args: [
      applicationRoot ?? root,
      ...(applicationRoot ? [`--user-data-dir=${path.join(path.dirname(FIXED_VAULT), "profile")}`] : []),
      "--no-sandbox",
      "--disable-gpu",
      "--disable-lcd-text",
      "--font-render-hinting=none",
      "--force-color-profile=srgb",
      "--disable-gpu-rasterization",
    ],
    env: electronEnvironment(env),
  });
  const page = await app.firstWindow();
  return {
    app,
    page,
    vault: FIXED_VAULT,
    close: async () => {
      await app.close();
      if (applicationRoot) await stopVaultCore(FIXED_VAULT, env);
      rmSync(path.dirname(FIXED_VAULT), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    },
  };
}
