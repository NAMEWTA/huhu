// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { withArchiveStyles } from "../src/ui/archives/archive-styles.js";
import { latestNotesFeatureIntent, notesFeature } from "../src/ui/notes-feature-intent.js";

const original = new Set(document.head.children);
afterEach(() => {
  const added = [...document.head.children].filter((child) => !original.has(child));
  for (const child of added) child.remove();
});

function append(href: string) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.crossOrigin = "";
  link.nonce = "synthetic";
  link.href = href;
  document.head.append(link);
  return link;
}
function done(link: HTMLLinkElement) {
  Object.defineProperty(link, "sheet", { value: { disabled: false } });
  link.dispatchEvent(new Event("load"));
}

test("archive retries only failed styles inserted by this import, once per attempt and in their original order", async () => {
  const prior = append("/assets/other.css");
  const views = { ok: true };
  const ready = Promise.withResolvers<typeof views>();
  const load = vi
    .fn(() => Promise.resolve(views))
    .mockImplementationOnce(() => {
      append("/assets/home.css");
      append("/assets/list.css");
      append("/assets/swipe.css");
      return ready.promise;
    });
  const feature = withArchiveStyles(notesFeature(load));
  const first = feature.load();
  const later = append("/assets/unrelated.css");
  const home = () => document.head.querySelector<HTMLLinkElement>('link[href$="/home.css"]')!;
  const list = () => document.head.querySelector<HTMLLinkElement>('link[href$="/list.css"]')!;
  const swipe = () => document.head.querySelector<HTMLLinkElement>('link[href$="/swipe.css"]')!;
  const oldHome = home();
  const oldList = list();
  const oldSwipe = swipe();
  oldHome.dispatchEvent(new Event("error"));
  done(oldList);
  oldSwipe.dispatchEvent(new Event("error"));
  ready.reject(new Error("Unable to preload CSS for https://invalid.example/assets/untrusted.css"));
  await expect(first).rejects.toThrow();

  const second = feature.load();
  const shared = feature.load();
  expect(home()).not.toBe(oldHome);
  expect(swipe()).not.toBe(oldSwipe);
  expect(home().nonce).toBe("synthetic");
  expect(home().nextElementSibling).toBe(oldList);
  expect(list().nextElementSibling).toBe(swipe());
  const recovered = home();
  done(recovered);
  await Promise.resolve();
  expect(load).toHaveBeenCalledTimes(1);
  expect(feature.ready()).toBe(false);
  swipe().dispatchEvent(new Event("error"));
  await expect(Promise.all([second, shared])).rejects.toThrow();
  expect(feature.ready()).toBe(false);
  const withoutSheet = feature.load();
  swipe().dispatchEvent(new Event("load"));
  await expect(withoutSheet).rejects.toThrow();
  expect(feature.ready()).toBe(false);
  const final = feature.load();
  expect(home()).toBe(recovered);
  done(swipe());
  await expect(final).resolves.toBe(views);
  expect(load).toHaveBeenCalledTimes(2);
  expect(prior.nextElementSibling).toBe(home());
  expect(swipe().nextElementSibling).toBe(later);
  expect(document.head.querySelector('link[href*="untrusted"]')).toBeNull();
});

test("Chromium can report error with a non-disabled sheet, even after leaving the first archive", async () => {
  const first = Promise.withResolvers<object>();
  const load = vi.fn<() => Promise<object>>().mockReturnValueOnce(first.promise).mockResolvedValue({});
  const feature = withArchiveStyles(
    notesFeature(() => {
      if (!load.mock.calls.length) append("/assets/home.css");
      return load();
    }),
  );
  const home = () => document.head.querySelector<HTMLLinkElement>('link[href$="/home.css"]')!;
  const fail = (link: HTMLLinkElement) => {
    Object.defineProperty(link, "sheet", { value: { disabled: false } });
    link.dispatchEvent(new Event("error"));
  };
  const intent = latestNotesFeatureIntent();
  const stale = vi.fn();
  intent.run(feature, stale, stale);
  const abandoned = feature.load();
  const initial = home();
  intent.cancel();
  fail(initial);
  first.reject(new Error("failed CSS preload"));
  await expect(abandoned).rejects.toThrow();
  expect(stale).not.toHaveBeenCalled();

  const second = feature.load();
  const retry = home();
  expect(retry).not.toBe(initial);
  fail(retry);
  await expect(second).rejects.toThrow();
  expect(feature.ready()).toBe(false);
  expect(load).toHaveBeenCalledTimes(1);

  const show = vi.fn();
  intent.run(feature, show, stale);
  const third = feature.load();
  expect(home()).not.toBe(retry);
  expect(show).not.toHaveBeenCalled();
  expect(feature.peek()).toBeUndefined();
  done(home());
  await third;
  expect(load).toHaveBeenCalledTimes(2);
  expect(show).toHaveBeenCalledOnce();
  expect(stale).not.toHaveBeenCalled();
});

test("a failed archive link reassigned to another location is never fetched or replaced by retry", async () => {
  const load = vi.fn(async () => {
    append("/assets/home.css");
    throw new Error("synthetic failure");
  });
  const feature = withArchiveStyles(notesFeature(load));
  await expect(feature.load()).rejects.toThrow();
  const foreign = document.head.querySelector<HTMLLinkElement>('link[href$="/home.css"]')!;
  foreign.href = "https://other.invalid/assets/home.css";
  await expect(feature.load()).rejects.toThrow();
  expect(load).toHaveBeenCalledTimes(1);
  expect(foreign.isConnected).toBe(true);
});
