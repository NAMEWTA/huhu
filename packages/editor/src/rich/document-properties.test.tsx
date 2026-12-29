// @vitest-environment jsdom
import { fireEvent, render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import * as Y from "yjs";
import type { LocalDocProvider } from "../host/hocuspocus-provider";
import { readFmRegionWithError } from "../vendor/open-knowledge/core/src/bridge/frontmatter-region";
import type { PropertyKeys } from "@/components/property-rows-contract";
import { DocumentProperties } from "./DocumentProperties";

const observedKeys = vi.hoisted(() => vi.fn<(keys: PropertyKeys) => void>());
const readAtEntry = vi.hoisted(() => vi.fn());
vi.mock("@/components/DeferredPropertyPanel", () => ({
  DeferredPropertyPanel: ({ readOnlyKeys }: { readOnlyKeys: PropertyKeys }) => {
    observedKeys(readOnlyKeys);
    return <input onFocus={readAtEntry} onPointerDown={readAtEntry} onClick={readAtEntry} />;
  },
  DeferredReadonlyPropertyPanel: ({ managedKeys }: { managedKeys: PropertyKeys }) => {
    observedKeys(managedKeys);
    return <button>属性</button>;
  },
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

test("受管键由已保存的头部延迟解析，显式空键和纯正文都不触发解析", () => {
  const document = new Y.Doc();
  document.getText("source").insert(0, "---\nhuhu:\n  kind: wiki\n---\nDraft");
  const saved = "---\nhuhu:\n  kind: memory\n---\nBody";
  const provider = { document, settleNow: vi.fn() } as unknown as LocalDocProvider;
  const props = {
    provider,
    composing: { current: false },
    chinese: true,
    managedKeys: undefined,
    persistedSource: saved,
  };
  const view = render(<DocumentProperties {...props} readOnly={false} />);
  try {
    const keys = observedKeys.mock.lastCall?.[0];
    if (typeof keys !== "function") throw new Error("缺少已保存属性的延迟读取");
    const read = vi.fn(readFmRegionWithError);
    expect(keys(read)).toEqual(["huhu", "memory"]);
    expect(read).toHaveBeenCalledExactlyOnceWith(saved);
    view.rerender(<DocumentProperties {...props} readOnly />);
    expect(observedKeys.mock.lastCall?.[0]).toBe(keys);
    const explicit: readonly string[] = [];
    view.rerender(<DocumentProperties {...props} readOnly managedKeys={explicit} />);
    expect(observedKeys.mock.lastCall?.[0]).toBe(explicit);
    view.rerender(<DocumentProperties {...props} readOnly={false} persistedSource="Body" />);
    expect(observedKeys.mock.lastCall?.[0]).toEqual([]);
  } finally {
    view.unmount();
    document.destroy();
  }
});
