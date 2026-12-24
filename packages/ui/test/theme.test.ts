import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { themesCss } from "../scripts/gen-themes.js";
import {
  APPEARANCE_CHANGED,
  AppearanceController,
  applyAppearance,
  normalizeAppearance,
  resolveMode,
  resolveMotionPreference,
} from "../src/theme.js";
import { contrast } from "../src/themes/color.js";
import {
  THEMES,
  THEME_IDS,
  ThemeDefinition,
  modeVars,
  resolveTheme,
  themeToCss,
  validateThemes,
  type ModeName,
  type ThemeOverride,
} from "../src/themes/index.js";

const styles = path.resolve(import.meta.dirname, "../src/styles");
const MODES: ModeName[] = ["light", "dark"];

test("共享字阶按 14px 基准缩放，页面、列表和辅助文字保留下限，编辑器独立", () => {
  const css = readFileSync(path.join(styles, "tokens.css"), "utf8");
  expect(css).toContain("--font-size: 14px;");
  expect(css).toContain("--fs-page: max(14px, calc(var(--font-size) * 15 / 14));");
  expect(css).toContain("--fs-list: max(12px, calc(var(--font-size) * 12 / 14));");
  expect(css).toContain("--fs-meta: max(11px, calc(var(--font-size) * 11 / 14));");
  for (const [role, size] of Object.entries({ "page-title": 13, section: 12, body: 13, mono: 12, editor: 16 })) {
    expect(css).toContain(`--fs-${role}: calc(var(--font-size) * ${size} / 14);`);
  }
});

describe("主题定义", () => {
  test("DS-03 schema 校验通过；THEME_IDS 与 THEMES 一一对应", () => {
    validateThemes();
    expect(Object.keys(THEMES).sort()).toEqual([...THEME_IDS].sort());
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id);
  });
  test("schema 拒绝不合法的颜色与缺项", () => {
    const bad = structuredClone(THEMES.claude);
    bad.modes.light.core.bg = "not-a-color";
    expect(ThemeDefinition.safeParse(bad).success).toBe(false);
    const missing = structuredClone(THEMES.claude) as unknown as { modes: { dark: { core: Record<string, unknown> } } };
    delete missing.modes.dark.core["accent"];
    expect(ThemeDefinition.safeParse(missing).success).toBe(false);
  });
});

/** 配对与最低对比度：design-system.md §5。 */
describe.each(THEME_IDS.flatMap((id) => MODES.map((mode) => [id, mode] as const)))(
  "DS-03 对比度 %s · %s",
  (id, mode) => {
    const v = modeVars(THEMES[id].modes[mode], mode);
    const on = (fg: string, bgs: string[], min: number) => {
      for (const bg of bgs) expect(contrast(v[fg]!, v[bg]!), `${fg} 在 ${bg} 上`).toBeGreaterThanOrEqual(min);
    };
    test("正文与次要文字", () => {
      on("text", ["bg", "panel", "sidebar", "elevated"], 7);
      on("muted", ["bg", "panel", "sidebar", "muted-bg"], 4.5);
      on("faint", ["bg", "panel", "sidebar", "muted-bg"], 4.5);
    });
    test("功能栏与主操作使用同一组 P7 配色", () => {
      const palette = {
        claude: { light: ["#f5f0e8", "#a9583e", "#ffffff"], dark: ["#241f1c", "#e9a184", "#1b1c1b"] },
        apple: { light: ["#edf2fa", "#0860cd", "#ffffff"], dark: ["#1b2230", "#75afff", "#15161a"] },
        notion: { light: ["#f4f2f8", "#6745a3", "#ffffff"], dark: ["#231f2b", "#c1a4f4", "#1b1a1e"] },
        vercel: { light: ["#f7f7f7", "#171717", "#ffffff"], dark: ["#161616", "#ededed", "#090909"] },
      };
      expect([v["rail-base"], v["accent-strong"], v["accent-fg"]]).toEqual(palette[id][mode]);
      on("muted", ["rail-base"], 4.5);
      on("accent-strong", ["rail-active", "rail-over"], 3);
      on("focus", ["rail-base", "rail-active", "elevated"], 3);
      on("rail-dot", ["rail-base"], 3);
      on("text", ["rail-active"], 4.5);
    });
    test("按钮、链接与强调文字", () => {
      on("accent-fg", ["accent-strong", "accent-hover", "accent-pressed"], 4.5);
      on("danger-fg", ["danger"], 4.5);
      on("link", ["bg", "panel"], 4.5);
      on("accent-text", ["bg", "panel", "accent-soft", "chrome"], 4.5);
    });
    test("焦点环实线与输入框边框可辨", () => {
      on("focus", ["bg", "panel"], 3);
      on("line-strong", ["panel"], 1.5);
    });
    test("状态与标签的文字色在各自底色上", () => {
      for (const name of ["success", "warning", "danger", "info", ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `tag-${n}`)])
        on(`${name}-text`, [`${name}-bg`], 4.5);
    });
  },
);

