import { KnowledgePassage, encodeKnowledgeRef } from "@huhu/contracts";
import { expect, test } from "vitest";
import { locatePassage, rememberPassage } from "../src/engine/knowledge/source-passages.js";

const ref = encodeKnowledgeRef({ kind: "source", id: "note-fixture", revision: "r1" });

test.each(["\n", "\r\n"])(
  "records a formatted body passage with %j line endings when YAML has the same quote",
  (lineEnding) => {
    const text = ["---", "title: verify now", "---", "", "Please **verify** now before release."].join(lineEnding);
    const recorded = rememberPassage(text, { ref, quote: "verify now" });
    expect(recorded.exact).toBe("verify** now");
    expect(recorded.start).toBeGreaterThan(text.indexOf("---", 3));
    const updated = "New heading\n\n" + text.slice(text.indexOf("Please"));
    const located = locatePassage(updated, recorded, false);
    expect(located).toMatchObject({ state: "located", passage: { start: updated.indexOf("verify") } });
    if (located.state === "located") expect(KnowledgePassage.safeParse(located.passage).success).toBe(true);
  },
);

test("does not guess between duplicate selections or relocate into another copy after deletion", () => {
  const first = "Build tasks: verify now, then publish.";
  const second = "Test tasks: verify now, then report.";
  const text = first + "\n\n" + second;
  expect(() => rememberPassage(text, { ref, quote: "verify now" })).toThrow(/多次/);
  const start = text.lastIndexOf("verify now");
  const selected = rememberPassage(text, { ref, quote: "verify now", start, end: start + 10 });
  expect(locatePassage(text, selected, true)).toMatchObject({ state: "located", passage: { start } });
  expect(locatePassage(first, selected, false)).toEqual({ state: "unavailable" });
  expect(locatePassage(text.replace(second, "Test tasks: schedule tomorrow, then report."), selected, false)).toEqual({
    state: "unavailable",
  });
});
