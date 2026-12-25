import { Badge, Button, CopyFeedbackButton, copyDeferredText, copyText, readClipboardText } from "@huhu/ui";
import { CapabilityError, host } from "@huhu/workbench";
import { Eye, EyeOff } from "lucide-react";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { clearClipboardProof, createClipboardProof, matchesCopy, type ClipboardProof } from "./clipboard-proof.js";

/** 已收起、但转场层仍可能保留的详情不得再显示明文：由工作区在每次渲染里决定，沿上下文穿过转场保留的旧节点。 */
export const SecretGate = createContext<"hidden" | "masked" | "available">("hidden");

export function CurrentDetail({ children }: { children: ReactNode }) {
  return useContext(SecretGate) === "hidden" ? null : children;
}

export function sessionEnded(error: unknown): boolean {
  return (
    error instanceof CapabilityError &&
    ["SAFE_LOCKED", "PLUGIN_DISABLED", "ENGINE_CLOSING", "UNAUTHENTICATED", "PERMISSION_DENIED"].includes(error.code)
  );
}

export function CopyableValue({ value, label, empty = "未设置" }: { value: string; label: string; empty?: string }) {
  return (
    <div className="safe-readable-field">
      <span>{value || empty}</span>
      {value ? (
        <CopyFeedbackButton
          label={`复制${label}`}
          onCopy={async () => (await copyDeferredText(async () => value, host()?.copyText)) === "copied"}
        />
      ) : null}
    </div>
  );
}

