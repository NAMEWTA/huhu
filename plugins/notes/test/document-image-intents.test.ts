import { expect, it } from "vitest";
import { DocumentImageIntents, type DocumentImageSource } from "../src/ui/viewers/document-image-intents.js";

const source = (path: string, generation = 1): DocumentImageSource => ({
  vaultId: "fixture",
  generation,
  key: "file:fixture:" + path,
  path,
  active: true,
  canRead: true,
});

it("B10 a stale source callback, same-name returning source and inactive source cannot allocate or cancel a new intent", () => {
  const intents = new DocumentImageIntents(),
    a = source("a.md"),
    b = source("b.md");
  const old = intents.begin(a, a)!;
  expect(intents.begin(a, b)).toBeUndefined();
  const current = intents.begin(b, b)!;
  expect(current.serial).toBe(old.serial + 1);
  expect(intents.begin(a, b)).toBeUndefined();
  expect(intents.canRead(current, b)).toBe(true);
  const returning = source("a.md");
  const again = intents.begin(returning, returning)!;
  expect(again.serial).toBe(current.serial + 1);
  expect(intents.begin(a, returning)).toBeUndefined();
  const inactive = { ...returning, active: false };
  expect(intents.begin(inactive, inactive)).toBeUndefined();
  const revoked = { ...returning, canRead: false };
  expect(intents.begin(revoked, revoked)).toBeUndefined();
  expect(intents.canRead(again, returning)).toBe(true);
});

it("B10 retiring abandoned overlay state or stale native close cannot invalidate the replacement generation", () => {
  const intents = new DocumentImageIntents(),
    a = source("document.md"),
    reconnect = source("document.md", 2);
  const old = intents.begin(a, a)!;
  expect(intents.beginClose(old, a)).toBe(true);
  const current = intents.begin(reconnect, reconnect)!;
  expect(intents.retire(old)).toBe(false);
  expect(intents.finish(old, reconnect)).toBe(false);
  expect(intents.beginClose(old, reconnect)).toBe(false);
  expect(intents.canRead(current, reconnect)).toBe(true);
  expect(intents.isCurrent(old, a)).toBe(false);
});

it("B10 the exact successful close seals reads immediately and consumes precisely once without ending a new source", () => {
  const intents = new DocumentImageIntents(),
    a = source("document.md");
  const first = intents.begin(a, a)!;
  expect(intents.finish(first, a)).toBe(false);
  expect(intents.beginClose(first, a)).toBe(true);
  expect(intents.canRead(first, a)).toBe(false);
  expect(intents.isCurrent(first, a)).toBe(true);
  expect(intents.beginClose(first, a)).toBe(false);
  expect(intents.finish(first, a)).toBe(true);
  expect(intents.isCurrent(first, a)).toBe(false);
  expect(intents.finish(first, a)).toBe(false);
  const second = intents.begin(a, a)!;
  expect(second.serial).toBeGreaterThan(first.serial);
  expect(intents.retire(first)).toBe(false);
  expect(intents.canRead(second, a)).toBe(true);
  expect(intents.retire(second)).toBe(true);
  expect(intents.isCurrent(second, a)).toBe(false);
});
