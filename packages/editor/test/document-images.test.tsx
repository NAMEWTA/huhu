// @vitest-environment jsdom
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DocumentProvider } from "../src/host/document-context";
import { OkRoot } from "../src/rich/OkRoot";
import { releaseDocumentProviders } from "../src/host/document-provider-lifetime";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { BareImg } from "../src/vendor/open-knowledge/app/src/editor/components/Image";
import "./vendor-jsdom-setup";

vi.mock("@/lib/i18n", async () => {
  const { i18n } = await import("@lingui/core");
  i18n.load("en", {});
  i18n.activate("en");
  return { i18n };
});
vi.mock("@/lib/activate-locale", () => ({ dynamicActivate: async () => undefined, getRequestedLocale: () => "en" }));
vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: { workerSrc: "test-worker" } }));

const createObjectURL = vi.fn<(blob: Blob) => string>();
const revokeObjectURL = vi.fn<(url: string) => void>();
const transparentPixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const bytes = new Blob([Uint8Array.from(atob(transparentPixel), (char) => char.charCodeAt(0))], { type: "image/png" });

beforeEach(() => {
  createObjectURL
    .mockReset()
    .mockImplementation(() => `blob:http://localhost/attachment-${createObjectURL.mock.calls.length}`);
  revokeObjectURL.mockReset();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL = createObjectURL;
      static override revokeObjectURL = revokeObjectURL;
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

test("Notes 宿主的编辑及阅读视图从笔记目录读取 Markdown 和 Wiki 附图，重开后仍可显示", async () => {
  const path = "手册/条目.md";
  const markdown =
    "![粘贴的图片](attachments/局域网%20图.png)\n\n![参考图片][asset]\n\n[asset]: ../images/guide.png\n\n![[attachments/wiki%20图.png|Wiki 附图]]\n";
  const read = vi.fn(async (_path: string, _signal: AbortSignal) => bytes);
  const documentHost = { inlineImages: { documentPath: path, read } };
  const poolKey = "test-local-image-document";
  const surface = (mode: "rich" | "read") => (
    <OkRoot poolKey={poolKey} documentHost={documentHost}>
      <RichMarkdownEditor docName="手册/条目" value={markdown} mode={mode} onChange={vi.fn()} />
    </OkRoot>
  );

  try {
    for (const mode of ["rich", "read"] as const) {
      const previousReads = read.mock.calls.length;
      const view = render(surface(mode));
      try {
        for (const alt of ["粘贴的图片", "参考图片", "Wiki 附图"]) {
          const image = await waitFor(() => {
            const element = view.container.querySelector(`.ProseMirror img[alt="${alt}"]`);
            expect(element?.getAttribute("src")).toMatch(/^blob:/);
            return element!;
          });
          fireEvent.load(image);
          expect(image.hasAttribute("hidden")).toBe(false);
        }
        expect(
          read.mock.calls
            .slice(previousReads)
            .map(([path]) => path)
            .sort(),
        ).toEqual(["images/guide.png", "手册/attachments/wiki%20图.png", "手册/attachments/局域网 图.png"]);
      } finally {
        view.unmount();
      }
    }
    expect(revokeObjectURL.mock.calls.map(([url]) => url).sort()).toEqual(
      createObjectURL.mock.results.map(({ value }) => value).sort(),
    );
  } finally {
    releaseDocumentProviders(poolKey);
  }
});

test("源地址、笔记和连接改变时取消旧请求，忽略迟到结果并回收已显示的 URL", async () => {
  const delayed = Promise.withResolvers<Blob>();
  const read = vi.fn((path: string, _signal: AbortSignal) =>
    path.endsWith("first.png") ? delayed.promise : Promise.resolve(bytes),
  );
  const reconnect = vi.fn(async (_path: string, _signal: AbortSignal) => bytes);
  const first = { inlineImages: { documentPath: "a/one.md", read } };
  const next = { inlineImages: { documentPath: "b/two.md", read } };
  const replacement = { inlineImages: { documentPath: "b/two.md", read: reconnect } };
  const image = (host: typeof first, src: string) => (
    <DocumentProvider host={host}>
      <BareImg src={src} alt="附图" />
    </DocumentProvider>
  );

  const view = render(image(first, "first.png"));
  const src = () => view.container.querySelector("img")?.getAttribute("src");
  expect(src()).toBeNull();
  await waitFor(() => expect(read).toHaveBeenCalledWith("a/first.png", expect.any(AbortSignal)));
  view.rerender(image(first, "second.png"));
  expect(read.mock.calls[0]?.[1].aborted).toBe(true);
  await waitFor(() => expect(src()).toBe("blob:http://localhost/attachment-1"));
  await act(async () => delayed.resolve(bytes));
  expect(createObjectURL).toHaveBeenCalledTimes(1);

  view.rerender(image(next, "second.png"));
  expect(src()).toBeNull();
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:http://localhost/attachment-1");
  await waitFor(() => expect(src()).toBe("blob:http://localhost/attachment-2"));
  expect(read).toHaveBeenLastCalledWith("b/second.png", expect.any(AbortSignal));

  view.rerender(image(replacement, "second.png"));
  expect(src()).toBeNull();
  await waitFor(() => expect(src()).toBe("blob:http://localhost/attachment-3"));
  expect(reconnect).toHaveBeenCalledWith("b/second.png", expect.any(AbortSignal));
  view.unmount();
  expect(reconnect.mock.calls[0]?.[1].aborted).toBe(true);
  expect(revokeObjectURL.mock.calls.flat()).toEqual([1, 2, 3].map((id) => `blob:http://localhost/attachment-${id}`));
});

test("缺失及拒绝显示原有错误反馈，宿主不处理远程和非 Notes 图片", async () => {
  const read = vi.fn(async (path: string, _signal: AbortSignal) => {
    const code = path.endsWith("missing.png") ? "NOT_FOUND" : "PERMISSION_DENIED";
    throw Object.assign(new Error(code), { code });
  });
  const nativeRead = vi.fn(async () => bytes);
  const view = render(
    <>
      <DocumentProvider host={{ inlineImages: { documentPath: "notes/doc.md", read } }}>
        <BareImg src="missing.png" alt="已丢失的附件" />
        <BareImg src="private.png" alt="不可读的附件" />
        <BareImg src="../../outside.png" alt="越界引用" />
        <BareImg src="https://example.com/public.png" srcset="https://example.com/public@2x.png 2x" alt="公网" />
        <BareImg src="//example.com/public.png" alt="相对协议" />
      </DocumentProvider>
      <BareImg src="/attachments/native.png" alt="无宿主" />
      <DocumentProvider host={{ readAsset: nativeRead }}>
        <BareImg src="/attachments/native.png" alt="桌面" />
      </DocumentProvider>
    </>,
  );
  await waitFor(() => expect(view.container.querySelectorAll('[data-image-error-kind="not-found"]')).toHaveLength(1));
  expect(view.getByRole("img", { name: "Image not found: 已丢失的附件" })).toBeDefined();
  expect(view.getByRole("img", { name: "Image couldn't be displayed: 不可读的附件" })).toBeDefined();
  expect(view.getByRole("img", { name: "Image couldn't be displayed: 越界引用" })).toBeDefined();
  expect(read.mock.calls.map(([path]) => path)).toEqual(["notes/missing.png", "notes/private.png"]);
  expect(nativeRead).not.toHaveBeenCalled();
  expect(createObjectURL).not.toHaveBeenCalled();
  expect(view.container.querySelector('img[alt="公网"]')?.getAttribute("srcset")).toBe(
    "https://example.com/public@2x.png 2x",
  );
  expect(view.container.querySelector('img[alt="相对协议"]')?.getAttribute("src")).toBe("//example.com/public.png");
  for (const alt of ["已丢失的附件", "不可读的附件", "越界引用"])
    expect(view.container.querySelector(`img[alt="${alt}"]`)?.getAttribute("src")).toBeNull();
  for (const alt of ["无宿主", "桌面"])
    expect(view.container.querySelector(`img[alt="${alt}"]`)?.getAttribute("src")).toBe("/attachments/native.png");
});
