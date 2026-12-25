import { lstatSync } from "node:fs";
import { errors, PluginManifestSchema, type PluginSelection } from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";

export const PLUGIN_PREFERENCES_FILE = ".huhu/plugins.json";

export const PluginPreferencesFileSchema = z.strictObject({
  formatVersion: z.literal(1),
  revision: z.int().nonnegative(),
  overrides: z.record(PluginManifestSchema.shape.id, z.strictObject({ enabled: z.boolean() })),
});

export interface PluginPreferencesStatus {
  state: "ready" | "missing" | "unrecognized";
  revision: number;
}

type Snapshot = {
  status: PluginPreferencesStatus;
  overrides: z.infer<typeof PluginPreferencesFileSchema>["overrides"];
  /** null 表示文件缺失，undefined 表示无法取得安全的写入基准。 */
  version: string | null | undefined;
};

function emptyPreferences(state: "missing" | "unrecognized", version: Snapshot["version"]): Snapshot {
  return { status: { state, revision: 0 }, overrides: {}, version };
}

/** 当前 Vault 的显式插件启停选择。 */
export class PluginPreferences {
  private cached?: { stamp: string; digest: string; snapshot: Snapshot };
  private pending: Promise<unknown> = Promise.resolve();

  constructor(private readonly files: VaultFiles) {}

  status(): PluginPreferencesStatus {
    return { ...this.read(true).status };
  }

  private display?: Snapshot;

  /** plugins.list 同步列出所有插件时只读一次文件。快照不跨异步边界。 */
  forDisplay<T>(list: () => T): T {
    this.display = this.read(true);
    try {
      return list();
    } finally {
      delete this.display;
    }
  }

  selection(id: string): PluginSelection {
    const { overrides } = this.display ?? this.read();
    const override = Object.hasOwn(overrides, id) ? overrides[id] : undefined;
    return override ? { source: "user", enabled: override.enabled } : { source: "default" };
  }

  /** 一个批次提交一次。null 表示移除该插件的覆盖。 */
  update(changes: ReadonlyMap<string, boolean | null>): Promise<{ revision: number }> {
    const patch = new Map(changes);
    const save = this.pending.then(async () => {
      this.files.assertWritable();
      const { status, overrides, version } = this.read();
      if (patch.size === 0) return { revision: status.revision };
      if (version === undefined) throw errors.invalidInput("无法读取插件偏好文件，无法校验写入版本");
      if (status.revision === Number.MAX_SAFE_INTEGER) throw errors.invalidInput("插件偏好版本已达上限");

      const next = new Map(Object.entries(overrides));
      for (const [id, enabled] of patch) {
        if (enabled === null) next.delete(id);
        else next.set(id, { enabled });
      }
      const revision = status.revision + 1;
      const document = PluginPreferencesFileSchema.safeParse({
        formatVersion: 1,
        revision,
        overrides: Object.fromEntries(next),
      });
      if (!document.success) throw errors.invalidInput("插件偏好格式无效", document.error.issues);

      delete this.cached;
      await this.write(Buffer.from(JSON.stringify(document.data, null, 2) + "\n"), version);
      return { revision };
    });
    this.pending = save.catch(() => undefined);
    return save;
  }

  private entry() {
    return lstatSync(this.files.abs(PLUGIN_PREFERENCES_FILE), { bigint: true, throwIfNoEntry: false });
  }

  private read(displayOnly = false): Snapshot {
    let stamp: string;
    let saved: { bytes: Buffer; version: string; sha256: string } | null;
    try {
      const entry = this.entry();
      if (!entry) return emptyPreferences("missing", null);
      if (!entry.isFile()) return emptyPreferences("unrecognized", undefined);
      stamp = [entry.dev, entry.ino, entry.size, entry.mtimeNs, entry.ctimeNs].join("/");
      if (displayOnly && this.cached?.stamp === stamp) return this.cached.snapshot;
      saved = this.files.read(PLUGIN_PREFERENCES_FILE, "sha256");
    } catch {
      return emptyPreferences("unrecognized", undefined);
    }
    if (!saved) return emptyPreferences("unrecognized", undefined);

    // selection 也参与启停选择，不能凭 stat 沿用。VaultFiles 已对刚读取的字节计算内容版本。
    if (this.cached?.digest === saved.sha256) {
      this.cached.stamp = stamp;
      return this.cached.snapshot;
    }
    try {
      const { revision, overrides } = PluginPreferencesFileSchema.parse(
        JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(saved.bytes)),
      );
      this.cached = {
        stamp,
        digest: saved.sha256,
        snapshot: { status: { state: "ready", revision }, overrides, version: saved.version },
      };
      return this.cached.snapshot;
    } catch {
      return emptyPreferences("unrecognized", saved.version);
    }
  }

  private async write(bytes: Buffer, expectedVersion: string | null): Promise<void> {
    try {
      await this.files.write(PLUGIN_PREFERENCES_FILE, bytes, {
        expectedVersion,
        beforeCommit: () => {
          const target = this.entry();
          if (target && !target.isFile()) throw errors.versionConflict("");
        },
      });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (
        (expectedVersion === null && code === "NAME_CONFLICT") ||
        (expectedVersion !== null && (code === "NOT_FOUND" || code === "ENOENT"))
      ) {
        throw errors.versionConflict(this.read().version ?? "");
      }
      throw error;
    }
  }
}
