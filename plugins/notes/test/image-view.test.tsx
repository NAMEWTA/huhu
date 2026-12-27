// @vitest-environment jsdom
import { observeImageUrls, expectPng, expectImagesReleased, expectRetired } from "./image-urls.js";
import {
  EngineProvider,
  browserSessionLifetime,
  requestOpenPath,
  takeOpenRequest,
  useEngine,
  EngineClient,
} from "@huhu/workbench";
import { MotionProvider } from "@huhu/ui";
import { announceImageArrival, awaitImageArrival, imageArrivalKey } from "@huhu/ui/image-transition";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { URL as FileURL } from "node:url";
import { act, type ReactNode, type ComponentProps } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ImageView } from "../src/ui/viewers/ImageAndUnknown.js";
import { recallImage, rememberImage } from "../src/ui/viewers/image-handoff.js";
import { installFakeAnimate, removeFakeAnimate } from "../../../packages/ui/test/fake-animate.js";

// Use the repository's desktop renderer without adding a second renderer dependency to Notes.
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

const ok = (data: unknown) => Response.json({ ok: true, data });
const fail = (message: string) => Response.json({ ok: false, error: { code: "INTERNAL", message } });
const MIB = 1024 * 1024;
const entry = (name: string, size = 100, extra: Record<string, unknown> = {}) => ({
  name,
  path: "shots/" + name,
  kind: "file",
  size,
  mtimeMs: 7,
  ...extra,
});

type Call = { capability: string; input: Record<string, unknown> };
type Handler = (input: Record<string, unknown>, signal?: AbortSignal | null) => Response | Promise<Response>;

let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let calls: Call[];
let handlers: Record<string, Handler>;
let reduced = false;
const opened = vi.fn();

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

beforeEach(() => {
  observeImageUrls();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  reduced = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? reduced : false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector<HTMLElement>("[autofocus]")?.focus();
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  calls = [];
  handlers = {};
  opened.mockClear();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability, input } = JSON.parse(String(init.body)) as Call;
    calls.push({ capability, input });
    return Promise.resolve((handlers[capability] ?? (() => ok(null)))(input, init.signal));
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  Reflect.deleteProperty(document, "startViewTransition");
  vi.unstubAllGlobals();
  expectImagesReleased();
  vi.restoreAllMocks();
});

const readsOf = () => calls.filter((call) => call.capability === "vault.readBinary").map((call) => call.input.path);
const flush = () => act(() => delay(0));
async function waitFor(assert: () => unknown) {
  await vi.waitFor(async () => {
    await act(() => delay(0));
    await assert();
  });
}

// The viewer remembers recently read images per Vault, so every test gets its own Vault.
let vaultSerial = 0;
let vaultName = "notes-image-0";
type FixtureEndpoint = NonNullable<ComponentProps<typeof EngineProvider>["endpoint"]>;
const endpoints = new Map<string, FixtureEndpoint>();
let observedImageClient: EngineClient | undefined;
beforeEach(() => {
  vaultName = "notes-image-" + ++vaultSerial;
  endpoints.clear();
  observedImageClient = undefined;
});
function fixtureEndpoint(vault: string): FixtureEndpoint {
  const stable = endpoints.get(vault);
  if (stable) return stable;
  const endpoint: FixtureEndpoint = {
    baseUrl: "http://notes-image.test",
    vaultId: vault,
    host: {
      kind: "browser",
      sessionId: "test-session",
      draftScopeId: "test-draft-scope",
      generation: "test-generation",
    },
  };
  endpoints.set(vault, endpoint);
  return endpoint;
}
function ObserveImageClient() {
  observedImageClient = useEngine();
  return null;
}
function currentImageClient(): EngineClient {
  if (!observedImageClient) throw new Error("图片查看器的真实 EngineClient 尚未渲染");
  return observedImageClient;
}

function consumeOnce() {
  let used = false;
  return () => {
    if (used) return false;
    used = true;
    return true;
  };
}

function view(
  path = "shots/a.png",
  vault = vaultName,
  size = 100,
  request?: NonNullable<ComponentProps<typeof ImageView>["openIntent"]>,
  overlay?: ComponentProps<typeof ImageView>["overlay"],
) {
  return (
    <EngineProvider endpoint={fixtureEndpoint(vault)}>
      <MotionProvider preference={reduced ? "reduced" : "full"}>
        <ObserveImageClient />
        <ImageView
          key={vault + path}
          path={path}
          ext="png"
          size={size}
          mtimeMs={7}
          onOpenFile={opened}
          openIntent={request}
          {...(overlay ? { overlay } : {})}
        />
      </MotionProvider>
    </EngineProvider>
  );
}
const show = (node: ReactNode) => act(() => root.render(node));
const cover = () => container.querySelector<HTMLImageElement>('img[data-testid="file-image"]');
const button = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent === name || item.getAttribute("aria-label") === name,
  )!;
const tiles = () => [...container.querySelectorAll<HTMLButtonElement>("[data-image-tile]")];
const tile = (name: string) => tiles().find((item) => item.dataset.imagePath === "shots/" + name)!;
const detailPane = () => container.querySelector<HTMLDialogElement>('[data-testid="notes-image-viewer"]')!;
const surface = () => container.querySelector<HTMLElement>('[data-testid="notes-image-surface"]')!;

it("reads the same image through vault.readBinary directly into a single labelled native viewer", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(view());
  await waitFor(() => expect(cover()).not.toBeNull());
  await expectPng(cover()!.getAttribute("src"), "AAAA");
  expect(cover()!.getAttribute("alt")).toBe("a.png");
  expect(readsOf()).toEqual(["shots/a.png"]);
  expect(detailPane().open).toBe(true);
  expect(detailPane().getAttribute("aria-label")).toBe("a.png 图片详情");
  expect(detailPane().dataset.dialogLayout).toBe("media-viewer");
  expect(surface().dataset.focusRing).toBe("inset");
  expect(detailPane().querySelector('[data-testid="notes-image-info"] summary')?.className).toBe(
    "hu-disclosure-summary",
  );
  expect(detailPane().querySelector(".hu-modal-head h2")!.textContent).toBe("a.png");
  expect(detailPane().querySelector('[data-testid="notes-image-info"] summary')?.textContent).toBe("文件信息");
  expect(detailPane().querySelector('[data-testid="notes-image-aside"]')?.contains(cover())).toBe(false);
  expect(detailPane().querySelector(".notes-image-crumb")?.hasAttribute("data-with-description")).toBe(false);
  expect(container.textContent).toContain("shots/a.png");
  expect(button("返回图片目录")).toBeDefined();
});

it("keeps actual dimensions, metadata and linked notes in the native viewer right information area", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  handlers["notes.backlinks"] = () => ok([{ path: "shots/notes.md", title: "观察手记" }]);
  handlers["notes.read"] = () => ok({ text: "# 观察手记\n\n从步道旁看到了海湾。\n\n![[shots/a.png]]" });
  await show(view());
  await waitFor(() => expect(cover()).not.toBeNull());
  Object.defineProperties(cover()!, { naturalWidth: { value: 1024 }, naturalHeight: { value: 768 } });
  await act(() => cover()!.dispatchEvent(new Event("load")));
  const body = detailPane().querySelector('[data-testid="notes-image-aside"]')!;
  await waitFor(() => expect(body.textContent).toContain("从步道旁看到了海湾。"));
  expect(body.querySelector(".notes-image-crumb")?.hasAttribute("data-with-description")).toBe(true);
  expect(body.querySelector("dl")?.textContent).toContain("1,024 × 768 px");
  expect(body.querySelector("dl")?.textContent).toContain("shots/a.png");
  expect(body.contains(button("观察手记"))).toBe(true);
  await act(() => button("观察手记").click());
  expect(opened).toHaveBeenCalledWith("shots/notes.md");
});