describe("生成与漂移（DS-04）", () => {
  test("提交的 themes.generated.css 与重新生成的一致", () => {
    expect(readFileSync(path.join(styles, "themes.generated.css"), "utf8")).toBe(themesCss());
  });
  test("主题不能覆盖中英文共用的界面字体，终端字符栅格独立", () => {
    const tokens = readFileSync(path.join(styles, "tokens.css"), "utf8");
    expect(tokens).toContain('--font-ui: "Noto Sans SC Variable", sans-serif;');
    expect(tokens).toContain("--terminal-font:");
    expect(themesCss()).not.toMatch(/--(?:font-(?:ui|mono|label|display)|terminal-font):/);
    // Keep the exact packaged font; register its compact manifest before first
    // render, with the same stylesheet reserved for the capability fallback.
    expect(readFileSync(path.join(styles, "index.css"), "utf8")).not.toContain(
      "@fontsource-variable/noto-sans-sc/wght.css",
    );
    expect(readFileSync(path.resolve(styles, "../fonts/noto-fallback.css"), "utf8")).toContain(
      '@import "@fontsource-variable/noto-sans-sc/wght.css" layer(base)',
    );
  });
  test("每套主题的每种模式都有 §4 列出的公开 token", () => {
    const css = themesCss();
    for (const id of THEME_IDS)
      for (const mode of MODES) {
        const block = css.split(`[data-theme="${id}"][data-mode="${mode}"] {`)[1]!.split("\n}")[0]!;
        for (const name of [
          "bg",
          "sidebar",
          "rail-base",
          "rail-active",
          "rail-over",
          "rail-dot",
          "accent-hover",
          "accent-pressed",
          "hover",
          "pressed",
          "hairline",
          "glint-strength",
          "glint-warm",
          "glint-cool",
          "chrome",
          "panel",
          "elevated",
          "muted-bg",
          "text",
          "muted",
          "faint",
          "line",
          "line-strong",
          "accent",
          "accent-strong",
          "accent-fg",
          "accent-text",
          "accent-soft",
          "link",
          "focus",
          "success-text",
          "danger-bg",
          "info",
          "tag-1",
          "tag-8-bg",
          "overlay-scrim",
          "term-bg",
          "term-ansi-15",
          "syntax-keyword",
          "diff-add-emph",
          "shadow-popover",
          "chrome-backdrop",
          "launch-backdrop",
        ])
          expect(block, `${id}/${mode} 缺少 --${name}`).toContain(`--${name}:`);
      }
  });
  test("兜底：没有 data-theme 时也有默认主题的完整 token，并跟随系统明暗", () => {
    const css = themesCss();
    expect(css).toContain(":root:not([data-theme]) {");
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s+:root:not\(\[data-theme\]\)/);
  });
  test("CSS 里没有 Pearl / SuliWorld / Soft 的残留", () => {
    expect(themesCss()).not.toMatch(/pearl|suliworld|data-theme="soft"/i);
  });
});

