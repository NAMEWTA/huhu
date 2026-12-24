// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  announceImageArrival,
  awaitImageArrival,
  canRunSharedImageTransition,
  imageArrivalKey,
  isImageArrivalPending,
  runSharedImageTransition,
  skipSharedImageTransition,
} from "../src/image-transition.js";

type Fake = {
  callback(): void;
  finished: Promise<void>;
  resolve(): void;
  reject(): void;
  skip: ReturnType<typeof vi.fn>;
  update: Promise<void>;
};
let fakes: Fake[];

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function installViewTransitions() {
  fakes = [];
  Object.assign(document, {
    startViewTransition(callback: () => void) {
      const finished = deferred();
      const ready = Promise.resolve();
      const skip = vi.fn(() => finished.resolve());
      let update: Promise<void> = Promise.resolve();
      const fake: Fake = {
        callback,
        finished: finished.promise,
        resolve: finished.resolve,
        reject: () => finished.reject(new Error("skipped")),
        skip,
        update,
      };
      // Browsers run the callback asynchronously after the old state is captured.
      update = Promise.resolve().then(() => callback());
      fake.update = update;
      fakes.push(fake);
      return { ready, finished: finished.promise, updateCallbackDone: update, skipTransition: skip };
    },
  });
}

function image(options: { decoded?: boolean; width?: number; height?: number; connected?: boolean } = {}) {
  const element = document.createElement("img");
  Object.defineProperty(element, "complete", { value: options.decoded ?? true, configurable: true });
  Object.defineProperty(element, "naturalWidth", { value: options.decoded === false ? 0 : 640, configurable: true });
  element.getBoundingClientRect = () =>
    ({
      width: options.width ?? 120,
      height: options.height ?? 80,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON() {},
    }) as DOMRect;
  if (options.connected !== false) document.body.append(element);
  return element;
}

beforeEach(() => installViewTransitions());
afterEach(() => {
  skipSharedImageTransition();
  Reflect.deleteProperty(document, "startViewTransition");
  document.body.replaceChildren();
});

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test("plays one view transition: only the chosen image carries a unique name and both ends are cleaned afterwards", async () => {
  const source = image();
  const target = image({ connected: false });
  const update = vi.fn(() => {
    document.body.append(target);
    return target;
  });
  const handle = runSharedImageTransition({ source, update, reduced: false });
  expect(handle.played).toBe(true);
  expect(source.style.viewTransitionName).toMatch(/^hu-shared-image-\d+$/);
  const name = source.style.viewTransitionName;
  expect(update).not.toHaveBeenCalled();
  await flush();
  expect(update).toHaveBeenCalledTimes(1);
  // Old side gives the name up inside the callback and the new side takes it: never two holders.
  expect(source.style.viewTransitionName).toBe("");
  expect(target.style.viewTransitionName).toBe(name);
  fakes[0]!.resolve();
  await handle.finished;
  expect(target.style.viewTransitionName).toBe("");
  expect(target.hasAttribute("data-shared-image")).toBe(false);
});

test("two transitions never share a name", async () => {
  const first = image();
  runSharedImageTransition({ source: first, update: () => null, reduced: false });
  const firstName = first.style.viewTransitionName;
  const second = image();
  runSharedImageTransition({ source: second, update: () => null, reduced: false });
  expect(second.style.viewTransitionName).not.toBe(firstName);
  // Starting the next one skips the previous one and removes its name.
  expect(fakes[0]!.skip).toHaveBeenCalledTimes(1);
  expect(first.style.viewTransitionName).toBe("");
});

test("without the API the update runs immediately, once, and nothing is named", async () => {
  Reflect.deleteProperty(document, "startViewTransition");
  const source = image();
  const update = vi.fn(() => null);
  const handle = runSharedImageTransition({ source, update, reduced: false });
  expect(update).toHaveBeenCalledTimes(1);
  expect(handle.played).toBe(false);
  expect(source.style.viewTransitionName).toBe("");
  await expect(handle.finished).resolves.toBeUndefined();
});

test.each([
  ["image not decoded yet", () => image({ decoded: false })],
  ["zero-sized source", () => image({ width: 0, height: 0 })],
  ["source already removed", () => image({ connected: false })],
  ["no source", () => null],
])("falls back to a direct switch: %s", async (_name, make) => {
  const source = make();
  const update = vi.fn(() => null);
  const handle = runSharedImageTransition({ source, update, reduced: false });
  expect(update).toHaveBeenCalledTimes(1);
  expect(handle.played).toBe(false);
  expect(fakes).toHaveLength(0);
  expect(source?.style.viewTransitionName ?? "").toBe("");
});

test("reduced motion switches directly even when the API exists", () => {
  const source = image();
  const update = vi.fn(() => null);
  const handle = runSharedImageTransition({ source, update, reduced: true });
  expect(handle.played).toBe(false);
  expect(update).toHaveBeenCalledTimes(1);
  expect(fakes).toHaveLength(0);
  expect(canRunSharedImageTransition(source, true)).toBe(false);
  expect(canRunSharedImageTransition(source, false)).toBe(true);
});

