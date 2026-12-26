// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import {
  archiveViewAssets,
  inspectorViewAssets,
  knowledgeStatusAssets,
  memoryViewAssets,
  rememberViewAssets,
  wikiViewAssets,
} from "../src/ui/knowledge-view-assets.js";

vi.mock("../src/ui/KnowledgeMemory.js", () => ({ KnowledgeMemoryPanel: () => null }));
vi.mock("../src/ui/KnowledgeWiki.js", () => ({ KnowledgeWiki: () => null }));
vi.mock("../src/ui/NoteInspector.js", () => ({ NoteInspector: () => null }));
vi.mock("../src/ui/RememberMemory.js", () => ({ RememberMemory: () => null }));
vi.mock("../src/ui/KnowledgeJobs.js", () => ({ KnowledgeJobs: () => null }));
vi.mock("../src/ui/VaultTextIndex.js", () => ({ VaultTextIndex: () => null }));
vi.mock("../src/ui/NotesArchivePane.js", () => ({ NotesArchivePane: () => null }));

// Vitest does not run Vite's production preload helper. Model just its
// synchronous link insertion and seen URL, keeping real feature caches,
// DOM observations, retries, and all four knowledge view entry points.
vi.mock("../src/ui/archives/archive-styles.js", async (original) => {
  const actual = await original<typeof import("../src/ui/archives/archive-styles.js")>();
  let seen = false;
  return {
    ...actual,
    withNotesStyles: (assets: Parameters<typeof actual.withNotesStyles>[0], failure: string) =>
      actual.withNotesStyles(
        {
          ...assets,
          load() {
            if (seen) return assets.load();
            seen = true;
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = "/assets/knowledge-surfaces-synthetic.css";
            link.nonce = "owned";
            document.head.append(link);
            return new Promise<never>((_, reject) => {
              link.addEventListener("error", () => reject(new Error("preload failed")), { once: true });
            });
          },
        },
        failure,
      ),
  };
});

function skin() {
  const links = document.head.querySelectorAll<HTMLLinkElement>('link[href$="knowledge-surfaces-synthetic.css"]');
  expect(links).toHaveLength(1);
  return links[0]!;
}
function settle(link: HTMLLinkElement, outcome: "load" | "error") {
  Object.defineProperty(link, "sheet", { value: { disabled: false } });
  link.dispatchEvent(new Event(outcome));
}

test("知识面板共用一次首开和一次在途恢复，记忆嵌套表单与独立检查器均不可越过失败样式", async () => {
  const views = [memoryViewAssets, rememberViewAssets, inspectorViewAssets, wikiViewAssets];
  const gated = () => {
    for (const view of views) {
      expect(view.ready()).toBe(false);
      expect(view.peek()).toBeUndefined();
    }
  };
  const initial = document.head.lastElementChild;
  const first = Promise.allSettled(views.map((view) => view.load()));
  const original = skin();
  try {
    expect(original.previousElementSibling).toBe(initial);
    await Promise.all([archiveViewAssets.load(), knowledgeStatusAssets.load()]);
    expect(archiveViewAssets.ready()).toBe(true);
    gated();
    settle(original, "error");
    for (const result of await first) expect(result.status).toBe("rejected");
    gated();

    const again = Promise.allSettled([inspectorViewAssets.load(), rememberViewAssets.load()]);
    const replaced = skin();
    expect(replaced).not.toBe(original);
    settle(replaced, "error");
    for (const result of await again) expect(result.status).toBe("rejected");
    gated();

    const pending = views.map((view) => view.load());
    const restored = skin();
    expect(restored).not.toBe(replaced);
    expect(restored.nonce).toBe("owned");
    await Promise.resolve();
    gated();
    settle(restored, "load");
    const modules = await Promise.all(pending);
    for (const [index, view] of views.entries()) {
      expect(view.ready()).toBe(true);
      expect(view.peek()).toBe(modules[index]);
    }
    expect(skin()).toBe(restored);
  } finally {
    document.head.querySelector('link[href$="knowledge-surfaces-synthetic.css"]')?.remove();
  }
});
