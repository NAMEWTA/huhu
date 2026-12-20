/** 运行 pnpm gen:themes 生成内置主题，漂移测试比较提交的产物。 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_THEME, THEMES, allThemesCss, validateThemes } from "../src/themes/index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const styles = path.join(root, "src/styles");

export function themesCss(): string {
  validateThemes();
  return allThemesCss(THEMES, DEFAULT_THEME);
}

export function writeGenerated(): void {
  writeFileSync(path.join(styles, "themes.generated.css"), themesCss());
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writeGenerated();
