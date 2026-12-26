import { runInNewContext } from "node:vm";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { firstPaintScript } from "../../../scripts/renderer-first-paint.js";
import { normalizeAppearance, applyAppearance, resolveMotionPreference } from "@huhu/ui";

const root = resolve(import.meta.dirname, "../../..");
const surface = () => {
  const dataset: Record<string, string> = {};
  const vars: Record<string, string> = {};
  const element = {
    dataset,
    style: {
      setProperty(key: string, value: string) {
        vars[key] = value;
      },
    },
  } as unknown as HTMLElement;
  return { dataset, vars, element };
};
test.each([
  {
    cache: JSON.stringify({
      theme: "vercel",
      mode: "system",
      motion: "standard",
      density: "touch",
      fontSize: 17,
      navWidth: 270,
    }),
    dark: true,
    reduced: true,
  },
  {
    cache: JSON.stringify({ theme: "obsolete", mode: "wrong", density: "invalid", fontSize: 99 }),
    dark: false,
    reduced: false,
  },
  { cache: "not valid JSON", dark: true, reduced: false },
  { cache: undefined, dark: false, reduced: true },
])("external classic first-paint applies the same runtime rules: %o", async ({ cache, dark, reduced }) => {
  const expected = surface();
  let appearance = normalizeAppearance({});
  try {
    if (cache) appearance = normalizeAppearance(JSON.parse(cache));
  } catch {
    /* default */
  }
  applyAppearance(
    expected.element,
    appearance,
    dark,
    resolveMotionPreference(appearance.motion === "standard" ? "full" : appearance.motion, reduced),
  );
  const actual = surface();
  const script = await firstPaintScript(root);
  runInNewContext(script, {
    document: { documentElement: actual.element },
    window: {
      matchMedia(query: string) {
        return { matches: query.includes("color-scheme") ? dark : reduced };
      },
      get localStorage() {
        if (cache === undefined) throw new Error("storage unavailable");
        return { getItem: () => cache };
      },
    },
  });
  expect(actual.dataset).toEqual(expected.dataset);
  expect(actual.vars).toEqual(expected.vars);
});
