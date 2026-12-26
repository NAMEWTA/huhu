// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { i18n } from "@lingui/core";
import type { SupportedLocale } from "@inkeep/open-knowledge-core/i18n/locales";
import { useEditorLanguage } from "../src/host/use-editor-language";
import { EditorLanguageNotice } from "../src/host/editor-language-notice";

vi.mock("@lingui/core", async (original) => {
  const lib = await original<typeof import("@lingui/core")>();
  return { ...lib, i18n: lib.setupI18n() };
});
const server = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../src/host/locale-catalog-loaders", () => ({ editorCatalog: (locale: string) => server.get(locale) }));
vi.mock("#huhu-editor-locale", () => import("../src/host/hosted-editor-locale"));
function request() {
  let yes!: (v: Record<string, string[]>) => void, no!: (e: Error) => void;
  const promise = new Promise<Record<string, string[]>>((a, b) => {
    yes = a;
    no = b;
  });
  return { promise, yes, no };
}
it("never translates an incomplete first surface, honors the latest language and preserves mounted edits on transfer failure", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container),
    translations: string[] = [];
  const en = request();
  let zh = request();
  server.get.mockImplementation((locale: string) => (locale === "zh-Hans" ? zh.promise : en.promise));
  function Content() {
    const [text, setText] = useState("initial");
    const translated = i18n._("probe-message");
    translations.push(translated);
    return (
      <>
        <span data-copy>{translated}</span>
        <button data-edit onClick={() => setText("typed")}>
          {text}
        </button>
      </>
    );
  }
  function Host({ locale, enabled }: { locale: SupportedLocale; enabled: boolean }) {
    const language = useEditorLanguage(locale, enabled);
    return (
      <section lang={language.active ?? undefined}>
        <EditorLanguageNotice target={locale} ready={language.ready} error={language.error} retry={language.retry} />
        {language.ready ? <Content /> : null}
      </section>
    );
  }
  const render = (locale: SupportedLocale, enabled = true) =>
    act(() =>
      root.render(
        <>
          <Host locale={locale} enabled={enabled} />
          <Host locale={locale} enabled={enabled} />
        </>,
      ),
    );
  const selectors = (s: string) => [...container.querySelectorAll(s)].map((x) => x.textContent);
  try {
    render("zh-Hans", false);
    expect(server.get).not.toHaveBeenCalled();
    expect(translations).toEqual([]);
    render("zh-Hans");
    expect(translations).toEqual([]);
    expect(container.querySelectorAll("[role=status]")).toHaveLength(2);
    render("en");
    await act(async () => {
      en.yes({ "probe-message": ["Verified English"] });
      await en.promise;
    });
    expect(selectors("[data-copy]")).toEqual(["Verified English", "Verified English"]);
    await act(async () => {
      zh.no(new Error("superseded request"));
      await zh.promise.catch(() => undefined);
    });
    expect(selectors("[data-copy]")).toEqual(["Verified English", "Verified English"]);
    expect(container.querySelectorAll("[role=alert]")).toHaveLength(0);
    const edit = container.querySelector<HTMLButtonElement>("[data-edit]")!;
    act(() => edit.click());
    zh = request();
    render("zh-Hans");
    await act(async () => {
      zh.no(new Error("offline"));
      await zh.promise.catch(() => undefined);
    });
    expect(container.querySelectorAll("[role=alert]")).toHaveLength(2);
    expect(selectors("[data-copy]")).toEqual(["Verified English", "Verified English"]);
    expect(edit).toBe(container.querySelector("[data-edit]"));
    expect(edit.textContent).toBe("typed");
    const retryButtons = [...container.querySelectorAll<HTMLButtonElement>("[role=alert] button")];
    expect(retryButtons).toHaveLength(2);
    for (const retry of retryButtons) {
      expect(retry.classList.contains("hu-btn")).toBe(true);
      expect(retry.dataset.controlSize).toBe("compact");
      expect(retry.type).toBe("button");
    }
    zh = request();
    act(() => retryButtons[0]!.click());
    await act(async () => {
      zh.yes({ "probe-message": ["已验证中文"] });
      await zh.promise;
    });
    expect(selectors("[data-copy]")).toEqual(["已验证中文", "已验证中文"]);
    expect(container.querySelectorAll("[role=alert]")).toHaveLength(0);
    render("fr");
    await act(async () => {
      await Promise.resolve();
    });
    expect(selectors("[data-copy]")).toEqual(["Verified English", "Verified English"]);
    expect(edit.textContent).toBe("typed");
    expect(container.querySelector("section")?.lang).toBe("fr");
    expect(translations).not.toContain("probe-message");
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
