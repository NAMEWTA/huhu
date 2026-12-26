// @vitest-environment jsdom
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { RichEditorPort } from "../src/rich/RichMarkdownEditor";
import "./vendor-jsdom-setup";

const transfer = vi.hoisted(() => {
  let release!: () => void;
  const held = new Promise<void>((done) => {
    release = done;
  });
  let signalRequest!: () => void;
  const demand = new Promise<void>((done) => {
    signalRequest = done;
  });
  return { held, release, demand, signalRequest, requested: vi.fn(), loaded: vi.fn() };
});
// Intercept the existing, real exporter, not a new implementation-specific gate.
// Resolving it evaluates the ordinary CodeMirror module and installs its original NodeView.
vi.mock("../src/vendor/open-knowledge/app/src/editor/extensions/RawMdxFallbackCMView", async (original) => {
  transfer.requested();
  transfer.signalRequest();
  await transfer.held;
  const mod =
    await original<typeof import("../src/vendor/open-knowledge/app/src/editor/extensions/RawMdxFallbackCMView")>();
  transfer.loaded();
  return mod;
});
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

test("a cold broken document mounts its ordinary real Notes editor, saves and undoes input while the enhanced MDX module stays pending", async () => {
  const pool = "notes-direct-raw-held-owner";
  const source = "# Before\n\ntext </Bar> more\n\n**After**\n";
  const sent = vi.fn();
  const port: { current: RichEditorPort | null } = { current: null };
  const host = document.createElement("div");
  document.body.append(host);
  let cancelRender = false;
  let unmount: (() => void) | undefined;
  // A production static import of the native block must not strand the test loader.
  // Start both real imports; assert user-facing DOM before the independently-held response.
  const mounted = Promise.all([import("../src/rich/OkRoot"), import("../src/rich/RichMarkdownEditor")]).then(
    ([{ OkRoot }, { RichMarkdownEditor }]) => {
      if (cancelRender) return;
      const view = render(
        <OkRoot poolKey={pool}>
          <RichMarkdownEditor
            docName={pool}
            value={source}
            onChange={sent}
            onPort={(p) => {
              port.current = p;
            }}
            properties={false}
          />
          <button type="button" data-leave-raw="">
            Leave the note
          </button>
        </OkRoot>,
        { container: host },
      );
      unmount = view.unmount;
    },
  );
  // An early import error is distinct from a stalled optional asset.
  let importFailure: unknown;
  void mounted.catch((error: unknown) => {
    importFailure = error;
  });
  try {
    // Cold transformation of the original vendor tree is test setup, not application
    // readiness. Begin the same 2-second DOM witness only once the real exporter asks
    // for its response. An early source/import failure remains a distinct failure.
    let cancelAdmission: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        transfer.demand,
        mounted.then(() => transfer.demand),
        new Promise<never>((_, reject) => {
          cancelAdmission = setTimeout(
            () => reject(new Error("The original raw-module request was not observed")),
            35_000,
          );
        }),
      ]);
    } finally {
      if (cancelAdmission !== undefined) clearTimeout(cancelAdmission);
    }
    expect(transfer.requested).toHaveBeenCalledTimes(1);
    const rich = () => host.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');
    await waitFor(
      () => {
        if (importFailure) throw importFailure;
        expect(
          rich()?.querySelector("h1")?.textContent,
          "the real editor must mount before the enhanced block response",
        ).toBe("Before");
      },
      { timeout: 2_000 },
    );
    expect(rich()?.querySelector("strong")?.textContent).toBe("After");
    const pm = rich()?.querySelector<HTMLElement>('[data-raw-pm-source][contenteditable="true"]');
    expect(pm?.getAttribute("aria-label")).toMatch(/\S/u);
    expect(pm?.textContent).toBe("text </Bar> more");
    expect(host.querySelector(".raw-mdx-fallback-wrapper .cm-content")).toBeNull();
    expect(transfer.loaded).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    if (!pm) throw Error("The real writable ProseMirror contentDOM is absent");
    const latest = () => sent.mock.calls.at(-1)?.[0];
    act(() => {
      pm.focus();
      const selection = document.getSelection();
      const range = document.createRange();
      range.selectNodeContents(pm);
      range.collapse(false);
      selection?.removeAllRanges();
      selection?.addRange(range);
      const text = document.createTreeWalker(pm, NodeFilter.SHOW_TEXT).nextNode();
      if (!(text instanceof Text)) throw Error("The bound raw document text is missing");
      text.appendData(" 原位输入");
      fireEvent.input(pm, { data: " 原位输入", inputType: "insertText" });
    });
    await waitFor(() => expect(latest()).toContain("text </Bar> more 原位输入"), { timeout: 3_000 });
    expect(port.current).not.toBeNull();
    await act(async () => {
      port.current?.undo();
    });
    await waitFor(() => expect(latest()).not.toContain("原位输入"));
    await act(async () => {
      port.current?.redo();
    });
    await waitFor(() => expect(latest()).toContain("原位输入"));
    act(() => {
      pm.focus();
    });
    fireEvent.compositionStart(pm, { data: "汉" });
    await act(async () => {
      transfer.release();
    });
    await waitFor(() => expect(transfer.loaded).toHaveBeenCalledTimes(1));
    expect(rich()?.querySelector("[data-raw-pm-source]")).toBe(pm);
    expect(host.querySelector(".raw-mdx-fallback-wrapper .cm-content")).toBeNull();
    fireEvent.compositionEnd(pm, { data: "汉" });
    const next = host.querySelector<HTMLElement>("[data-leave-raw]");
    if (!next) throw Error("Missing real focus target");
    act(() => {
      next.focus();
    });
    await waitFor(() =>
      expect(host.querySelector(".raw-mdx-fallback-wrapper .cm-content")?.textContent).toContain("原位输入"),
    );
    expect(document.activeElement).toBe(next);
    expect(transfer.requested).toHaveBeenCalledTimes(1);
  } finally {
    cancelRender = true;
    transfer.release();
    await mounted.catch(() => undefined);
    unmount?.();
    host.remove();
    const { releaseDocumentProviders } = await import("../src/host/document-provider-lifetime");
    releaseDocumentProviders(pool);
  }
}, 45_000);
