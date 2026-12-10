import { useCallback, useRef, useState } from "react";
import { Dialog } from "./Dialog.js";
import { useRetainedValue } from "./motion.js";
import { Button } from "./ui.js";

export type CopyResult = "copied" | "unavailable" | "denied";
export type ClipboardWriter = (text: string) => Promise<void>;

/** Native hosts can provide their own writer without coupling UI to a host implementation. */
export async function copyText(text: string, write?: ClipboardWriter): Promise<CopyResult> {
  try {
    if (write) await write(text);
    else {
      const clipboard = globalThis.navigator?.clipboard;
      if (typeof clipboard?.writeText !== "function") return "unavailable";
      await clipboard.writeText(text);
    }
    return "copied";
  } catch {
    return "denied";
  }
}

/** Start a browser clipboard write inside the click while the caller obtains the secret. */
export async function copyDeferredText(read: () => Promise<string>, write?: ClipboardWriter): Promise<CopyResult> {
  if (write) return copyText(await read(), write);
  const clipboard = globalThis.navigator?.clipboard;
  if (typeof clipboard?.writeText !== "function") return "unavailable";
  if (typeof clipboard.write !== "function" || typeof ClipboardItem !== "function") return copyText(await read());
  const data = read().then((value) => new Blob([value], { type: "text/plain" }));
  let result: Promise<CopyResult>;
  try {
    result = clipboard.write([new ClipboardItem({ "text/plain": data })]).then(
      () => "copied",
      () => "denied",
    );
  } catch {
    result = Promise.resolve("denied");
  }
  const [, outcome] = await Promise.all([data, result]);
  return outcome;
}

export async function readClipboardText(): Promise<{ status: "read"; text: string } | { status: "unavailable" | "denied" }> {
  try {
    const clipboard = globalThis.navigator?.clipboard;
    if (typeof clipboard?.readText !== "function") return { status: "unavailable" };
    return { status: "read", text: await clipboard.readText() };
  } catch {
    return { status: "denied" };
  }
}

export function useTextCopy(write?: ClipboardWriter) {
  const [manual, setManual] = useState<{ text: string; result: Exclude<CopyResult, "copied"> }>();
  const selection = useRef<HTMLTextAreaElement>(null);
  const retained = useRetainedValue(manual);
  const close = () => setManual(undefined);
  const copy = useCallback(
    async (text: string) => {
      const result = await copyText(text, write);
      setManual(result === "copied" ? undefined : { text, result });
      return result;
    },
    [write],
  );
  return {
    copy,
    dialog: retained ? (
      <Dialog
        open={Boolean(manual)}
        title="手动复制"
        description={retained.result === "denied" ? "剪贴板访问被拒绝，请复制下方文本。" : "当前页面无法访问剪贴板，请复制下方文本。"}
        initialFocusRef={selection}
        testId="manual-copy"
        onClose={close}
        actions={<Button onClick={close}>关闭</Button>}
      >
        <div className="hu-field">
          <textarea ref={selection} aria-label="待复制文本" rows={5} readOnly value={retained.text} onFocus={(event) => event.currentTarget.select()} />
        </div>
      </Dialog>
    ) : null,
  };
}
