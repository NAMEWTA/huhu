import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { directoryInstance, resolveInVault, versionOf } from "@huhu/vault";
import { z } from "zod";
import type { AutoSyncConfig } from "./auto-sync.js";
import { hasUrlCredentials, httpTarget, isPlainSyncRemote, toolRemote } from "./remote-auth.js";

export const SyncConfigSchema = z.object({
  remote: z.string(),
  branch: z.string(),
  mode: z.enum(["off", "follow", "full"]),
  pullIntervalSec: z.number().int(),
  pushIntervalSec: z.number().int(),
  exclude: z.array(z.string()),
});
export const SyncConfigPatch = SyncConfigSchema.extend({
  remote: z.string().refine(isPlainSyncRemote, "远端地址无效或包含认证材料"),
})
  .partial()
  .strict();
export type SyncConfig = z.infer<typeof SyncConfigSchema>;
export type StoredSyncConfig = { config: SyncConfig; authReconfigurationRequired: boolean };
export const DEFAULT_SYNC: SyncConfig = {
  remote: "",
  branch: "main",
  mode: "off",
  pullIntervalSec: 30,
  pushIntervalSec: 60,
  exclude: [
    "/.huhu/knowledge/wiki/*/memories/",
    "/.huhu/knowledge/evidence/",
    "/.huhu/knowledge/wiki/*/MEMORY.md",
    "/.huhu/knowledge/skill-drafts/",
  ],
};

/** Owns only sync configuration, persistent revision and plan overlay.
 * Authorization, serialized updates, credentials and network remain with VaultSync. */
export class SyncConfigStore {
  constructor(
    private readonly root: string,
    private readonly planConfig?: () => AutoSyncConfig,
  ) {}

  private cfgFile(): string {
    return resolveInVault(this.root, ".huhu/sync/config.json");
  }

  readStoredConfig(): StoredSyncConfig {
    try {
      const raw = JSON.parse(readFileSync(this.cfgFile(), "utf8")) as Partial<SyncConfig> & {
        credential?: unknown;
        authReconfigurationRequired?: unknown;
      };
      const c = { ...DEFAULT_SYNC, ...raw };
      // 手改文件写出的非法间隔回退默认值，避免调度器拿到 NaN
      for (const k of ["pullIntervalSec", "pushIntervalSec"] as const)
        if (!Number.isInteger(c[k]) || c[k] < 30 || c[k] > 3600) c[k] = DEFAULT_SYNC[k];
      const config = SyncConfigSchema.parse(c);
      // 旧字段只用来判断是否需要补配，任何值都不进入能力输出或网络路径。
      const authReconfigurationRequired =
        c.authReconfigurationRequired === true || (typeof c.credential === "string" && c.credential.trim().length > 0);
      return { config, authReconfigurationRequired };
    } catch {
      return { config: { ...DEFAULT_SYNC }, authReconfigurationRequired: false };
    }
  }

  readConfig(): StoredSyncConfig {
    const stored = this.readStoredConfig();
    return { ...stored, config: { ...stored.config, ...this.planConfig?.() } };
  }

  remote(): string {
    return this.readStoredConfig().config.remote;
  }

  config(): SyncConfig {
    return this.readConfig().config;
  }

  toolConfig() {
    const stored = this.readConfig();
    const config = stored.config;
    let remote = "";
    try {
      remote = toolRemote(config.remote);
    } catch {
      // Legacy settings may contain inline secrets or unsupported transports.
    }
    return { ...config, remote, revision: this.configRevision(stored) };
  }

  configRevision(stored: StoredSyncConfig): string {
    const vault = directoryInstance(this.root) ?? this.root;
    return versionOf(Buffer.from(JSON.stringify([vault, stored])));
  }

  prepareConfig(patch: z.input<typeof SyncConfigPatch>) {
    const { config: previous, authReconfigurationRequired } = this.readConfig();
    const next = { ...previous, ...patch } as SyncConfig;
    if (!["off", "follow", "full"].includes(next.mode)) throw errors.invalidInput("同步模式无效");
    if (next.remote && /^\s|\s$|[\0\n]/.test(next.remote)) throw errors.invalidInput("远端地址无效");
    if (next.remote.startsWith("-")) throw errors.invalidInput("远端地址不能以 - 开头");
    // 凭据不能写进远端地址（配置文件、日志、错误信息都会带出来）：https://user:token@host 之类一律拒绝
    // （http/https 的 userinfo 即便只有一段也多半是令牌，如 https://ghp_xxx@github.com/…；ssh://git@host 这类用户名是正常写法）
    if (hasUrlCredentials(next.remote)) throw errors.invalidInput("远端地址不能包含用户名密码或令牌");
    next.remote = httpTarget(next.remote) ?? next.remote;
    for (const k of ["pullIntervalSec", "pushIntervalSec"] as const) {
      const v = next[k];
      if (!Number.isInteger(v) || v < 30 || v > 3600) throw errors.invalidInput("同步间隔需要在 30–3600 秒之间");
    }
    if (!/^[A-Za-z0-9._/-]+$/.test(next.branch) || next.branch.startsWith("-")) throw errors.invalidInput("分支名无效");
    const config = SyncConfigSchema.parse(next);
    const sameTarget =
      config.remote === previous.remote ||
      (isPlainSyncRemote(previous.remote) && config.remote === httpTarget(previous.remote));
    const domain = this.planConfig ? { remote: config.remote, branch: config.branch, exclude: config.exclude } : config;
    const stored =
      authReconfigurationRequired && sameTarget && httpTarget(config.remote)
        ? { ...domain, authReconfigurationRequired: true }
        : domain;
    return { config, stored };
  }

  saveConfig(stored: object): void {
    const configFile = this.cfgFile();
    mkdirSync(path.dirname(configFile), { recursive: true });
    const temporary = `${configFile}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(stored, null, 2), { flag: "wx" });
      renameSync(temporary, configFile);
    } finally {
      rmSync(temporary, { force: true });
    }
  }
}
