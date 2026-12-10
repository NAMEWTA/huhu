// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const harness = vi.hoisted(() => ({ calls: [] as { capability: string; input: unknown }[], release: undefined as undefined | (() => void), receipt: undefined as undefined | Promise<void> }));

vi.mock("@huhu/workbench", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@huhu/workbench")>();
  const engine = {
    vaultId: "vault-mail",
    endpoint: { baseUrl: "http://mail-fixture.test", vaultId: "vault-mail", host: { kind: "browser", sessionId: "fixture", draftScopeId: "fixture", generation: "fixture" } },
    call: async (capability: string, input: unknown) => {
      harness.calls.push({ capability, input });
      if (capability === "mail.drafts.removeAttachment") {
        await harness.receipt;
        return { draftId: "d1", revision: "r2", attachments: [{ digest: "b".repeat(64), name: "合同.docx", size: 80, state: "ready" }] };
      }
      return null;
    },
  };
  return { ...actual, useHasCapability: () => true, useEngine: () => engine, useQueryClient: () => ({ invalidateQueries: async () => undefined }) };
});

vi.mock("../src/ui/MailDraftPlans.js", () => ({ MailDraftPlans: () => null }));

const { MailComposer } = await import("../src/ui/MailComposer.js");

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))("react-dom/client") as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  // 收起动画停在半途，直到测试放行。
  harness.calls = [];
  harness.receipt = undefined;
  harness.release = undefined;
  (Element.prototype as unknown as { animate: unknown }).animate = function () {
    return { finished: new Promise<void>((resolve) => (harness.release = resolve)), cancel() {}, finish() {} };
  };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
});

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const click = (element: Element | null | undefined) => act(async () => void (element as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const draft = {
  draftId: "d1",
  revision: "r1",
  accountId: null,
  to: [],
  cc: [],
  bcc: [],
  subject: "报价",
  body: { type: "doc", content: [{ type: "paragraph" }] },
  attachments: [
    { digest: "a".repeat(64), name: "报价.pdf", size: 120, state: "ready" },
    { digest: "b".repeat(64), name: "合同.docx", size: 80, state: "ready" },
  ],
};

test("移除未发送草稿的附件：不弹确认，服务端确认后只做行高收起，收起结束才离开列表", async () => {
  await act(() =>
    root.render(
      <MotionProvider preference="full">
        <MailComposer
          draft={draft as never}
          inline
          accounts={[]}
          initialAccountId={null}
          readOnly={false}
          previousDelivery={false}
          registerLeaveGuard={() => () => undefined}
          onChanged={() => undefined}
          onSenderChange={() => undefined}
          onClose={() => undefined}
          onSent={() => undefined}
        />
      </MotionProvider>,
    ),
  );
  await settle();
  const names = () => Array.from(host.querySelectorAll('[aria-label="已有附件"] li > span')).map((node) => node.textContent?.split(" · ")[0]);
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  const receipt = Promise.withResolvers<void>();
  harness.receipt = receipt.promise;
  expect(host.querySelector(".hu-swipe-row-more")).toBeNull();
  await click(host.querySelector('[aria-label="移除附件 报价.pdf"]'));
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  expect(host.querySelector("[data-collapsing]")).toBeNull();
  await act(() => receipt.resolve());
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(harness.calls.filter(({ capability }) => capability === "mail.drafts.removeAttachment")).toHaveLength(1);
  // 服务端已确认，但这一行还在，正在收起。
  expect(names()).toEqual(["报价.pdf", "合同.docx"]);
  expect(host.querySelector("li.hu-collapsible-row[data-collapsing][inert]")?.textContent).toContain("报价.pdf");
  await act(async () => harness.release?.());
  await settle();
  expect(names()).toEqual(["合同.docx"]);
});
