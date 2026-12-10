import { expect, test } from "vitest";
import { buildClipboardState } from "../src/vendor/open-knowledge/app/src/editor/clipboard/wysiwyg.ts";

test("描述和评论编辑器复用 Markdown 转换器并各自持有剪贴板视图", () => {
  const description = buildClipboardState();
  const comment = buildClipboardState();
  expect(description.mdManager).toBe(comment.mdManager);
  expect(description.html.serializer).not.toBe(comment.html.serializer);

  const body = description.mdManager.parse("任务 **正文**");
  const reply = comment.mdManager.parse("评论 [[notes/记录.md]]");
  expect(description.mdManager.serialize(body).trim()).toBe("任务 **正文**");
  expect(comment.mdManager.serialize(reply).trim()).toBe("评论 [[notes/记录.md]]");
});
