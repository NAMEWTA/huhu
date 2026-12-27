// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import type { LocalDocProvider } from "../host/hocuspocus-provider";
import { DocumentProperties } from "./DocumentProperties";

const readAtEntry = vi.hoisted(() => vi.fn());
vi.mock("@/components/DeferredPropertyPanel", () => ({
  DeferredPropertyPanel: () => <input onFocus={readAtEntry} onPointerDown={readAtEntry} onClick={readAtEntry} />,
  DeferredReadonlyPropertyPanel: () => <button>属性</button>,
}));

test("指针、焦点和直接激活属性前读取最新正文，组合输入和只读查看不提前结算", () => {
  const document = new Y.Doc();
  const events: string[] = [];
  const settleNow = () => events.push("正文");
  readAtEntry.mockImplementation(() => events.push("属性"));
  const provider = { document, settleNow } as unknown as LocalDocProvider;
  const composing = { current: false };
  const props = { provider, composing, chinese: true, managedKeys: [] };
  const view = render(<DocumentProperties {...props} readOnly={false} />);
  try {
    const field = view.getByRole("textbox");
    fireEvent.click(field);
    expect(events).toEqual(["正文", "属性"]);
    events.length = 0;
    fireEvent.pointerDown(field);
    fireEvent.focus(field);
    expect(events).toEqual(["正文", "属性", "正文", "属性"]);
    events.length = 0;
    composing.current = true;
    fireEvent.click(field);
    fireEvent.pointerDown(field);
    fireEvent.focus(field);
    expect(events).toEqual(["属性", "属性", "属性"]);
    events.length = 0;
    composing.current = false;
    view.rerender(<DocumentProperties {...props} readOnly />);
    fireEvent.click(view.getByRole("button"));
    fireEvent.pointerDown(view.getByRole("button"));
    fireEvent.focus(view.getByRole("button"));
    expect(events).toEqual([]);
  } finally {
    view.unmount();
    document.destroy();
  }
});