it("never shows an earlier image after a later one was opened, whichever read answers first", async () => {
  const slowA = deferred<Response>();
  const slowB = deferred<Response>();
  handlers["vault.readBinary"] = (input) => (input.path === "shots/a.png" ? slowA.promise : slowB.promise);
  await show(view("shots/a.png"));
  await show(view("shots/b.png"));
  await act(async () => slowB.resolve(ok({ base64: "BBBB" })));
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "BBBB"));
  // The abandoned read finishes last and must be dropped.
  await act(async () => slowA.resolve(ok({ base64: "AAAA" })));
  await flush();
  await expectPng(cover()!.getAttribute("src"), "BBBB");
  expect(cover()!.getAttribute("alt")).toBe("b.png");
  expect(container.innerHTML).not.toContain("AAAA");
});

it("drops an older answer that arrives before the newer one as well", async () => {
  const slowA = deferred<Response>();
  const slowB = deferred<Response>();
  handlers["vault.readBinary"] = (input) => (input.path === "shots/a.png" ? slowA.promise : slowB.promise);
  await show(view("shots/a.png"));
  await show(view("shots/b.png"));
  await act(async () => slowA.resolve(ok({ base64: "AAAA" })));
  await flush();
  expect(cover()).toBeNull();
  expect(container.innerHTML).not.toContain("AAAA");
  await act(async () => slowB.resolve(ok({ base64: "BBBB" })));
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "BBBB"));
});

it("drops the answer of the previous vault after switching vaults", async () => {
  const oldVault = deferred<Response>();
  handlers["vault.readBinary"] = () =>
    calls.filter((call) => call.capability === "vault.readBinary").length === 1
      ? oldVault.promise
      : ok({ base64: "NEWV" });
  await show(view("shots/a.png", "vault-one"));
  await show(view("shots/a.png", "vault-two"));
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "NEWV"));
  await act(async () => oldVault.resolve(ok({ base64: "OLDV" })));
  await flush();
  await expectPng(cover()!.getAttribute("src"), "NEWV");
  expect(container.innerHTML).not.toContain("OLDV");
});

it("ignores a read that finishes after the tab was closed", async () => {
  const late = deferred<Response>();
  handlers["vault.readBinary"] = () => late.promise;
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await show(view());
  await show(null);
  await act(async () => late.resolve(ok({ base64: "AAAA" })));
  await flush();
  expect(container.innerHTML).toBe("");
  expect(errors).not.toHaveBeenCalled();
});

it("keeps a readable error, a way back and a disabled original button when the read fails", async () => {
  handlers["vault.readBinary"] = () => fail("文件已不存在");
  await show(view());
  await waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toBe("文件已不存在"));
  expect(cover()).toBeNull();
  expect(button("查看原图").disabled).toBe(true);
  expect(button("返回图片目录").disabled).toBe(false);
});

it("switches actual zoom in the same original dialog without opening another modal or refetching", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(view());
  await waitFor(() => expect(button("查看原图").disabled).toBe(false));
  Object.defineProperties(cover()!, { naturalWidth: { value: 1200 }, naturalHeight: { value: 900 } });
  await act(() => cover()!.dispatchEvent(new Event("load")));
  expect(cover()!.style.inlineSize).toBe("");
  expect(cover()!.style.blockSize).toBe("");
  const trigger = button("查看原图");
  trigger.focus();
  await act(async () => trigger.click());
  const dialog = detailPane();
  expect(dialog.open).toBe(true);
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(surface().getAttribute("data-original")).toBe("true");
  expect(cover()!.style.inlineSize).toBe("1200px");
  expect(cover()!.style.blockSize).toBe("900px");
  await expectPng(cover()!.getAttribute("src"), "AAAA");
  expect(document.activeElement).toBe(trigger);
  await act(() => button("适应窗口").click());
  expect(surface().hasAttribute("data-original")).toBe(false);
  expect(cover()!.style.inlineSize).toBe("");
  expect(cover()!.style.blockSize).toBe("");
  expect(dialog.open).toBe(true);
  expect(readsOf()).toEqual(["shots/a.png"]);
});

async function openCatalog(listing: unknown[], reads: Record<string, Handler | string> = {}) {
  handlers["vault.readBinary"] = (input) => {
    const answer = reads[String(input.path)];
    if (typeof answer === "function") return answer(input);
    return ok({ base64: answer ?? "THMB" });
  };
  handlers["vault.list"] = () => ok({ entries: listing });
  await show(view("shots/a.png"));
  await waitFor(() => expect(cover()).not.toBeNull());
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(tiles().length).toBeGreaterThan(0));
}

it("goes back to a catalog of the images next to this one and puts focus on its own thumbnail", async () => {
  await openCatalog([
    entry("b.png"),
    entry("a.png"),
    entry("notes.md"),
    { name: "sub", path: "shots/sub", kind: "dir" },
    entry("secret.png", 10, { protected: "git" }),
    entry("c.jpg"),
  ]);
  expect(tiles().map((item) => item.dataset.imagePath)).toEqual(["shots/a.png", "shots/b.png", "shots/c.jpg"]);
  expect(calls.find((call) => call.capability === "vault.list")!.input).toMatchObject({ dir: "shots" });
  expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0);
  await waitFor(() => expect(document.activeElement).toBe(tile("a.png")));
  expect(tile("a.png").getAttribute("aria-current")).toBe("true");
  await waitFor(() => expect(container.querySelectorAll("[data-image-tile] img")).toHaveLength(3));
});

it("keeps a stable, readable end state for images that are too large, have no thumbnail or cannot be read", async () => {
  await openCatalog([entry("a.png"), entry("huge.png", 11 * MIB), entry("big.png", 3 * MIB), entry("gone.png")], {
    "shots/gone.png": () => fail("读取失败"),
  });
  await waitFor(() => expect(tile("gone.png").textContent).toContain("无法读取"));
  expect(tile("huge.png").getAttribute("aria-disabled")).toBe("true");
  expect(tile("huge.png").textContent).toContain("超过 10 MiB，不在应用内预览");
  expect(tile("big.png").textContent).toContain("无缩略图");
  // Neither the oversized image nor the one past the thumbnail limit was read for a thumbnail.
  expect(readsOf()).not.toContain("shots/huge.png");
  expect(readsOf()).not.toContain("shots/big.png");
  await act(async () => tile("huge.png").click());
  expect(opened).not.toHaveBeenCalled();
  expect(tiles()).toHaveLength(4);
});

it("labels every image past the 60 thumbnail budget as having no thumbnail instead of reading forever", async () => {
  const listing = Array.from({ length: 61 }, (_, index) => entry(`img-${String(index).padStart(2, "0")}.png`));
  await openCatalog([entry("a.png"), ...listing]);
  await waitFor(() => expect(container.querySelectorAll("[data-image-tile] img")).toHaveLength(60));
  expect(tiles()).toHaveLength(62);
  // Only the first 60 (sorted by name) were read for a thumbnail, plus the detail's own read.
  expect(readsOf().filter((path) => path !== "shots/a.png")).toHaveLength(59);
  const rest = tiles().filter((item) => !item.querySelector("img"));
  expect(rest).toHaveLength(2);
  for (const item of rest) {
    expect(item.textContent).toContain("无缩略图");
    expect(item.textContent).not.toContain("正在读取");
  }
  expect(container.querySelector('[data-testid="image-catalog"]')!.textContent).not.toContain("正在读取");
});

