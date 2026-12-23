import { APPEARANCE_DENSITIES, DEFAULT_DENSITY, type AppearanceDensity } from "@huhu/contracts";
import { DEFAULT_THEME, THEME_IDS, type ThemeId } from "./themes/schema.js";

export const MODES = ["light", "dark", "system"] as const;
export type Mode = (typeof MODES)[number];
export type Motion = "system" | "standard" | "reduced";
export type MotionPreference = "system" | "reduced" | "full";

export interface MotionPolicy {
  preference: MotionPreference;
  systemReduced: boolean;
  reduced: boolean;
}

export interface Appearance {
  theme: ThemeId;
  mode: Mode;
  motion: Motion;
  fontSize: number;
  density: AppearanceDensity;
  /** 导航栏宽度（176–300）。 */
  navWidth: number;
}

type Raw = Partial<Record<keyof Appearance, unknown>>;

/** 非法值回退到默认主题（Claude）与跟随系统；旧值（例如已删除的主题 id）同样按非法处理，不做迁移。 */
export function normalizeAppearance(a: Raw): Appearance {
  return {
    theme: THEME_IDS.includes(a.theme as ThemeId) ? (a.theme as ThemeId) : DEFAULT_THEME,
    mode: MODES.includes(a.mode as Mode) ? (a.mode as Mode) : "system",
    motion: a.motion === "standard" || a.motion === "reduced" ? a.motion : "system",
    fontSize: typeof a.fontSize === "number" && a.fontSize >= 12 && a.fontSize <= 18 ? Math.round(a.fontSize) : 14,
    density: APPEARANCE_DENSITIES.find((density) => density === a.density) ?? DEFAULT_DENSITY,
    navWidth: typeof a.navWidth === "number" && a.navWidth >= 176 && a.navWidth <= 300 ? Math.round(a.navWidth) : 220,
  };
}

/** mode=system 时解析为 light/dark。 */
export function resolveMode(mode: Mode, prefersDark: boolean): "light" | "dark" {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}

export function resolveMotionPreference(preference: MotionPreference, systemReduced: boolean): MotionPolicy {
  return { preference, systemReduced, reduced: systemReduced || preference === "reduced" };
}

function motionForSetting(motion: Motion, systemReduced: boolean): MotionPolicy {
  return resolveMotionPreference(motion === "standard" ? "full" : motion, systemReduced);
}

export function applyAppearance(
  root: HTMLElement,
  appearance: Appearance,
  prefersDark: boolean,
  motion: MotionPolicy,
): void {
  root.dataset["theme"] = appearance.theme;
  root.dataset["mode"] = resolveMode(appearance.mode, prefersDark);
  root.dataset["motion"] = motion.reduced ? "reduced" : "full";
  root.dataset["motionPreference"] = appearance.motion;
  root.dataset["density"] = appearance.density;
  root.style.setProperty("--font-size", `${appearance.fontSize}px`);
  root.style.setProperty("--sidebar-w", `${appearance.navWidth}px`);
}

/** 外观应用后派发：终端、Mermaid 等不能只靠 CSS 变量的部分订阅它来更新。 */
export const APPEARANCE_CHANGED = "huhu:appearance-changed";
const CACHE_KEY = "huhu.appearance";

/** 首帧缓存：启动页没有 Vault，读不到设置，只在这里显示最近一次应用的外观；真值仍是 Vault 的 .huhu/settings.json。 */
export function readCachedAppearance(): Appearance | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? normalizeAppearance(JSON.parse(raw) as Raw) : null;
  } catch {
    return null;
  }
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