describe("DS-05 扩展：自定义主题只覆盖部分字段", () => {
  const fixture: ThemeOverride = {
    id: "fixture",
    name: "夹具",
    extends: "notion",
    modes: { light: { core: { accent: "#0d7a5f", accentStrong: "#0d7a5f", link: "#0d7a5f", focus: "#0d7a5f" } } },
  };
  test("只有 accent 相关颜色不同，其余与 notion 相同，且仍通过对比度门槛", () => {
    const resolved = resolveTheme(fixture, THEMES);
    expect(resolved.id).toBe("fixture");
    const base = modeVars(THEMES.notion.modes.light, "light");
    const custom = modeVars(resolved.modes.light, "light");
    const changed = Object.keys(base).filter((k) => base[k] !== custom[k]);
    expect(
      changed.every((k) =>
        /^(accent|rail-over|rail-active|link|focus|selection|syntax-keyword|syntax-function|term-cursor|term-selection|term-ansi-)/.test(
          k,
        ),
      ),
    ).toBe(true);
    expect(changed).toContain("accent");
    expect(contrast(custom["accent-fg"]!, custom["accent-strong"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(custom["accent-text"]!, custom["bg"]!)).toBeGreaterThanOrEqual(4.5);
    expect(modeVars(resolved.modes.dark, "dark")).toEqual(modeVars(THEMES.notion.modes.dark, "dark")); // 深色没改
    expect(themeToCss(fixture, THEMES)).toContain('[data-theme="fixture"][data-mode="light"]');
  });
  test("extends 的主题不存在 / 循环时报错", () => {
    expect(() => resolveTheme({ id: "x", name: "x", extends: "nope" }, THEMES)).toThrow(/不存在/);
  });
});

describe("外观应用", () => {
  test("非法值回退到默认主题与跟随系统", () => {
    expect(normalizeAppearance({ theme: "pearl", mode: "x", fontSize: 99, density: "tight" })).toMatchObject({
      theme: "claude",
      mode: "system",
      fontSize: 14,
      density: "default",
      motion: "system",
    });
    expect(
      normalizeAppearance({ theme: "vercel", mode: "dark", fontSize: 16, density: "compact", motion: "reduced" }),
    ).toMatchObject({ theme: "vercel", mode: "dark", fontSize: 16, density: "compact", motion: "reduced" });
  });
  test("system 按系统偏好解析", () => {
    expect(resolveMode("system", true)).toBe("dark");
    expect(resolveMode("system", false)).toBe("light");
    expect(resolveMode("light", true)).toBe("light");
  });
  test("applyAppearance 写 data-* 与 CSS 变量；navWidth 非法回退 220", () => {
    const attrs: Record<string, string> = {};
    const vars: Record<string, string> = {};
    const root = {
      dataset: attrs,
      style: { setProperty: (k: string, v: string) => (vars[k] = v) },
    } as unknown as HTMLElement;
    const appearance = normalizeAppearance({
      theme: "apple",
      mode: "system",
      fontSize: 15,
      navWidth: 999,
      density: "touch",
    });
    applyAppearance(root, appearance, true, resolveMotionPreference("system", false));
    expect(attrs).toMatchObject({
      theme: "apple",
      mode: "dark",
      motion: "full",
      motionPreference: "system",
      density: "touch",
    });
    expect(vars).toMatchObject({ "--font-size": "15px", "--sidebar-w": "220px" });
  });

  test("外观控制器即时同步系统减少动效、Vault 设置与 DOM", () => {
    const attrs: Record<string, string> = {};
    const root = { dataset: attrs, style: { setProperty() {} } } as unknown as HTMLElement;
    const color = Object.assign(new EventTarget(), { matches: false });
    const motion = Object.assign(new EventTarget(), { matches: false });
    const events = new EventTarget();
    const controller = new AppearanceController(root, {
      matchMedia: (query) =>
        (query === "(prefers-reduced-motion: reduce)" ? motion : color) as unknown as MediaQueryList,
      dispatchEvent: events.dispatchEvent.bind(events),
    });
    const observations: (string | boolean)[][] = [];
    events.addEventListener(APPEARANCE_CHANGED, () =>
      observations.push([attrs["motion"]!, controller.getMotionPolicy().reduced]),
    );

    controller.set({ motion: "system" });
    expect(attrs).toMatchObject({ motion: "full", motionPreference: "system" });
    controller.set({ motion: "standard" });
    expect(attrs).toMatchObject({ motion: "full", motionPreference: "standard" });
    expect(controller.getMotionPolicy().preference).toBe("full");

    motion.matches = true;
    motion.dispatchEvent(new Event("change"));
    expect(observations.at(-1)).toEqual(["reduced", true]);
    for (const preference of ["system", "standard", "reduced"] as const) {
      controller.set({ motion: preference });
      expect(attrs).toMatchObject({ motion: "reduced", motionPreference: preference });
      expect(observations.at(-1)).toEqual(["reduced", true]);
    }

    motion.matches = false;
    motion.dispatchEvent(new Event("change"));
    expect(observations.at(-1)).toEqual(["reduced", true]);
    controller.set({ motion: "system" });
    const policy = controller.getMotionPolicy();
    color.matches = true;
    color.dispatchEvent(new Event("change"));
    expect(attrs).toMatchObject({ mode: "dark", motion: "full", motionPreference: "system" });
    expect(observations.at(-1)).toEqual(["full", false]);
    expect(controller.getMotionPolicy()).toBe(policy);
  });
});
