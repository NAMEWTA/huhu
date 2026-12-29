import { Search } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button, EntryInput, IconButton } from "./ui.js";

export interface TerminalSearchActions {
  find(text: string, direction: "next" | "previous"): { index: number; total: number } | undefined;
  close(): void;
}

/** A single top-end strip keeps the observer status clear of the last TUI row. */
export function TerminalSearchStrip({
  observer,
  enabled,
  active,
  actions,
  open,
}: {
  observer: boolean;
  enabled: boolean;
  active: boolean;
  actions: RefObject<TerminalSearchActions | undefined>;
  open: RefObject<(() => void) | undefined>;
}) {
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    open.current = () => {
      if (active && enabled) {
        setSearching(true);
        input.current?.focus();
      }
    };
    return () => {
      open.current = undefined;
    };
  }, [active, enabled, open]);
  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);

  function find(direction: "next" | "previous") {
    if (!active || !text) return;
    const hit = actions.current?.find(text, direction);
    setResult(hit ? `${hit.index}/${hit.total}` : "当前终端回滚中无匹配");
  }
  function close() {
    setSearching(false);
    setResult("");
    if (active) actions.current?.close();
  }

  return (
    <div
      className="hu-terminal-search"
      data-search-open={searching}
      style={{
        display: "flex",
        alignItems: "start",
        justifyContent: "flex-end",
        flexWrap: "wrap",
        gap: "var(--space-2)",
      }}
    >
      {observer && (
        <div
          className="hu-terminal-overlay"
          data-testid="terminal-observer"
          style={{ position: "static", padding: "2px 8px", pointerEvents: "none" }}
        >
          观察模式 · 不能输入
        </div>
      )}
      {enabled &&
        (searching ? (
          <form
            role="search"
            aria-label="终端回滚搜索"
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
              event.preventDefault();
              if (!text) return close();
              setText("");
              setResult("");
              if (active) {
                // An empty lookup clears xterm's selection without focusing the terminal.
                actions.current?.find("", "next");
                input.current?.focus();
              }
            }}
            onSubmit={(event) => {
              event.preventDefault();
              find("next");
            }}
          >
            <EntryInput
              ref={input}
              type="search"
              aria-label="查找终端回滚"
              value={text}
              maxLength={256}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setResult("");
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                if (event.key === "Enter" && event.shiftKey) {
                  event.preventDefault();
                  find("previous");
                }
              }}
            />
            <Button controlSize="compact" disabled={!text} onClick={() => find("previous")}>
              上一处
            </Button>
            <Button controlSize="compact" type="submit" disabled={!text}>
              下一处
            </Button>
            <Button controlSize="compact" onClick={close}>
              关闭搜索
            </Button>
            <p role="status">{result}</p>
          </form>
        ) : (
          <IconButton icon={Search} label="查找终端回滚" onClick={() => setSearching(true)} />
        ))}
    </div>
  );
}
