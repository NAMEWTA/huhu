// @vitest-environment jsdom
import { act, render, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CompactMarkdownInput } from "../src/rich/compact";
import { OkRoot, releaseDocumentProviders } from "../src/rich/OkRoot";
import { RichMarkdownEditor } from "../src/rich/RichMarkdownEditor";
import { getEditorForDoc } from "../src/vendor/open-knowledge/app/src/editor/active-editor";
import { agentInsertFlashKey } from "../src/vendor/open-knowledge/app/src/editor/plugins/agent-insert-flash";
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

test("紧凑输入各自可编辑，代理插入范围高亮只在活动笔记中注册", async () => {
  const poolKey = "agent-highlight-test";
  const view = render(
    <>
      <CompactMarkdownInput id="description" value="正文" onChange={vi.fn()} />
      <CompactMarkdownInput id="comment" value="评论" onChange={vi.fn()} />
      <OkRoot poolKey={poolKey}>
        <RichMarkdownEditor docName="note" value="笔记" onChange={vi.fn()} />
      </OkRoot>
    </>,
  );
  try {
    await waitFor(() => {
      expect(getEditorForDoc("compact-input/description")?.view.dom.textContent).toBe("正文");
      expect(getEditorForDoc("compact-input/comment")?.view.dom.textContent).toBe("评论");
      const note = getEditorForDoc("note");
      expect(note && agentInsertFlashKey.getState(note.state)).toBeTruthy();
    });
    const description = getEditorForDoc("compact-input/description")!;
    const comment = getEditorForDoc("compact-input/comment")!;
    expect(agentInsertFlashKey.getState(description.state)).toBeUndefined();
    expect(agentInsertFlashKey.getState(comment.state)).toBeUndefined();
    await act(async () => {
      description.commands.insertContentAt(1, "新");
    });
    expect(description.getText()).toBe("新正文");
    expect(comment.getText()).toBe("评论");
  } finally {
    view.unmount();
    releaseDocumentProviders(poolKey);
  }
});