it("turns a thumbnail the browser cannot decode into a readable terminal state that can still be opened", async () => {
  await openCatalog([entry("a.png"), entry("bad.png")]);
  await waitFor(() => expect(tile("bad.png").querySelector("img")).not.toBeNull());
  const url = tile("bad.png").querySelector("img")!.src;
  await act(async () => tile("bad.png").querySelector("img")!.dispatchEvent(new Event("error")));
  expectRetired(url);
  expect(recallImage(currentImageClient(), "shots/bad.png", 100, 7)).toBeUndefined();
  expect(tile("bad.png").querySelector("img")).toBeNull();
  expect(tile("bad.png").textContent).toContain("无法读取");
  expect(tile("a.png").querySelector("img")).not.toBeNull();
  await act(async () => tile("bad.png").click());
  expect(opened).toHaveBeenCalledWith("shots/bad.png");
});

it("shows a readable error, keeps the way back and disables the original when the picture cannot be decoded", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(view());
  await waitFor(() => expect(cover()).not.toBeNull());
  const url = cover()!.src;
  await act(async () => cover()!.dispatchEvent(new Event("error")));
  expectRetired(url);
  expect(cover()).toBeNull();
  expect(container.querySelector('[data-testid="file-image-error"] [role="alert"]')?.textContent).toBe(
    "无法显示这张图片：文件已损坏或格式不受支持。",
  );
  expect(button("查看原图").disabled).toBe(true);
  expect(button("返回图片目录").disabled).toBe(false);
  // Opening another picture is not blocked by the earlier failure.
  handlers["vault.readBinary"] = () => ok({ base64: "BBBB" });
  await show(view("shots/b.png"));
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "BBBB"));
  expect(button("查看原图").disabled).toBe(false);
});

it("B10 解码失败后在原窗口重读，丢弃损坏图并将焦点交还图面", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  await show(view());
  await waitFor(() => expectPng(cover()?.src, "AAAA"));
  const dialog = detailPane();
  const broken = cover()!.src;
  await act(async () => cover()!.dispatchEvent(new Event("error")));
  expectRetired(broken);
  expect(recallImage(currentImageClient(), "shots/a.png", 100, 7)).toBeUndefined();
  const replacement = deferred<Response>();
  handlers["vault.readBinary"] = () => replacement.promise;
  const retry = button("重新读取");
  await act(() => {
    retry.focus();
    retry.click();
  });
  expect(cover()).toBeNull();
  expect(document.activeElement).toBe(surface());
  expect(button("查看原图").disabled).toBe(true);
  await act(() => replacement.resolve(ok({ base64: "BBBB" })));
  await waitFor(() => expectPng(cover()?.src, "BBBB"));
  expect(detailPane()).toBe(dialog);
  expect(dialog.open).toBe(true);
  expect(readsOf()).toEqual(["shots/a.png", "shots/a.png"]);
  expect(document.activeElement).toBe(surface());
  await act(() => button("查看原图").click());
  expect(surface().dataset.original).toBe("true");
});

it("reports a catalog that cannot be listed and still lets the user get back to the picture", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  handlers["vault.list"] = () => fail("目录不可读");
  await show(view());
  await waitFor(() => expect(cover()).not.toBeNull());
  await act(async () => button("返回图片目录").click());
  await waitFor(() =>
    expect(container.querySelector('[data-testid="image-catalog"] [role="alert"]')?.textContent).toContain(
      "目录不可读",
    ),
  );
});

it("opens its own thumbnail back into the detail and another image through the tab opener", async () => {
  await openCatalog([entry("a.png"), entry("b.png")]);
  await act(async () => tile("a.png").click());
  await waitFor(() => expect(detailPane().open).toBe(true));
  await waitFor(() => expect(document.activeElement).toBe(surface()));
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0));
  await act(async () => tile("b.png").click());
  expect(opened).toHaveBeenCalledTimes(1);
  expect(opened).toHaveBeenCalledWith("shots/b.png");
  // The catalog stays as the source until the opener swaps the viewer.
  expect(tile("a.png")).toBeDefined();
});

it("reuses the thumbnail that was already decoded as the cover of the next open while the real read is pending", async () => {
  handlers["vault.readBinary"] = (input) =>
    input.path === "shots/b.png" ? new Promise<Response>(() => undefined) : ok({ base64: "THMB" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png"), entry("b.png")] });
  await show(view("shots/a.png"));
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(container.querySelectorAll("[data-image-tile] img").length).toBeGreaterThan(0));
  await waitFor(() => expect(tile("b.png").querySelector("img")).toBeNull());
  // b never produced a thumbnail here, so a fresh viewer for b has nothing to reuse.
  await show(view("shots/b.png"));
  expect(cover()).toBeNull();
  // a did: a viewer for a shows its cached bytes immediately.
  await show(view("shots/a.png", vaultName, 100));
  await expectPng(cover()?.getAttribute("src"), "THMB");
});

function fakeViewTransitions() {
  const started: { names: (string | undefined)[]; finish(): void }[] = [];
  Object.defineProperty(HTMLImageElement.prototype, "complete", { configurable: true, get: () => true });
  Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", { configurable: true, get: () => 640 });
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 100, height: 80, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
  Object.assign(document, {
    startViewTransition(callback: () => Promise<void>) {
      const finished = deferred<void>();
      const record = { names: [] as (string | undefined)[], finish: () => finished.resolve() };
      started.push(record);
      const update = Promise.resolve().then(() => callback());
      return {
        ready: Promise.resolve(),
        finished: finished.promise,
        updateCallbackDone: update,
        skipTransition: () => finished.resolve(),
      };
    },
  });
  return started;
}

it("morphs the cover into its own thumbnail on return and restores focus there", async () => {
  const started = fakeViewTransitions();
  const oldCover = await openCatalogWithTransition();
  const last = started.at(-1)!;
  const thumb = tile("a.png").querySelector("img")!;
  // While the transition runs the old image has given up its name and the new one carries it.
  expect(thumb.style.viewTransitionName).toMatch(/^hu-shared-image-/);
  expect(oldCover.style.viewTransitionName).toBe("");
  expect(document.activeElement).toBe(tile("a.png"));
  await act(async () => last.finish());
  await flush();
  expect(document.querySelectorAll("[data-shared-image]")).toHaveLength(0);
  expect(document.activeElement).toBe(tile("a.png"));
});

async function openCatalogWithTransition() {
  handlers["vault.readBinary"] = () => ok({ base64: "THMB" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png"), entry("b.png")] });
  await show(view("shots/a.png"));
  await waitFor(() => expect(cover()).not.toBeNull());
  // Load the catalog once so the thumbnail exists before the morph.
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(container.querySelectorAll("[data-image-tile] img")).toHaveLength(2));
  await act(async () => tile("a.png").click());
  await waitFor(() => expect(detailPane().open).toBe(true));
  const oldCover = cover()!;
  await act(async () => button("返回图片目录").click());
  await flush();
  return oldCover;
}

it("switches directly without any view transition when motion is reduced", async () => {
  const started = fakeViewTransitions();
  reduced = true;
  handlers["vault.readBinary"] = () => ok({ base64: "THMB" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png")] });
  await show(view("shots/a.png"));
  await waitFor(() => expect(cover()).not.toBeNull());
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(tiles()).toHaveLength(1));
  expect(started).toHaveLength(0);
  expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0);
  await waitFor(() => expect(document.activeElement).toBe(tile("a.png")));
});

it("keeps the image, title and actions in one viewer while original scrolling stays native under reduced motion", async () => {
  reduced = true;
  const transitions = fakeViewTransitions();
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png")] });
  await show(view("shots/a.png"));
  await waitFor(() => expect(cover()).not.toBeNull());
  const image = cover()!;
  Object.defineProperties(image, { naturalWidth: { value: 1024 }, naturalHeight: { value: 768 } });
  await act(() => image.dispatchEvent(new Event("load")));
  const region = surface();
  await waitFor(() => expect(document.activeElement).toBe(region));
  const scrollTo = vi.fn();
  Object.defineProperty(region, "scrollTo", { value: scrollTo });
  await act(async () => button("查看原图").click());
  expect(image.style.inlineSize).toBe("1024px");
  expect(image.style.blockSize).toBe("768px");
  expect(region.getAttribute("aria-label")).toBe("a.png 图片详情");
  expect(region.tabIndex).toBe(0);
  expect(region.dataset.original).toBe("true");
  expect(region.contains(image)).toBe(true);
  expect(detailPane().querySelector(".notes-image-metadata")?.textContent).toContain("1,024 × 768 px");
  for (const top of [50, 100, 150, 100, 0]) {
    region.scrollTop = top;
    region.dispatchEvent(new Event("scroll"));
    expect(region.scrollTop).toBe(top);
    expect(cover()).toBe(image);
    expect(detailPane().contains(button("返回图片目录"))).toBe(true);
    expect(region.contains(button("返回图片目录"))).toBe(false);
    expect(detailPane().querySelector(".hu-modal-head h2")?.textContent).toBe(image.alt);
  }
  await act(async () => button("适应窗口").click());
  expect(scrollTo).toHaveBeenCalledTimes(2);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0 });
  expect(region.hasAttribute("data-original")).toBe(false);
  expect(image.style.inlineSize).toBe("");
  expect(image.style.blockSize).toBe("");
  await act(async () => button("返回图片目录").click());
  await waitFor(() => expect(document.activeElement).toBe(tile("a.png")));
  expect(transitions).toHaveLength(0);
  expect(container.querySelector("[data-shared-image]")).toBeNull();
});

