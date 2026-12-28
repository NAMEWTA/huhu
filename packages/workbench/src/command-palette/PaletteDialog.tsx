import { Dialog, Button, useRetainedValue } from "@huhu/ui";
import { ContentButton, TitlebarSearchField } from "@huhu/ui/controls";
import { Fragment, useEffect, useRef, type RefObject, type Dispatch, type SetStateAction } from "react";
import type { PaletteItem } from "./palette-model.js";

function Match({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  return index < 0 ? (
    text
  ) : (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  );
}

interface Props {
  open: boolean;
  opener: RefObject<HTMLElement | null>;
  trigger: () => HTMLElement | null;
  onClosed(): void;
  listId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  q: string;
  query: string;
  sel: number;
  setSel: Dispatch<SetStateAction<number>>;
  setQ(value: string): void;
  items: PaletteItem[];
  searching: boolean;
  failed: boolean;
  retry(): void;
  close(): void;
  run(item: PaletteItem): void;
}
export function PaletteDialog({
  open,
  opener,
  trigger,
  onClosed,
  listId,
  inputRef,
  q,
  query,
  sel,
  setSel,
  setQ,
  items: live,
  searching,
  failed,
  retry,
  close,
  run,
}: Props) {
  const items = useRetainedValue(open ? live : null) ?? [];
  // 键盘移动选中项时让它进入滚动区可视范围（输入框一直持有焦点，列表不会自己滚动）；鼠标悬停不触发
  const keyboardMove = useRef(false);
  useEffect(() => {
    if (!keyboardMove.current) return;
    keyboardMove.current = false;
    document.getElementById(`${listId}-option-${sel}`)?.scrollIntoView?.({ block: "nearest" });
  }, [sel, listId]);
  return (
    <Dialog
      layout="command-palette"
      open={open}
      returnFocusRef={opener}
      resolveReturnFocus={trigger}
      onClosed={onClosed}
      title="搜索与命令"
      testId="palette-dialog"
      initialFocusRef={inputRef}
      dismissOnBackdrop
      onClose={close}
    >
      <TitlebarSearchField
        open={open}
        listId={listId}
        regionLabel="搜索与命令"
        closeKey="Esc"
        panelTestId="command-palette"
        ref={inputRef}
        aria-activedescendant={items[sel] ? `${listId}-option-${sel}` : undefined}
        aria-label="搜索模块、命令和内容"
        placeholder="搜索，或以 > @ # : 开头"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            keyboardMove.current = true;
            setSel((x) => Math.min(Math.max(0, items.length - 1), x + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            keyboardMove.current = true;
            // A plugin or result can disappear while the input still owns focus.
            // Move from the last available option, even for repeated key events.
            setSel((x) => Math.max(0, Math.min(x, items.length - 1) - 1));
          } else if (e.key === "Home" || e.key === "End") {
            e.preventDefault();
            keyboardMove.current = true;
            setSel(e.key === "Home" ? 0 : Math.max(0, items.length - 1));
          } else if (e.key === "Enter") {
            // Enter 与 Mod+Enter 都执行并在标签里打开（模块与笔记本来就是在新标签里打开）
            e.preventDefault();
            const it = items[sel];
            if (it) run(it);
          } // IME 组合期间 Enter 不执行
        }}
      />
      <div className="shell-command-progress">{searching && <span role="progressbar" aria-label="正在搜索" />}</div>
      {failed ? (
        <div className="shell-command-empty" role="alert">
          暂时无法搜索{" "}
          <Button
            data-testid="palette-retry"
            variant="ghost"
            onClick={() => {
              inputRef.current?.focus();
              retry();
            }}
          >
            重试
          </Button>
        </div>
      ) : (
        (items.length === 0 || (items.length === 1 && items[0]?.id === "search:knowledge")) && (
          <p className="shell-command-empty" role="status">
            {searching ? "搜索中…" : "没有找到结果"}
          </p>
        )
      )}

      <div
        id={listId}
        className="shell-command-results"
        role="listbox"
        aria-label="搜索结果"
        aria-busy={searching || undefined}
      >
        {items.map((it, i) => (
          <Fragment key={it.id}>
            {it.groupLabel && items[i - 1]?.groupLabel !== it.groupLabel ? (
              <div className="shell-command-group" role="presentation" data-testid="palette-group">
                {it.groupLabel}
              </div>
            ) : null}
            <ContentButton
              id={`${listId}-option-${i}`}
              variant="option"
              aria-selected={i === sel}
              aria-disabled={it.isCurrent?.() === false || undefined}
              data-testid="palette-item"
              data-group={it.group}
              onPointerMove={() => setSel(i)}
              onClick={() => run(it)}
            >
              <span className="shell-command-result-layout">
                <span className="shell-command-icon" aria-hidden>
                  {it.icon}
                </span>
                <span className="shell-command-name" title={it.hint ? `${it.title} · ${it.hint}` : it.title}>
                  <strong>
                    <Match text={it.title} query={query} />
                  </strong>
                  {it.hint ? (
                    <small>
                      <Match text={it.hint} query={query} />
                    </small>
                  ) : null}
                </span>
                <kbd className="shell-command-shortcut" aria-hidden>
                  {i === sel ? "Enter" : ""}
                </kbd>
              </span>
            </ContentButton>
          </Fragment>
        ))}
      </div>
      <div className="shell-palette-foot">
        <span>&gt; 命令 · @ 文档 · # 标签 · : 任务与功能</span>
        <span>
          <kbd>↑ ↓</kbd> 选择 · <kbd>Enter</kbd> 打开
        </span>
        <span>
          <kbd>Esc</kbd> 关闭
        </span>
      </div>
    </Dialog>
  );
}