test("a preference that turns into reduced motion mid-flight skips the running transition", async () => {
  const source = image();
  const target = image({ connected: false });
  const handle = runSharedImageTransition({
    source,
    update: () => (document.body.append(target), target),
    reduced: false,
  });
  await flush();
  skipSharedImageTransition();
  expect(fakes[0]!.skip).toHaveBeenCalledTimes(1);
  await handle.finished;
  expect(source.style.viewTransitionName).toBe("");
  expect(target.style.viewTransitionName).toBe("");
});

test("a view transition that cannot start still performs the update once", () => {
  Object.assign(document, {
    startViewTransition() {
      throw new Error("document hidden");
    },
  });
  const source = image();
  const update = vi.fn(() => null);
  const handle = runSharedImageTransition({ source, update, reduced: false });
  expect(handle.played).toBe(false);
  expect(update).toHaveBeenCalledTimes(1);
  expect(source.style.viewTransitionName).toBe("");
});

test("an update that finds no matching image leaves nothing named", async () => {
  const source = image();
  const handle = runSharedImageTransition({ source, update: () => undefined, reduced: false });
  await flush();
  expect(source.style.viewTransitionName).toBe("");
  fakes[0]!.resolve();
  await handle.finished;
  expect(document.querySelectorAll("[data-shared-image]")).toHaveLength(0);
});

test("a rejected transition (skipped by the browser) still resolves finished and cleans up", async () => {
  const source = image();
  const target = image({ connected: false });
  const handle = runSharedImageTransition({
    source,
    update: () => (document.body.append(target), target),
    reduced: false,
  });
  await flush();
  fakes[0]!.reject();
  await expect(handle.finished).resolves.toBeUndefined();
  expect(target.style.viewTransitionName).toBe("");
});

test("an update that resolves later still hands its target to the transition", async () => {
  const source = image();
  const target = image({ connected: false });
  const handle = runSharedImageTransition({
    source,
    update: async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 5));
      document.body.append(target);
      return target;
    },
    reduced: false,
  });
  const name = source.style.viewTransitionName;
  await new Promise<void>((resolve) => setTimeout(resolve, 30));
  expect(target.style.viewTransitionName).toBe(name);
  fakes[0]!.resolve();
  await handle.finished;
  expect(target.style.viewTransitionName).toBe("");
  expect(target.style.getPropertyValue("view-transition-class")).toBe("");
});

test("the chosen image also gets the shared class so only it is styled", () => {
  const source = image();
  runSharedImageTransition({ source, update: () => null, reduced: false });
  expect(source.style.getPropertyValue("view-transition-class")).toBe("hu-shared-image");
});

test("a target that arrives after skip() is never named, even though the update still ran", async () => {
  const source = image();
  const target = image({ connected: false });
  const late = deferred();
  const handle = runSharedImageTransition({
    source,
    update: async () => {
      await late.promise;
      document.body.append(target);
      return target;
    },
    reduced: false,
  });
  await flush();
  handle.skip();
  expect(source.style.viewTransitionName).toBe("");
  late.resolve();
  await flush();
  await handle.finished;
  expect(target.style.viewTransitionName).toBe("");
  expect(target.style.getPropertyValue("view-transition-class")).toBe("");
  expect(target.hasAttribute("data-shared-image")).toBe(false);
  expect(source.hasAttribute("data-shared-image")).toBe(false);
});

test("a target that arrives after the next transition took over keeps only the next transition's name", async () => {
  const source = image();
  const second = image();
  const shared = image({ connected: false });
  const late = deferred();
  runSharedImageTransition({
    source,
    update: async () => {
      await late.promise;
      document.body.append(shared);
      return shared;
    },
    reduced: false,
  });
  await flush();
  // The next navigation starts while the first update is still pending and ends up on the same node.
  const next = runSharedImageTransition({
    source: second,
    update: () => (document.body.append(shared), shared),
    reduced: false,
  });
  const nextName = second.style.viewTransitionName;
  await flush();
  expect(shared.style.viewTransitionName).toBe(nextName);
  late.resolve();
  await flush();
  expect(shared.style.viewTransitionName).toBe(nextName);
  fakes[1]!.resolve();
  await next.finished;
  expect(shared.style.viewTransitionName).toBe("");
  expect(source.style.viewTransitionName).toBe("");
});

test("an arrival is handed from the module that starts the transition to the one that draws the target, by a shared key", async () => {
  const key = imageArrivalKey("detail", "vault", "附件/a.png");
  expect(key).not.toBe(imageArrivalKey("tile", "vault", "附件/a.png"));
  expect(key).not.toBe(imageArrivalKey("detail", "other", "附件/a.png"));
  expect(announceImageArrival(key, null)).toBe(false);
  const arriving = awaitImageArrival(key);
  expect(isImageArrivalPending(key)).toBe(true);
  const target = image();
  expect(announceImageArrival(key, target)).toBe(true);
  expect(await arriving).toBe(target);
  expect(isImageArrivalPending(key)).toBe(false);
});

test("an arrival nobody reports ends as no target after the timeout, and a newer wait replaces the older one", async () => {
  const key = imageArrivalKey("tile", "vault", "附件/b.png");
  expect(await awaitImageArrival(key, 5)).toBeNull();
  expect(isImageArrivalPending(key)).toBe(false);
  const older = awaitImageArrival(key, 1000);
  const newer = awaitImageArrival(key, 1000);
  expect(await older).toBeNull();
  const target = image();
  announceImageArrival(key, target);
  expect(await newer).toBe(target);
});