it("works the same when the browser has no view transitions", async () => {
  await openCatalog([entry("a.png")]);
  expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0);
  await act(async () => tile("a.png").click());
  await waitFor(() => expect(detailPane().open).toBe(true));
});

it("distinguishes a file fragment, a literal path and a folder", () => {
  requestOpenPath("shots/a.png#frag");
  expect(takeOpenRequest()).toEqual({ kind: "path", path: "shots/a.png", folder: false });
  requestOpenPath("shots/");
  expect(takeOpenRequest()).toEqual({ kind: "path", path: "shots", folder: true });
  requestOpenPath("shots/a#frag.png", true);
  expect(takeOpenRequest()).toEqual({ kind: "path", path: "shots/a#frag.png", folder: false });
});

it("reports the cover to a waiting image transition and takes focus", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  const arriving = awaitImageArrival(imageArrivalKey("detail", vaultName, "shots/a.png"));
  await show(view());
  await waitFor(() => expect(cover()).not.toBeNull());
  expect(await arriving).toBe(cover());
  await waitFor(() => expect(document.activeElement).toBe(surface()));
  // Nobody waits any more: a second announcement finds no one.
  expect(announceImageArrival(imageArrivalKey("detail", vaultName, "shots/a.png"), cover())).toBe(false);
});

it("B10 remembers exactly one real open intent and does not reopen on metadata refresh or the same intent", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png")] });
  const origin = document.createElement("button");
  document.body.append(origin);
  try {
    origin.focus();
    const first = { vaultId: vaultName, path: "shots/a.png", serial: 1, origin, consume: consumeOnce() };
    await show(view("shots/a.png", vaultName, 100, first));
    await waitFor(() => expect(detailPane().open).toBe(true));
    await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
    await waitFor(() => expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0));
    expect(document.activeElement).toBe(origin);
    await waitFor(() => expect(tiles().length).toBe(1));
    await waitFor(() => expect(tile("a.png").querySelector("img")).not.toBeNull());
    const before = readsOf().length;
    await show(view("shots/a.png", vaultName, 101, first));
    expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0);
    expect(readsOf()).toHaveLength(before);
    await show(view("shots/a.png", vaultName, 101, { ...first, serial: 2, consume: consumeOnce() }));
    await waitFor(() => expect(detailPane().open).toBe(true));
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
    await waitFor(() => expect(readsOf().length).toBe(before + 1));
  } finally {
    origin.remove();
  }
});

it("B10 a failed current read can be retried on the same modal, without retaining the earlier decoded image", async () => {
  handlers["vault.readBinary"] = () => fail("读取失败");
  await show(view());
  await waitFor(() => expect(detailPane().querySelector('[role="alert"]')?.textContent).toBe("读取失败"));
  expect(button("查看原图").disabled).toBe(true);
  handlers["vault.readBinary"] = () => ok({ base64: "BBBB" });
  await act(() => button("重新读取").click());
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "BBBB"));
  expect(readsOf()).toEqual(["shots/a.png", "shots/a.png"]);
  expect(detailPane().open).toBe(true);
});

it("B10 actual native document viewer drops the previous in-flight image before its replacement renders", async () => {
  const a = deferred<Response>(),
    b = deferred<Response>();
  handlers["vault.readBinary"] = (input) => (input.path === "shots/a.png" ? a.promise : b.promise);
  let active = "a";
  const deadClose = vi.fn(),
    currentClose = vi.fn();
  const overlay = (who: string, dismiss: () => void) => ({
    origin: null,
    isCurrent: () => active === who,
    canRead: () => active === who,
    onBeginClose: () => true,
    onDismiss: dismiss,
    onCatalog: vi.fn(),
  });
  await show(view("shots/a.png", vaultName, 100, undefined, overlay("a", deadClose)));
  const oldClient = currentImageClient();
  await waitFor(() => expect(readsOf()).toEqual(["shots/a.png"]));
  active = "b";
  await act(() => a.resolve(ok({ base64: "OLDD" })));
  await flush();
  expect(cover()).toBeNull();
  expect(recallImage(oldClient, "shots/a.png", 100, 7)).toBeUndefined();
  await show(view("shots/b.png", vaultName, 100, undefined, overlay("b", currentClose)));
  await waitFor(() => expect(readsOf()).toEqual(["shots/a.png", "shots/b.png"]));
  await act(() => b.resolve(ok({ base64: "NEWW" })));
  await waitFor(() => expectPng(cover()?.getAttribute("src"), "NEWW"));
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(deadClose).not.toHaveBeenCalled();
  expect(currentClose).not.toHaveBeenCalled();
});

it("B10 native explicit close seals a pending read before normal dismissal and the same image may reopen fresh", async () => {
  let live = true,
    reading = true;
  const pending = deferred<Response>();
  handlers["vault.readBinary"] = () => (readsOf().length === 1 ? pending.promise : ok({ base64: "NEWW" }));
  const source = document.createElement("button");
  document.body.append(source);
  source.focus();
  const begin = vi.fn(() => {
    if (!live || !reading) return false;
    reading = false;
    return true;
  });
  const dismiss = vi.fn(() => {
    live = false;
  });
  const overlay = {
    origin: source,
    isCurrent: () => live,
    canRead: () => live && reading,
    onBeginClose: begin,
    onDismiss: dismiss,
    onCatalog: vi.fn(),
  };
  try {
    await show(view("shots/a.png", vaultName, 100, undefined, overlay));
    const oldClient = currentImageClient();
    await waitFor(() => expect(readsOf()).toEqual(["shots/a.png"]));
    await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(begin).toHaveBeenCalledTimes(1);
    expect(reading).toBe(false);
    await waitFor(() => expect(dismiss).toHaveBeenCalledTimes(1));
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(0);
    expect(document.activeElement).toBe(source);
    await act(() => pending.resolve(ok({ base64: "LATE" })));
    await flush();
    expect(recallImage(oldClient, "shots/a.png", 100, 7)).toBeUndefined();
    await show(null);
    live = true;
    reading = true;
    await show(view("shots/a.png", vaultName, 100, undefined, overlay));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), "NEWW"));
    expect(readsOf()).toEqual(["shots/a.png", "shots/a.png"]);
    expect(dismiss).toHaveBeenCalledTimes(1);
  } finally {
    source.remove();
  }
});

