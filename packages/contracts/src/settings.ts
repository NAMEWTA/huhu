import { z } from "zod";

/** 内置主题 id（设置、界面与主题定义共用这一份；新增内置主题时先在这里加一项）。 */
export const THEME_IDS = ["claude", "apple", "notion", "vercel"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export const DEFAULT_THEME: ThemeId = "claude";
export const APPEARANCE_DENSITIES = ["default", "compact", "touch"] as const;
export type AppearanceDensity = (typeof APPEARANCE_DENSITIES)[number];
export const DEFAULT_DENSITY: AppearanceDensity = "default";

export const MAIL_PANE_WIDTHS = {
  accountWidth: { min: 220, max: 440, default: 260 },
  contactWidth: { min: 160, max: 360, default: 336 },
} as const;
const mailDefaults = {
  accountWidth: MAIL_PANE_WIDTHS.accountWidth.default,
  contactWidth: MAIL_PANE_WIDTHS.contactWidth.default,
};

/** `.huhu/settings.json`（data-model.md §6）。读取时缺省补全，非法值回退默认。 */
export const SettingsSchema = z.object({
  appearance: z
    .object({
      theme: z.enum(THEME_IDS).catch(DEFAULT_THEME),
      mode: z.enum(["light", "dark", "system"]).catch("system"),
      fontSize: z.number().int().min(12).max(18).catch(14),
      density: z.enum(APPEARANCE_DENSITIES).catch(DEFAULT_DENSITY),
      motion: z.enum(["system", "standard", "reduced"]).catch("system"),
      navWidth: z.number().int().min(176).max(300).catch(220),
    })
    .catch({
      theme: DEFAULT_THEME,
      mode: "system",
      fontSize: 14,
      density: DEFAULT_DENSITY,
      motion: "system",
      navWidth: 220,
    }),
  editor: z
    .object({
      fontSize: z.number().int().min(14).max(20).catch(16),
      lineHeight: z.number().min(1.4).max(2).catch(1.8),
      autosave: z.boolean().catch(true),
      lineNumbers: z.boolean().catch(true),
      spellcheck: z.boolean().catch(false),
      linkPreviews: z.boolean().catch(false),
      knowledgeLocale: z.enum(["zh-Hans", "en"]).catch("zh-Hans"),
      readableWidth: z.enum(["680", "760", "880", "full"]).catch("full"),
    })
    .catch({
      fontSize: 16,
      lineHeight: 1.8,
      autosave: true,
      lineNumbers: true,
      spellcheck: false,
      linkPreviews: false,
      knowledgeLocale: "zh-Hans",
      readableWidth: "full",
    }),
  dateTime: z
    .object({
      zone: z
        .string()
        .refine((z) => {
          if (/^[+-]/.test(z)) return false;
          try {
            new Intl.DateTimeFormat("en-US", { timeZone: z });
            return true;
          } catch {
            return false;
          }
        })
        .catch(Intl.DateTimeFormat().resolvedOptions().timeZone),
      weekStartsOn: z.union([z.literal(0), z.literal(1)]).catch(1),
    })
    .catch({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, weekStartsOn: 1 }),
  shortcuts: z.record(z.string(), z.string()).catch({}),
  storage: z.object({ promptBackupBeforeClose: z.boolean().catch(false) }).catch({ promptBackupBeforeClose: false }),
  mail: z
    .object({
      accountWidth: z
        .int()
        .min(MAIL_PANE_WIDTHS.accountWidth.min)
        .max(MAIL_PANE_WIDTHS.accountWidth.max)
        .catch(mailDefaults.accountWidth),
      contactWidth: z
        .int()
        .min(MAIL_PANE_WIDTHS.contactWidth.min)
        .max(MAIL_PANE_WIDTHS.contactWidth.max)
        .catch(mailDefaults.contactWidth),
    })
    .catch(mailDefaults),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** 深度合并补丁，再整体校验；校验失败的字段回退默认。 */
export function mergeSettings(current: Settings, patch: unknown): Settings {
  const merge = (a: unknown, b: unknown): unknown => {
    if (b && typeof b === "object" && !Array.isArray(b) && a && typeof a === "object") {
      const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
      for (const [k, v] of Object.entries(b)) out[k] = merge(out[k], v);
      return out;
    }
    return b;
  };
  return SettingsSchema.parse(merge(current, patch));
}
