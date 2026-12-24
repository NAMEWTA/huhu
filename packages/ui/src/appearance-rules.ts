const CACHE_KEY = "huhu.appearance";
const MODES = ["light", "dark", "system"] as const;
export type Mode = (typeof MODES)[number];
export type Motion = "system" | "standard" | "reduced";
export type MotionPreference = "system" | "reduced" | "full";

export interface MotionPolicy {
  preference: MotionPreference;
  systemReduced: boolean;
  reduced: boolean;
}

export interface Appearance<Theme extends string = string, Density extends string = string> {
  theme: Theme;
  mode: Mode;
  motion: Motion;
  fontSize: number;
  density: Density;
  /** 导航栏宽度（176–300）。 */
  navWidth: number;
}

export type Raw = Partial<Record<keyof Appearance, unknown>>;

export function createAppearanceRules<Theme extends string, Density extends string>(config: {
  themes: readonly Theme[];
  defaultTheme: Theme;
  densities: readonly Density[];
  defaultDensity: Density;
}) {
  type ResolvedAppearance = Appearance<Theme, Density>;

  /** 非法值回退到默认主题（Claude）与跟随系统；旧值（例如已删除的主题 id）同样按非法处理，不做迁移。 */
  function normalizeAppearance(a: Raw): ResolvedAppearance {
    return {
      theme: config.themes.includes(a.theme as Theme) ? (a.theme as Theme) : config.defaultTheme,
      mode: MODES.includes(a.mode as Mode) ? (a.mode as Mode) : "system",
      motion: a.motion === "standard" || a.motion === "reduced" ? a.motion : "system",
      fontSize: typeof a.fontSize === "number" && a.fontSize >= 12 && a.fontSize <= 18 ? Math.round(a.fontSize) : 14,
      density: config.densities.find((density) => density === a.density) ?? config.defaultDensity,
      navWidth: typeof a.navWidth === "number" && a.navWidth >= 176 && a.navWidth <= 300 ? Math.round(a.navWidth) : 220,
    };
  }

  /** mode=system 时解析为 light/dark。 */
  function resolveMode(mode: Mode, prefersDark: boolean): "light" | "dark" {
    return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
  }

  function resolveMotionPreference(preference: MotionPreference, systemReduced: boolean): MotionPolicy {
    return { preference, systemReduced, reduced: systemReduced || preference === "reduced" };
  }

  function motionForSetting(motion: Motion, systemReduced: boolean): MotionPolicy {
    return resolveMotionPreference(motion === "standard" ? "full" : motion, systemReduced);
  }

  function applyAppearance(
    root: HTMLElement,
    appearance: ResolvedAppearance,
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

  // Storage access, including a denied localStorage getter, stays inside the catch.
  function readCachedAppearance(read: () => string | null): ResolvedAppearance | null {
    try {
      const raw = read();
      if (!raw) return null;
      const value: unknown = JSON.parse(raw);
      return value && typeof value === "object" ? normalizeAppearance(value as Raw) : null;
    } catch {
      return null;
    }
  }
  function initialAppearance(root: HTMLElement, win: Pick<Window, "matchMedia" | "localStorage">): void {
    const appearance = readCachedAppearance(() => win.localStorage.getItem(CACHE_KEY)) ?? normalizeAppearance({});
    applyAppearance(
      root,
      appearance,
      win.matchMedia?.("(prefers-color-scheme: dark)")?.matches === true,
      motionForSetting(appearance.motion, win.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true),
    );
  }
  return {
    cacheKey: CACHE_KEY,
    MODES,
    normalizeAppearance,
    resolveMode,
    resolveMotionPreference,
    motionForSetting,
    applyAppearance,
    readCachedAppearance,
    initialAppearance,
  };
}