it("B10 even a real EngineSession remount cannot reopen a consumed file intent; the next actual intent can", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "TEST" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png")] });
  const first = { vaultId: vaultName, path: "shots/a.png", serial: 1, origin: null, consume: consumeOnce() };
  await show(view("shots/a.png", vaultName, 100, first));
  await waitFor(() => expect(detailPane().open).toBe(true));
  await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
  await waitFor(() => expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0));
  await waitFor(() => expect(tile("a.png").querySelector("img")).not.toBeNull());
  const before = readsOf().length;
  // Actually replace EngineClient/EngineSession on the same Vault, unlike ordinary metadata refresh.
  endpoints.delete(vaultName);
  await show(view("shots/a.png", vaultName, 101, first));
  expect(container.querySelectorAll('[data-testid="notes-image-viewer"][open]')).toHaveLength(0);
  expect(readsOf()).toHaveLength(before);
  await show(view("shots/a.png", vaultName, 101, { ...first, serial: 2, consume: consumeOnce() }));
  await waitFor(() => expect(detailPane().open).toBe(true));
  await waitFor(() => expect(readsOf()).toHaveLength(before + 1));
});

it("returns to the exact authorised tree file after its narrow/wide row remount, never a recycled or foreign row", async () => {
  reduced = true;
  handlers["vault.readBinary"] = () => ok({ base64: "AAAA" });
  handlers["vault.list"] = () => ok({ entries: [entry("a.png")] });
  const owner = document.createElement("div");
  owner.dataset.testid = "notes-module";
  document.body.append(owner);
  owner.append(container);
  const elsewhere = document.createElement("div");
  elsewhere.dataset.testid = "notes-module";
  document.body.append(elsewhere);
  const install = (within: HTMLElement) => {
    const tree = document.createElement("div");
    tree.dataset.testid = "notes-resource-tree";
    within.prepend(tree);
    const host = document.createElement("div");
    tree.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const rowAt = (path: string) => {
      const row = document.createElement("button");
      row.setAttribute("role", "treeitem");
      row.dataset.itemPath = path;
      row.dataset.itemType = "file";
      shadow.append(row);
      return row;
    };
    return { tree, host, shadow, rowAt };
  };
  try {
    const foreign = install(elsewhere);
    const foreignRow = foreign.rowAt("shots/a.png");
    const initial = install(owner);
    const oldRow = initial.rowAt("shots/a.png");
    oldRow.focus();
    await show(
      view("shots/a.png", vaultName, 100, {
        vaultId: vaultName,
        path: "shots/a.png",
        serial: 1,
        origin: oldRow,
        consume: consumeOnce(),
      }),
    );
    await waitFor(() => expect(detailPane().open).toBe(true));
    initial.tree.remove();
    const wide = install(owner);
    wide.rowAt("other/a.png");
    const remounted = wide.rowAt("shots/a.png");
    const firstDialog = detailPane();
    expect(firstDialog.open).toBe(true);
    await act(() => firstDialog.dispatchEvent(new Event("cancel", { cancelable: true })));
    await waitFor(() => {
      expect(firstDialog.open).toBe(false);
      expect(firstDialog.isConnected).toBe(false);
    });
    expect(oldRow.isConnected).toBe(false);
    expect(wide.shadow.activeElement).toBe(remounted);
    expect(foreign.shadow.activeElement).not.toBe(foreignRow);

    // A virtual list can reuse a still-connected button for a different path.
    await show(
      view("shots/a.png", vaultName, 100, {
        vaultId: vaultName,
        path: "shots/a.png",
        serial: 2,
        origin: remounted,
        consume: consumeOnce(),
      }),
    );
    await waitFor(() => expect(detailPane().open).toBe(true));
    remounted.dataset.itemPath = "other/recycled.png";
    const current = wide.rowAt("shots/a.png");
    const secondDialog = detailPane();
    expect(secondDialog.open).toBe(true);
    expect(secondDialog).not.toBe(firstDialog);
    await act(() => secondDialog.dispatchEvent(new Event("cancel", { cancelable: true })));
    await waitFor(() => {
      expect(secondDialog.open).toBe(false);
      expect(secondDialog.isConnected).toBe(false);
    });
    expect(remounted.isConnected).toBe(true);
    expect(wide.shadow.activeElement).toBe(current);
  } finally {
    document.body.append(container);
    owner.remove();
    elsewhere.remove();
  }
});

function inlineDocumentOwner() {
  const module = document.createElement("div");
  module.dataset.testid = "notes-module";
  const note = document.createElement("section");
  note.dataset.testid = "note-document";
  const markdown = document.createElement("div");
  markdown.dataset.testid = "markdown-editor";
  const scroll = document.createElement("div");
  scroll.dataset.testid = "editor-scroll-container";
  const editor = document.createElement("div");
  editor.className = "ProseMirror";
  editor.contentEditable = "true";
  editor.tabIndex = 0;
  const originalImage = document.createElement("img");
  originalImage.alt = "Original document image";
  editor.append(originalImage);
  scroll.append(editor);
  markdown.append(scroll);
  note.append(markdown);
  module.append(note);
  document.body.append(module);
  editor.focus();
  scroll.scrollTop = 1439;
  scroll.scrollLeft = 23;
  return { module, note, markdown, scroll, editor, originalImage };
}

it("B10 inline document Escape restores the current original scroll during native focus return, not the opening position", async () => {
  const fixture = inlineDocumentOwner();
  const { scroll, editor, originalImage } = fixture;
  const animations = installFakeAnimate();
  const dismiss = vi.fn(() => [scroll.scrollLeft, scroll.scrollTop]);
  const originalClose = HTMLDialogElement.prototype.close;
  const close = vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    originalClose.call(this);
    // jsdom has no layout/native focus-scroll algorithm. Model only the observed
    // native focus return's change at this exact closing boundary (not a paint).
    editor.focus();
    scroll.scrollTop = 62;
    scroll.scrollLeft = 0;
  });
  handlers["vault.readBinary"] = () => ok({ base64: "SU1BR0U=" });
  const overlay = {
    origin: editor,
    isCurrent: () => true,
    canRead: () => true,
    onBeginClose: () => true,
    onDismiss: dismiss,
    onCatalog: vi.fn(),
  };
  try {
    await show(view("shots/a.png", vaultName, 100, undefined, overlay));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), "SU1BR0U="));
    await act(async () => animations.forEach((animation) => animation.finish()));
    expect(scroll.scrollTop).toBe(1439);
    await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(detailPane().open).toBe(true);
    expect(detailPane().hasAttribute("data-closing")).toBe(true);
    expect(close).not.toHaveBeenCalled();
    // A legitimate later scroll while the exit is playing must supersede the
    // opening snapshot. Do not touch the editor's selection or replace any DOM.
    scroll.scrollTop = 1201;
    scroll.scrollLeft = 31;
    await act(async () => animations.forEach((animation) => animation.finish()));
    expect(close).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(editor);
    expect(editor.contains(originalImage)).toBe(true);
    expect(originalImage.isConnected).toBe(true);
    expect(scroll.scrollTop).toBe(1201);
    expect(scroll.scrollLeft).toBe(31);
    expect(dismiss).toHaveReturnedWith([31, 1201]);
    expect(dismiss).toHaveBeenCalledTimes(1);
    scroll.scrollTop = 711;
    await flush();
    expect(scroll.scrollTop).toBe(711);
  } finally {
    removeFakeAnimate();
    fixture.module.remove();
  }
});

