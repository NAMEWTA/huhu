import { readFileSync } from "node:fs";
import postcss from "postcss";
import { afterEach, expect, test, vi } from "vitest";
import { MOTION_TOKENS, springEasing } from "../src/components/motion.js";

afterEach(() => vi.unstubAllGlobals());

test("CSS and WAAPI share the signed timings and spring curves", () => {
  const css = postcss.parse(readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8"));
  const normalize = (value: string) =>
    value
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\(\s*/g, "(")
      .replace(/\s*\)/g, ")")
      .replace(/\s*,\s*/g, ", ");
  expect([MOTION_TOKENS.enter, MOTION_TOKENS.exit, MOTION_TOKENS.reducedFade]).toEqual([180, 140, 80]);
  for (const [name, value] of Object.entries(MOTION_TOKENS)) {
    if (name === "maximumStaggerItems") continue;
    const kebab = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const property = typeof value === "number" ? `motion-${kebab}` : kebab;
    const expected = typeof value === "number" ? `${value}ms` : value;
    const values: string[] = [];
    css.walkDecls(`--${property}`, (decl) => {
      values.push(normalize(decl.value));
    });
    expect(values, property).toContain(normalize(expected));
  }
});

test("WAAPI chooses the shared cubic-bezier when linear() lacks browser support", () => {
  vi.stubGlobal("CSS", { supports: () => false });
  expect(springEasing("smooth")).toBe(MOTION_TOKENS.easeOut);
  vi.stubGlobal("CSS", { supports: () => true });
  expect(springEasing("smooth")).toBe(MOTION_TOKENS.easeSpringSmooth);
});
