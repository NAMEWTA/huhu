// `@` 引用补全（宿主侧，不改 vendor）：输入 `@` 弹出 Vault 文件 / 文件夹候选，选中后插入 OK 的 wikiLink 节点
// （序列化为 `[[相对路径]]`，文件写完整相对路径含扩展名，文件夹以 `/` 结尾）。候选与打分由宿主提供（tasks 的 useReferenceIndex）。
// 经 `editor.registerPlugin` 注册，随编辑器销毁 / 组件卸载注销；S5 把候选源换成共享的资源适配层。
import { autoUpdate, computePosition, flip, offset, shift, size } from "@floating-ui/dom";
import { appendFileIcon, dismissChildOnEscape, invokerOverlayContainer } from "@huhu/ui";
import type { Editor } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { exitSuggestion, type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";

export interface ReferenceCandidate {
  path: string;
  kind: "file" | "folder";
}

const key = new PluginKey("huhuAtReference");

export function registerAtReference(editor: Editor, search: (query: string) => readonly ReferenceCandidate[]) {
  let menu: HTMLDivElement | null = null;
  let items: readonly ReferenceCandidate[] = [];
  let index = 0;
  let suggestion: SuggestionProps<ReferenceCandidate> | null = null;
  const readCaret = () => suggestion?.clientRect?.() ?? null;
  let position: (() => void) | undefined;
  let stopPosition: (() => void) | undefined;

  const paint = () => {
    if (!menu) return;
    menu.replaceChildren();
    menu.hidden = items.length === 0;
    items.forEach((c, i) => {
      const row = document.createElement("div");
      row.className = `editor-ref-item${i === index ? " editor-ref-item-active" : ""}`;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(i === index));
      appendFileIcon(row, c.path, c.kind === "folder", 14);
      row.append(document.createTextNode(c.path));
      const tag = document.createElement("span");
      tag.className = "editor-ref-kind";
      tag.textContent = c.kind === "folder" ? "文件夹" : "文件";
      row.append(tag);
      row.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (menu?.contains(row)) select(c);
      });
      menu?.append(row);
    });
  };
  // Suggestion only updates when the match changes. The host index can change
  // while the caret is stationary, including during Suggestion's async update.
  const updateItems = (candidates: readonly ReferenceCandidate[]) => {
    items = candidates;
    index = Math.min(index, Math.max(0, items.length - 1));
    paint();
    if (items.length && stopPosition) position?.();
  };
  const refresh = () => {
    if (menu && suggestion) updateItems(search(suggestion.query));
  };
  const select = (candidate: ReferenceCandidate) => {
    if (!suggestion || !menu?.isConnected) return;
    const current = search(suggestion.query);
    if (current.some((item) => item.path === candidate.path && item.kind === candidate.kind)) suggestion.command(candidate);
    else updateItems(current);
  };
  const close = () => {
    stopPosition?.();
    stopPosition = undefined;
    position = undefined;
    menu?.remove();
    menu = null;
    suggestion = null;
    items = [];
  };

  const plugin = Suggestion<ReferenceCandidate>({
    editor,
    pluginKey: key,
    char: "@",
    allowedPrefixes: [" ", "\n", "，", "。"],
    command: ({ editor: ed, range, props }) => {
      ed.chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: "wikiLink", attrs: { target: props.path, alias: null, anchor: null } })
        .run();
    },
    render: () => ({
      onStart: (p: SuggestionProps<ReferenceCandidate>) => {
        if (editor.isDestroyed || !key.getState(editor.state)?.active) return;
        if (menu) close();
        const invoker = editor.view.dom;
        const container = invokerOverlayContainer(invoker);
        if (!container) return;
        menu = document.createElement("div");
        menu.className = "editor-ref-menu";
        menu.setAttribute("role", "listbox");
        menu.setAttribute("data-testid", "editor-ref-menu");
        container.append(menu);
        const popup = menu;
        const anchor = { contextElement: invoker, getBoundingClientRect: () => readCaret() ?? invoker.getBoundingClientRect() };
        const collision = container.matches("dialog[open]") ? { boundary: container, padding: 8 } : { padding: 8 };
        position = () => {
          if (popup.hidden || !readCaret()) return;
          void computePosition(anchor, popup, {
            strategy: "fixed",
            placement: "bottom-start",
            middleware: [
              offset(4),
              flip(collision),
              shift(collision),
              size({
                ...collision,
                apply({ availableWidth, availableHeight }) {
                  popup.style.maxWidth = `${Math.max(0, Math.min(420, availableWidth))}px`;
                  popup.style.maxHeight = `${Math.max(0, Math.min(260, availableHeight))}px`;
                },
              }),
            ],
          })
            .then(({ x, y }) => {
              if (popup.isConnected) {
                popup.style.left = `${x}px`;
                popup.style.top = `${y}px`;
              }
            })
            .catch((error: unknown) => {
              if (popup.isConnected) console.warn("Reference menu positioning failed", error);
            });
        };
        suggestion = p;
        index = 0;
        refresh();
        stopPosition = autoUpdate(anchor, popup, position);
      },
      onUpdate: (p: SuggestionProps<ReferenceCandidate>) => {
        if (!menu) return;
        suggestion = p;
        refresh();
      },
      onKeyDown: (p: SuggestionKeyDownProps) => {
        if (!menu || p.event.isComposing || p.event.keyCode === 229) return false;
        if (dismissChildOnEscape(p.event, p.view.dom, () => exitSuggestion(p.view, key))) return true;
        if (items.length === 0) return false;
        if (p.event.key === "ArrowDown") {
          index = (index + 1) % items.length;
          paint();
          return true;
        }
        if (p.event.key === "ArrowUp") {
          index = (index - 1 + items.length) % items.length;
          paint();
          return true;
        }
        if (p.event.key === "Enter" || p.event.key === "Tab") {
          const c = items[index];
          if (c) select(c);
          return true;
        }
        return false;
      },
      onExit: close,
    }),
  });
  // 放在最前：Enter / 方向键要先给候选菜单，再轮到 StarterKit 的键位
  editor.registerPlugin(plugin, (added, existing) => [added, ...existing]);
  return {
    refresh,
    destroy() {
      close();
      if (!editor.isDestroyed) editor.unregisterPlugin(key);
    },
  };
}