it.each(["catalog", "owner-replaced", "intent-retired"] as const)(
  "B10 inline document native close does not replay a scroll into %s",
  async (branch) => {
    const fixture = inlineDocumentOwner();
    const { scroll, editor, markdown, originalImage } = fixture;
    const originalClose = HTMLDialogElement.prototype.close;
    const foreign = document.createElement("button");
    document.body.append(foreign);
    const replacement = document.createElement("div");
    replacement.dataset.testid = "editor-scroll-container";
    let live = true;
    const dismiss = vi.fn();
    const catalog = vi.fn();
    let observed = scroll;
    const close = vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
      originalClose.call(this);
      observed.scrollTop = 62;
      if (branch === "intent-retired") {
        live = false;
        foreign.focus();
      } else editor.focus();
    });
    handlers["vault.readBinary"] = () => ok({ base64: "SU1BR0U=" });
    const overlay = {
      origin: editor,
      isCurrent: () => live,
      canRead: () => live,
      onBeginClose: () => true,
      onDismiss: dismiss,
      onCatalog: catalog,
    };
    try {
      await show(view("shots/a.png", vaultName, 100, undefined, overlay));
      await waitFor(() => expectPng(cover()?.getAttribute("src"), "SU1BR0U="));
      if (branch === "owner-replaced") {
        markdown.append(replacement);
        replacement.append(editor);
        scroll.remove();
        replacement.scrollTop = 515;
        observed = replacement;
      }
      if (branch === "catalog") await act(() => button("返回图片目录").click());
      else await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
      expect(close).toHaveBeenCalledTimes(1);
      expect(observed.scrollTop).toBe(62);
      expect(editor.contains(originalImage)).toBe(true);
      if (branch === "intent-retired") {
        expect(document.activeElement).toBe(foreign);
        expect(dismiss).not.toHaveBeenCalled();
        expect(catalog).not.toHaveBeenCalled();
      } else if (branch === "catalog") {
        expect(catalog).toHaveBeenCalledTimes(1);
        expect(dismiss).not.toHaveBeenCalled();
      } else {
        expect(scroll.scrollTop).toBe(1439);
        expect(dismiss).toHaveBeenCalledTimes(1);
        expect(catalog).not.toHaveBeenCalled();
      }
    } finally {
      foreign.remove();
      fixture.module.remove();
    }
  },
);

it.each([true, false])(
  "B10 document origin initially covered by the resource menu keeps only its live reader on close (menu released: %s)",
  async (released) => {
    const { module, scroll, editor } = inlineDocumentOwner();
    const dismiss = vi.fn();
    const originalClose = HTMLDialogElement.prototype.close;
    const close = vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
      originalClose.call(this);
      editor.focus();
      scroll.scrollTop = 62;
    });
    // The real modal resource menu may still mark the origin aria-hidden at the
    // moment its async Open handoff mounts the viewer. This is temporary
    // accessibility state, not replacement of the editor, scroll owner or note.
    module.setAttribute("aria-hidden", "true");
    handlers["vault.readBinary"] = () => ok({ base64: "SU1BR0U=" });
    const overlay = {
      origin: editor,
      isCurrent: () => true,
      canRead: () => true,
      onBeginClose: () => true,
      onDismiss: dismiss,
      onCatalog: vi.fn(),
    };
    try {
      await show(view("shots/a.png", vaultName, 100, undefined, overlay));
      await waitFor(() => expectPng(cover()?.getAttribute("src"), "SU1BR0U="));
      if (released) module.removeAttribute("aria-hidden");
      // Use the latest real scroll, not the opening snapshot, and do not
      // ever restore a still-inaccessible or retired source.
      scroll.scrollTop = 1211;
      await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
      await waitFor(() => expect(dismiss).toHaveBeenCalledTimes(1));
      expect(scroll.scrollTop).toBe(released ? 1211 : 62);
    } finally {
      close.mockRestore();
      module.remove();
    }
  },
);

it.each(["dismiss", "catalog", "retired", "replaced"] as const)(
  "B10 the original document model receives only its current ordinary close (%s)",
  async (kind) => {
    const fixture = inlineDocumentOwner();
    const { scroll, editor, markdown, originalImage } = fixture;
    const successor = document.createElement("button");
    document.body.append(successor);
    const replacement = document.createElement("div");
    replacement.dataset.testid = "editor-scroll-container";
    let current = true;
    const dismiss = vi.fn();
    const catalog = vi.fn();
    const restoreFocus = vi.fn(() => {
      editor.focus();
      // Model a browser's selection reveal at the owner-provided synchronous
      // focus boundary. The actual PM selection is tested in the editor suite.
      scroll.scrollTop = 62;
      return true;
    });
    handlers["vault.readBinary"] = () => ok({ base64: "SU1BR0U=" });
    const overlay = {
      origin: editor,
      restoreFocus,
      isCurrent: () => current,
      canRead: () => current,
      onBeginClose: () => true,
      onDismiss: dismiss,
      onCatalog: catalog,
    };
    try {
      await show(view("shots/a.png", vaultName, 100, undefined, overlay));
      await waitFor(() => expectPng(cover()?.getAttribute("src"), "SU1BR0U="));
      if (kind === "retired") {
        current = false;
        successor.focus();
      } else if (kind === "replaced") {
        markdown.append(replacement);
        replacement.append(editor);
        scroll.remove();
        replacement.scrollTop = 518;
      }
      if (kind === "catalog") await act(() => button("返回图片目录").click());
      else await act(() => detailPane().dispatchEvent(new Event("cancel", { cancelable: true })));
      expect(editor.contains(originalImage)).toBe(true);
      if (kind === "dismiss") {
        expect(restoreFocus).toHaveBeenCalledTimes(1);
        expect(scroll.scrollTop).toBe(1439);
        expect(document.activeElement).toBe(editor);
        expect(dismiss).toHaveBeenCalledTimes(1);
      } else {
        expect(restoreFocus).not.toHaveBeenCalled();
        if (kind === "catalog") expect(catalog).toHaveBeenCalledTimes(1);
        if (kind === "retired") {
          expect(document.activeElement).toBe(successor);
          expect(dismiss).not.toHaveBeenCalled();
        }
        if (kind === "replaced") expect(replacement.scrollTop).toBe(518);
      }
    } finally {
      successor.remove();
      fixture.module.remove();
    }
  },
);

