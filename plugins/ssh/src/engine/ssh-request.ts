import { HuhuError } from "@huhu/contracts";
import type { Client } from "ssh2";

export function sshRequest<T>(
  client: Client,
  signal: AbortSignal,
  request: (done: (error?: Error | null, value?: T) => void) => void,
  discard?: (value: T) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let finished = false;
    const complete = (error?: Error | null, value?: T) => {
      if (finished) {
        if (value !== undefined) discard?.(value);
        return;
      }
      finished = true;
      client.off("close", lost);
      signal.removeEventListener("abort", cancelled);
      if (error) reject(error);
      else resolve(value as T);
    };
    const lost = () => complete(new HuhuError("SSH_DISCONNECTED", "原转发连接已断开"));
    const cancelled = () => complete(new HuhuError("SSH_TIMEOUT", "SSH 转发请求已取消或等待回执超时"));
    if (signal.aborted) return cancelled();
    client.once("close", lost);
    signal.addEventListener("abort", cancelled, { once: true });
    try {
      request(complete);
    } catch {
      lost();
    }
  });
}
