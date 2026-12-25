import {
  APPEARANCE_DENSITIES,
  DEFAULT_DENSITY,
  DEFAULT_THEME,
  THEME_IDS,
  type AppearanceDensity,
  type ThemeId,
} from "@huhu/contracts";
import {
  createAppearanceRules,
  type Appearance as RuleAppearance,
  type Raw,
  type MotionPolicy,
} from "./appearance-rules.js";
export type { Mode, Motion, MotionPreference, MotionPolicy } from "./appearance-rules.js";
export type Appearance = RuleAppearance<ThemeId, AppearanceDensity>;
const rules = createAppearanceRules({
  themes: THEME_IDS,
  defaultTheme: DEFAULT_THEME,
  densities: APPEARANCE_DENSITIES,
  defaultDensity: DEFAULT_DENSITY,
});
export const { MODES, normalizeAppearance, resolveMode, resolveMotionPreference, applyAppearance } = rules;
const { motionForSetting } = rules;

/** 外观应用后派发：终端、Mermaid 等不能只靠 CSS 变量的部分订阅它来更新。 */
export const APPEARANCE_CHANGED = "huhu:appearance-changed";
const CACHE_KEY = rules.cacheKey;

/** 首帧缓存：启动页没有 Vault，读不到设置，只在这里显示最近一次应用的外观；真值仍是 Vault 的 .huhu/settings.json。 */
export function readCachedAppearance(): Appearance | null {
  return rules.readCachedAppearance(() => localStorage.getItem(CACHE_KEY));
}

/**
 * 外观状态的唯一所有者：所有地方（启动、设置页、顶栏明暗切换）都经过它；
 * CSS 和 React 共用当前动效策略，系统设置变化即时应用。
 */
export class AppearanceController {
  private current: Appearance;
  private vaultConnection: object | undefined;
  private motionPolicy: MotionPolicy;
  private readonly colorMedia: MediaQueryList | null;
  private readonly motionMedia: MediaQueryList | null;
  constructor(
    private readonly root: HTMLElement = document.documentElement,
    private readonly win: Pick<Window, "matchMedia" | "dispatchEvent"> = window,
  ) {
    this.colorMedia = win.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
    this.motionMedia = win.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
    this.current = readCachedAppearance() ?? normalizeAppearance({});
    this.motionPolicy = motionForSetting(this.current.motion, this.motionMedia?.matches === true);
    this.colorMedia?.addEventListener("change", () => this.current.mode === "system" && this.apply());
    this.motionMedia?.addEventListener("change", () => this.apply());
  }
  private apply(): void {
    const motion = motionForSetting(this.current.motion, this.motionMedia?.matches === true);
    if (this.motionPolicy.preference !== motion.preference || this.motionPolicy.systemReduced !== motion.systemReduced)
      this.motionPolicy = motion;
    applyAppearance(this.root, this.current, this.colorMedia?.matches === true, this.motionPolicy);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.current));
    } catch {
      /* 缓存只用于首帧，存不了就算了 */
    }
    this.win.dispatchEvent(new CustomEvent(APPEARANCE_CHANGED, { detail: this.current }));
  }
  /** 按当前状态（首帧缓存或默认值）重新应用一次：应用启动时调用，避免首帧没有主题。 */
  refresh(): void {
    this.apply();
  }
  /** 应用一份外观（设置页保存后、读到 Vault 设置后调用）。 */
  set(a: Raw): void {
    this.current = normalizeAppearance(a);
    this.apply();
  }
  /** 设置页离开后仍可接收保存回执，直到所属 Vault 连接失效。 */
  bindVault(connection: object): () => void {
    this.vaultConnection = connection;
    return () => {
      if (this.vaultConnection === connection) this.vaultConnection = undefined;
    };
  }
  setForVault(connection: object, a: Raw): void {
    if (this.vaultConnection === connection) this.set(a);
  }
  get(): Appearance {
    return this.current;
  }
  getResolvedMode(): "light" | "dark" {
    return resolveMode(this.current.mode, this.colorMedia?.matches === true);
  }
  getMotionPolicy(): MotionPolicy {
    return this.motionPolicy;
  }
}

let controller: AppearanceController | null = null;
export const appearanceController = (): AppearanceController => (controller ??= new AppearanceController());
