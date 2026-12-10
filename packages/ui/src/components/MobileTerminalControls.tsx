import { useRef, useState } from "react";
import { Button } from "./ui.js";
import { readClipboardText } from "./clipboard.js";
import { Dialog } from "./Dialog.js";
import { useNarrowNavigation } from "./SlideDrawer.js";
import type { TerminalInput } from "./TerminalView.js";

const keys = [["Ctrl+C", "\u0003"], ["Ctrl+D", "\u0004"], ["Esc", "\u001b"], ["Tab", "\t"], ["↑", "\u001b[A"], ["↓", "\u001b[B"], ["←", "\u001b[D"], ["→", "\u001b[C"]] as const;

/** The parent supplies the input grant for one visible terminal. */
export function MobileTerminalControls({ input, target }: { input: TerminalInput; target: string }) {
  const narrow = useNarrowNavigation();
  const [buffer, setBuffer] = useState<string | null>(null);
  const [error, setError] = useState("");
  const composing = useRef(false);
  if (!narrow) return null;
  function insert() {
    if (buffer === null || composing.current) return;
    const result = input(buffer, false);
    if (result === "sent") setBuffer(null);
    else setError(result === "unavailable" ? "终端输入授权已结束。" : "当前终端无法插入这段文本。");
  }
  return <div className="hu-terminal-mobile-controls" data-control-toolbar role="group" aria-label={target + " 输入控制"}>
    {keys.map(([label, sequence]) => <Button key={label} disabled={!input.sendKeys} onClick={() => input.sendKeys?.(sequence)}>{label}</Button>)}
    <Button onClick={() => { setBuffer(""); setError(""); }}>输入文本</Button>
    <Button onClick={async () => {
      const clipboard = await readClipboardText();
      setBuffer(clipboard.status === "read" ? clipboard.text : "");
      setError(clipboard.status === "read" ? "" : "请在文本框中粘贴。");
    }}>粘贴</Button>
    {buffer !== null && <Dialog open title={"输入到 " + target} error={error} onClose={() => setBuffer(null)} actions={<Button disabled={!buffer} onClick={insert}>插入终端</Button>}>
      <textarea aria-label="终端输入文本" value={buffer} onChange={(event) => setBuffer(event.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }} />
    </Dialog>}
  </div>;
}
