// Prepare a sibling copy of the recorded Playwright probe so its relative imports
// and trace categories stay identical. Running the experiment is a separate step.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

async function configureSpanSelectors(suppress) {
  const selectors = [
    ".shell-recent-note > div:last-child > span",
    ".shell-recent-note > div:last-child > span:last-child",
    ".notes-document-status .row:last-child > span",
  ];
  const found = new Set();
  function visit(rules) {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && selectors.includes(rule.selectorText)) {
        const selector = rule.selectorText;
        if (document.querySelector(selector)) throw new Error("Selector has a live subject: " + selector);
        found.add(selector);
        // Rewrite only the terminal type selector. The other last-child rules,
        // editor DOM operations, and button invalidation set remain in place.
        rule.selectorText = suppress ? selector.replace("> span", "> .ux12-absent-span-subject") : selector;
      } else if ("cssRules" in rule) {
        visit(rule.cssRules);
      }
    }
  }
  if (document.querySelector(".ux12-absent-span-subject")) throw new Error("Diagnostic class already in use");
  for (const sheet of document.styleSheets) visit(sheet.cssRules);
  if (found.size !== selectors.length) throw new Error("Expected three span selectors, found: " + [...found].join(", "));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return { selectors: [...found], rootLastChild: document.querySelector("#root")?.matches(":last-child") };
}

const source = resolve(process.argv[2]);
const destination = resolve(process.argv[3]);
if (dirname(source) !== dirname(destination)) throw new Error("Use sibling directories so the recorded probe imports still resolve");
const file = "task-profile.spec.ts";
const original = readFileSync(join(source, file), "utf8");
const insertion = '    await cdp.send("Profiler.start");';
if (original.split(insertion).length !== 2) throw new Error("Profiler start point is ambiguous or missing");
const setup = `    const arm = process.env["HUHU_SELECTOR_ARM"];
    if (arm !== "control" && arm !== "span") throw new Error("Set HUHU_SELECTOR_ARM to control or span");
    const setup = await page.evaluate(${configureSpanSelectors.toString()}, arm === "span");
    if (!setup.rootLastChild) throw new Error("Cold root is already followed by an element");
    writeFileSync(path.join(base, "selector-arm.json"), JSON.stringify({ arm, ...setup }));`;
mkdirSync(destination);
for (const name of ["motion-invalidation.ts", "playwright.config.ts"]) copyFileSync(join(source, name), join(destination, name));
writeFileSync(join(destination, file), original.replace(insertion, () => setup + "\n" + insertion));
