import type { ClientChannel } from "ssh2";

export const execDispatchTimeoutMs = 5000;
export const execStopGraceMs = 1500;

export function readExecExit(code: number | null, signal?: string) {
  if (typeof code === "number" && Number.isInteger(code) && code >= 0)
    return { state: "exited", reason: "exit-code", exitCode: code } as const;
  if (code === null && typeof signal === "string" && signal) {
    const safeSignal = /^(?:SIG)?[A-Z0-9]{1,16}$/.test(signal);
    return { state: "exited", reason: "remote-signal", ...(safeSignal && { exitSignal: signal }) } as const;
  }
  return undefined;
}

export function interruptExecChannel(channel: ClientChannel): void {
  try {
    channel.signal("INT");
  } catch {
    // Server support is optional; report an exit only when one is received.
  }
}
