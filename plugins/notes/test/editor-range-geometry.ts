import { afterAll, beforeAll } from "vitest";

// CodeMirror measures a selection on the next frame. jsdom has no layout
// engine. Supply just the missing Range geometry while this suite is mounted.
const installed: string[] = [];
beforeAll(() => {
  const geometry = {
    getClientRects: () => Object.assign([], { item: () => null }),
    getBoundingClientRect: () => new DOMRect(),
  };
  for (const [name, value] of Object.entries(geometry)) {
    if (name in Range.prototype) continue;
    Object.defineProperty(Range.prototype, name, { configurable: true, value });
    installed.push(name);
  }
});
afterAll(() => {
  for (const name of installed) Reflect.deleteProperty(Range.prototype, name);
});