it("B10 replacing the same-Vault image aborts its pending binary read without cancelling the new image", async () => {
  const old = Promise.withResolvers<Response>();
  const next = Promise.withResolvers<Response>();
  let oldSignal: AbortSignal | null | undefined;
  let nextSignal: AbortSignal | null | undefined;
  const aborted = vi.fn();
  handlers["vault.readBinary"] = (input, signal) => {
    if (input.path === "shots/a.png") {
      oldSignal = signal;
      signal?.addEventListener(
        "abort",
        () => {
          aborted();
          old.reject(signal.reason);
        },
        { once: true },
      );
      return old.promise;
    }
    nextSignal = signal;
    return next.promise;
  };
  try {
    await show(view("shots/a.png"));
    const oldClient = currentImageClient();
    await waitFor(() => expect(oldSignal?.aborted).toBe(false));
    const lifetime = browserSessionLifetime(fixtureEndpoint(vaultName))!.signal;
    await show(view("shots/b.png"));
    await waitFor(() => expect(nextSignal?.aborted).toBe(false));
    expect(lifetime.aborted).toBe(false);
    expect(browserSessionLifetime(fixtureEndpoint(vaultName))?.signal).toBe(lifetime);
    expect(oldSignal?.aborted).toBe(true);
    expect(aborted).toHaveBeenCalledOnce();
    await act(() => next.resolve(ok({ base64: "NEWW" })));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), "NEWW"));
    expect(nextSignal?.aborted).toBe(false);
    expect(recallImage(oldClient, "shots/a.png", 100, 7)).toBeUndefined();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(readsOf()).toEqual(["shots/a.png", "shots/b.png"]);
  } finally {
    old.resolve(ok({ base64: "LATE" }));
    next.resolve(ok({ base64: "NEWW" }));
  }
});

it.each(["listing", "thumbnail"] as const)(
  "B10 leaving the image catalog aborts its pending %s without reading further pages or thumbnails",
  async (phase) => {
    const pending = Promise.withResolvers<Response>();
    let pendingSignal: AbortSignal | null | undefined;
    let nextSignal: AbortSignal | null | undefined;
    const aborted = vi.fn();
    function waitForOld(signal?: AbortSignal | null) {
      pendingSignal = signal;
      signal?.addEventListener(
        "abort",
        () => {
          aborted();
          pending.reject(signal.reason);
        },
        { once: true },
      );
      return pending.promise;
    }
    handlers["vault.list"] = (input, signal) => {
      if (phase === "listing") {
        if (input.cursor === "page-2") return waitForOld(signal);
        return ok({ entries: [entry("a.png")], nextCursor: "page-2" });
      }
      return ok({ entries: [entry("a.png"), entry("b.png")] });
    };
    handlers["vault.readBinary"] = (input, signal) => {
      if (input.path === "next/c.png") {
        nextSignal = signal;
        return ok({ base64: "NEWW" });
      }
      // The first read is the real detail, the second would be its first catalog tile.
      if (phase === "thumbnail" && readsOf().length === 2) return waitForOld(signal);
      return ok({ base64: "REVUQUlM" });
    };
    try {
      await show(view());
      await waitFor(() => expectPng(cover()?.getAttribute("src"), "REVUQUlM"));
      const lifetime = browserSessionLifetime(fixtureEndpoint(vaultName))!.signal;
      await act(async () => button("返回图片目录").click());
      await waitFor(() => expect(pendingSignal?.aborted).toBe(false));
      const listings = calls.filter((call) => call.capability === "vault.list").map((call) => call.input.cursor);
      expect(listings).toEqual(phase === "listing" ? [undefined, "page-2"] : [undefined]);
      await show(view("next/c.png"));
      await waitFor(() => expectPng(cover()?.getAttribute("src"), "NEWW"));
      expect(lifetime.aborted).toBe(false);
      expect(pendingSignal?.aborted).toBe(true);
      expect(aborted).toHaveBeenCalledOnce();
      expect(nextSignal?.aborted).toBe(false);
      expect(calls.filter((call) => call.capability === "vault.list").map((call) => call.input.cursor)).toEqual(
        listings,
      );
      expect(readsOf()).toEqual(
        phase === "listing" ? ["shots/a.png", "next/c.png"] : ["shots/a.png", "shots/a.png", "next/c.png"],
      );
      expect(container.querySelector('[data-testid="image-catalog"]')).toBeNull();
      expect(container.querySelector('[role="alert"]')).toBeNull();
    } finally {
      pending.resolve(
        ok(phase === "listing" ? { entries: [entry("b.png")], nextCursor: "page-3" } : { base64: "LATE" }),
      );
    }
  },
);

// Four deterministic 1x1 RGBA PNGs, different synthetic pixels, equal 73-byte files.
const PNG_BYTES = 73;
const OLD_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/ABRQtP8DrAIYZiLW8gAAAABJRU5ErkJggg==";
const NEW_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/ALRQFP8E7AIYOD6V6QAAAABJRU5ErkJggg==";
const THUMB_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/AEa0PP8EsAI2IBBZmgAAAABJRU5ErkJggg==";
const OTHER_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/ADxGtP8ELgI26w/8fQAAAABJRU5ErkJggg==";

// The EngineProvider really replaces its keyed EngineSession here. Retain the
// Vault, path and observed file metadata so only the live client identity changes.
it("B10 a new EngineSession never presents an earlier decoded image with identical metadata before its own read", async () => {
  expect(atob(OLD_IMAGE).length).toBe(PNG_BYTES);
  expect(atob(NEW_IMAGE).length).toBe(PNG_BYTES);
  expect(OLD_IMAGE).not.toBe(NEW_IMAGE);
  const pending = Promise.withResolvers<Response>();
  handlers["vault.readBinary"] = () => (readsOf().length === 1 ? ok({ base64: OLD_IMAGE }) : pending.promise);
  const path = "shots/a.png";
  const first = { vaultId: vaultName, path, serial: 1, origin: null, consume: consumeOnce() };
  try {
    await show(view(path, vaultName, PNG_BYTES, first));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), OLD_IMAGE));
    const previous = currentImageClient();
    endpoints.delete(vaultName);
    await show(view(path, vaultName, PNG_BYTES, { ...first, serial: 2, consume: consumeOnce() }));
    expect(currentImageClient()).not.toBe(previous);
    await waitFor(() => expect(readsOf()).toEqual([path, path]));
    expect(detailPane().open).toBe(true);
    expect(cover()).toBeNull();
    expectImagesReleased();
    await act(() => pending.resolve(ok({ base64: NEW_IMAGE })));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), NEW_IMAGE));
    expect(readsOf()).toEqual([path, path]);
  } finally {
    pending.resolve(ok({ base64: NEW_IMAGE }));
  }
});

it("B10 same-connection catalog cover remains immediately reusable while the physical detail read is pending", async () => {
  const pending = Promise.withResolvers<Response>();
  const path = "shots/a.png";
  let aReads = 0;
  handlers["vault.readBinary"] = (input) => {
    if (input.path !== path) return ok({ base64: OTHER_IMAGE });
    aReads++;
    return aReads === 1 ? ok({ base64: OLD_IMAGE }) : aReads === 2 ? ok({ base64: THUMB_IMAGE }) : pending.promise;
  };
  handlers["vault.list"] = () => ok({ entries: [entry("a.png", PNG_BYTES)] });
  try {
    await show(view(path, vaultName, PNG_BYTES));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), OLD_IMAGE));
    const client = currentImageClient();
    await act(() => button("返回图片目录").click());
    await waitFor(() => expectPng(tile("a.png").querySelector("img")?.getAttribute("src"), THUMB_IMAGE));
    await show(view("shots/b.png", vaultName, PNG_BYTES));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), OTHER_IMAGE));
    await show(view(path, vaultName, PNG_BYTES));
    expect(currentImageClient()).toBe(client);
    await waitFor(() => expect(aReads).toBe(3));
    await expectPng(cover()?.getAttribute("src"), THUMB_IMAGE);
    await act(() => pending.resolve(ok({ base64: NEW_IMAGE })));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), NEW_IMAGE));
    expect(aReads).toBe(3);
  } finally {
    pending.resolve(ok({ base64: NEW_IMAGE }));
  }
});