export function PasswordValue({
  mask,
  hasPassword,
  request,
  authorizeClear,
  getSessionSignal,
  onSessionEnded,
}: {
  mask: number;
  hasPassword: boolean;
  request(signal: AbortSignal): Promise<{ password: string }>;
  authorizeClear(signal: AbortSignal): Promise<void>;
  getSessionSignal(): AbortSignal | undefined;
  onSessionEnded(): void;
}) {
  const [revealed, setRevealed] = useState<{ value: string; mask: number } | null>(null);
  const password = revealed?.mask === mask ? revealed.value : null;
  const [pending, setPending] = useState<"reveal" | "copy" | "clear" | null>(null);
  const [proof, setProof] = useState<ClipboardProof | null>(null);
  useLayoutEffect(() => () => clearClipboardProof(proof), [proof]);
  const [feedback, setFeedback] = useState("");
  const [clearAt, setClearAt] = useState(0);
  const [clipboardSeconds, setClipboardSeconds] = useState(0);
  const active = useRef<AbortController | null>(null);
  const visible = useContext(SecretGate) === "available";
  useEffect(() => {
    if (!visible || !clearAt) return;
    function tick() {
      const remaining = Math.max(0, Math.ceil((clearAt - Date.now()) / 1000));
      setClipboardSeconds(remaining);
      if (!remaining) setClearAt(0);
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [clearAt, visible]);
  useLayoutEffect(
    () => () => {
      const controller = active.current;
      active.current = null;
      controller?.abort();
    },
    [],
  );
  // 这一层不再可见（返回上一层、打开对话框、锁库）：同一次渲染里丢掉明文，转场保留的旧节点也读到这个上下文。
  const previousMask = useRef(mask);
  useLayoutEffect(() => {
    const changed = previousMask.current !== mask;
    previousMask.current = mask;
    if (visible && !changed) return;
    setRevealed(null);
    setFeedback("");
    if (active.current) {
      const controller = active.current;
      active.current = null;
      controller.abort();
      setPending(null);
    }
  }, [visible, mask]);

  async function act(action: "reveal" | "copy" | "clear") {
    if (!visible || active.current) return false;
    if (action === "reveal" && password !== null) {
      setRevealed(null);
      return;
    }
    const sessionSignal = getSessionSignal();
    if (!sessionSignal || sessionSignal.aborted) return false;
    const desktop = host();
    const controller = new AbortController();
    const signal = AbortSignal.any([sessionSignal, controller.signal]);
    active.current = controller;
    setFeedback("");
    setPending(action);
    async function readPassword() {
      const result = await request(signal);
      signal.throwIfAborted();
      return result.password;
    }
    try {
      if (action === "reveal") {
        const value = await readPassword();
        signal.throwIfAborted();
        setRevealed({ value, mask });
        return;
      }
      if (action === "clear") {
        if (!proof) return;
        await authorizeClear(signal);
        signal.throwIfAborted();
        const current = await readClipboardText();
        signal.throwIfAborted();
        if (current.status !== "read") throw new Error("Clipboard unavailable");
        const matches = await matchesCopy(proof, current.text);
        signal.throwIfAborted();
        if (!matches) setFeedback("剪贴板内容已改变，未清空。");
        else {
          if ((await copyText("")) !== "copied") throw new Error("Clipboard write failed");
          signal.throwIfAborted();
          setFeedback("已清空剪贴板。");
        }
        setProof(null);
        return;
      }
      let pendingProof: Promise<ClipboardProof | null> | undefined;
      const result = await copyDeferredText(
        async () => {
          const value = await readPassword();
          signal.throwIfAborted();
          if (!desktop?.copyText) {
            pendingProof = createClipboardProof(value, signal);
            // Abort also runs in finally on a denied write. A late digest still belongs to this operation.
            signal.addEventListener("abort", () => void pendingProof?.then(clearClipboardProof), { once: true });
          }
          return value;
        },
        desktop?.copyText
          ? async (value) => {
              signal.throwIfAborted();
              if (value.length > 100_000) throw new Error("Clipboard limit exceeded");
              await desktop.copyText(value, { clearAfterMs: 30_000 });
            }
          : undefined,
      );
      if (result !== "copied")
        throw new DOMException(
          "Clipboard write failed",
          result === "unavailable" ? "NotSupportedError" : "NotAllowedError",
        );
      signal.throwIfAborted();
      if (!desktop?.copyText) {
        const copied = await pendingProof;
        signal.throwIfAborted();
        setProof(copied ?? null);
        pendingProof = undefined; // The component now owns the proof.
        if (!copied) setFeedback("此浏览器无法核对剪贴板内容，请手动复制其他文本覆盖。");
      } else {
        setClipboardSeconds(30);
        setClearAt(Date.now() + 30_000);
      }
      return true;
    } catch (cause) {
      if (signal.aborted) return false;
      if (sessionEnded(cause)) onSessionEnded();
      else if (action === "reveal") setFeedback("无法显示当前账号的密码，请重试。");
      else if (action === "clear") setFeedback("无法清空剪贴板，请检查权限或手动复制其他文本覆盖。");
      else throw cause;
      return false;
    } finally {
      controller.abort();
      if (active.current === controller) {
        active.current = null;
        setPending(null);
      }
    }
  }

  if (!hasPassword) return <span data-testid="secret-value">未设置</span>;
  return (
    <>
      <div className="safe-secret-value" data-control-toolbar="">
        <code data-testid="secret-value">{visible && password !== null ? password || "未设置" : "••••••••"}</code>
        <Button
          controlSize="compact"
          icon={password === null ? Eye : EyeOff}
          disabled={!visible || pending === "copy" || pending === "clear"}
          loading={pending === "reveal"}
          onClick={() => void act("reveal")}
        >
          {pending === "reveal" ? "正在读取" : password === null ? "显示密码" : "隐藏密码"}
        </Button>
        {visible && (
          <CopyFeedbackButton
            label="复制密码"
            text="复制密码"
            disabled={pending === "reveal" || pending === "clear"}
            onCopy={() => act("copy")}
            successMessage="已复制密码。"
            errorMessage={(cause) => {
              if (cause instanceof DOMException && cause.name === "NotSupportedError")
                return "当前页面无法访问剪贴板。可选择「显示密码」后手动复制。";
              if (cause instanceof DOMException && cause.name === "NotAllowedError")
                return "剪贴板访问被拒绝。可选择「显示密码」后手动复制。";
              return "无法复制密码。可重试，或选择「显示密码」后手动复制。";
            }}
          />
        )}
      </div>
      {visible && !host()?.copyText && (
        <div className="safe-readable-field">
          <span>Web 端请手动清空剪贴板。关闭页面或拒绝授权后，无法保证自动清空。</span>
          <Button
            controlSize="compact"
            disabled={!proof || !!pending}
            loading={pending === "clear"}
            onClick={() => void act("clear")}
          >
            清空剪贴板
          </Button>
        </div>
      )}
      {visible && clearAt && clipboardSeconds > 0 ? (
        <Badge>
          <span className="safe-time" data-testid="safe-clipboard-countdown">
            剪贴板将在 {clipboardSeconds} 秒后自动清除
          </span>
        </Badge>
      ) : null}
      <div role="status">{visible ? feedback : ""}</div>
    </>
  );
}