it("B10 a late read from the old client never becomes the replacement connection cover", async () => {
  const outgoing = Promise.withResolvers<Response>();
  const replacement = Promise.withResolvers<Response>();
  let oldSignal: AbortSignal | null | undefined;
  handlers["vault.readBinary"] = (_input, signal) => {
    if (readsOf().length === 1) {
      oldSignal = signal;
      return outgoing.promise;
    }
    return replacement.promise;
  };
  try {
    await show(view("shots/a.png", vaultName, PNG_BYTES));
    const previous = currentImageClient();
    await waitFor(() => expect(oldSignal?.aborted).toBe(false));
    endpoints.delete(vaultName);
    await show(view("shots/a.png", vaultName, PNG_BYTES));
    expect(currentImageClient()).not.toBe(previous);
    await waitFor(() => expect(readsOf()).toEqual(["shots/a.png", "shots/a.png"]));
    expect(oldSignal?.aborted).toBe(true);
    await act(() => outgoing.resolve(ok({ base64: OLD_IMAGE })));
    await flush();
    expect(cover()).toBeNull();
    await act(() => replacement.resolve(ok({ base64: NEW_IMAGE })));
    await waitFor(() => expectPng(cover()?.getAttribute("src"), NEW_IMAGE));
    expect(readsOf()).toHaveLength(2);
    expect(recallImage(previous, "shots/a.png", PNG_BYTES, 7)).toBeUndefined();
  } finally {
    outgoing.resolve(ok({ base64: OLD_IMAGE }));
    replacement.resolve(ok({ base64: NEW_IMAGE }));
  }
});

it("B10 the decoded handoff has six entries globally and independent real EngineClient owners", () => {
  const firstImage = new Blob(["ONE"]);
  const secondImage = new Blob(["TWO"]);
  const latest = new Blob(["LATEST"]);
  const endpoint = fixtureEndpoint(vaultName);
  const first = new EngineClient(endpoint);
  const second = new EngineClient(endpoint);
  const path = "shots/same.png";
  rememberImage(first, path, 100, 7, firstImage);
  expect(recallImage(second, path, 100, 7)).toBeUndefined();
  rememberImage(second, path, 100, 7, secondImage);
  expect(recallImage(first, path, 100, 7)).toBe(firstImage);
  expect(recallImage(second, path, 100, 7)).toBe(secondImage);
  const extras = Array.from({ length: 5 }, (_, index) => ({
    client: index % 2 === 0 ? first : second,
    path: `shots/extra-${index}.png`,
    src: new Blob(["EXTRA" + index]),
  }));
  for (const extra of extras) rememberImage(extra.client, extra.path, 100, 7, extra.src);
  // Seven new entries across the two still-existing clients. Only the six
  // newest remain; the capacity is not multiplied per client.
  expect(recallImage(first, path, 100, 7)).toBeUndefined();
  expect(recallImage(second, path, 100, 7)).toBe(secondImage);
  for (const extra of extras) expect(recallImage(extra.client, extra.path, 100, 7)).toBe(extra.src);
  rememberImage(second, path, 100, 7, latest);
  rememberImage(first, "shots/new.png", 100, 7, new Blob(["NEW"]));
  expect(recallImage(extras[0]!.client, extras[0]!.path, 100, 7)).toBeUndefined();
  expect(recallImage(second, path, 100, 7)).toBe(latest);
});

it("B10 session invalidation retires mounted bytes and aborts stale completions on the same connection", async () => {
  const pending = Promise.withResolvers<Response>();
  handlers["vault.readBinary"] = () =>
    readsOf().length === 1 ? ok({ base64: OLD_IMAGE }) : readsOf().length === 2 ? pending.promise : fail("访问已撤回");
  try {
    await show(view());
    await waitFor(() => expectPng(cover()?.src, OLD_IMAGE));
    const client = currentImageClient();
    const url = cover()!.src;
    await act(() =>
      client.observeSession({
        id: "policy-change",
        vaultId: vaultName,
        type: "knowledge.policyChanged",
        payload: {},
        at: new Date(0).toISOString(),
      }),
    );
    expectRetired(url);
    expect(cover()).toBeNull();
    expect(recallImage(client, "shots/a.png", 100, 7)).toBeUndefined();
    await waitFor(() => expect(readsOf()).toHaveLength(2));
    await act(() => client.observeSession());
    await act(() => pending.resolve(ok({ base64: NEW_IMAGE })));
    await waitFor(() => expect(container.querySelector('[data-testid="file-image-error"]')).not.toBeNull());
    expect(cover()).toBeNull();
    expectImagesReleased();
    expect(recallImage(client, "shots/a.png", 100, 7)).toBeUndefined();
  } finally {
    pending.resolve(ok({ base64: NEW_IMAGE }));
  }
});

it("B10 replaces the open catalog before listing through a different connection to the same vault", async () => {
  await openCatalog([entry("a.png"), entry("b.png")]);
  await waitFor(() => expect(tile("b.png").querySelector("img")).not.toBeNull());
  const oldUrls = tiles().map((item) => item.querySelector("img")!.src);
  const previous = currentImageClient();
  const before = readsOf().length;
  const pending = Promise.withResolvers<Response>();
  handlers["vault.readBinary"] = () => ok({ base64: NEW_IMAGE });
  handlers["vault.list"] = () => pending.promise;
  endpoints.delete(vaultName);
  try {
    await show(view());
    expect(currentImageClient()).not.toBe(previous);
    // EngineProvider mounts a fresh detail pane on a new connection.
    await waitFor(() => expectPng(cover()?.src, NEW_IMAGE));
    oldUrls.forEach(expectRetired);
    await act(() => button("返回图片目录").click());
    expect(tiles()).toHaveLength(0);
    expectImagesReleased();
    await act(() => pending.resolve(ok({ entries: [entry("c.png")] })));
    await waitFor(() => expect(tile("c.png").querySelector("img")).not.toBeNull());
    expect(readsOf().slice(before)).toEqual(["shots/a.png", "shots/c.png"]);
  } finally {
    pending.resolve(ok({ entries: [] }));
  }
});

it("B10 rejects corrupt base64 without allocating an image, then retries the same file", async () => {
  handlers["vault.readBinary"] = () => ok({ base64: "not%bytes" });
  await show(view());
  await waitFor(() => expect(button("重新读取")).toBeDefined());
  expectImagesReleased();
  handlers["vault.readBinary"] = () => ok({ base64: NEW_IMAGE });
  await act(() => button("重新读取").click());
  await waitFor(() => expectPng(cover()?.src, NEW_IMAGE));
});

it.each(["engine.closing", "plugin.stateChanged"] as const)(
  "B10 %s releases the open image without starting another read",
  async (type) => {
    handlers["vault.readBinary"] = () => ok({ base64: OLD_IMAGE });
    await show(view());
    await waitFor(() => expectPng(cover()?.src, OLD_IMAGE));
    const client = currentImageClient();
    const previous = cover()!.src;
    const base = { id: "stop", vaultId: vaultName, at: new Date(0).toISOString() };
    await act(() =>
      client.observeSession(
        type === "engine.closing"
          ? { ...base, type, payload: {} }
          : { ...base, type, payload: { id: "notes", state: "disabled" } },
      ),
    );
    expectRetired(previous);
    expect(readsOf()).toHaveLength(1);
    expect(cover()).toBeNull();
    expectImagesReleased();
    if (type === "plugin.stateChanged") {
      handlers["vault.readBinary"] = () => ok({ base64: NEW_IMAGE });
      await act(() =>
        client.observeSession({ ...base, id: "active", type, payload: { id: "notes", state: "active" } }),
      );
      await waitFor(() => expectPng(cover()?.src, NEW_IMAGE));
      expect(readsOf()).toHaveLength(2);
    }
  },
);
