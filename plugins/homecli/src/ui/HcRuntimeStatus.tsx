import { useCallback, useEffect, useState } from "react";
import { Button, Dialog } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";

type Status = {
  host: string;
  phase: "idle" | "checking" | "waiting" | "download" | "install" | "handshake" | "ready" | "failed" | "cancelled";
  reason?: string;
  executable: { path: string; version: string; source: string; manager: string | null } | null;
  daemon: { version: string; generation: number } | null;
  ownership: "owned" | "borrowed";
};
const progress = { checking: 1, waiting: 1, download: 2, install: 3, handshake: 4 } as const;
const wording = { checking: "检查宿主", waiting: "等待宿主安装锁", download: "下载官方安装器", install: "运行官方 HC 安装或更新", handshake: "核对 Core 握手" } as const;

export function HcRuntimeStatus({ desktop }: { desktop: boolean }) {
  const engine = useEngine();
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [details, setDetails] = useState(false);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const value = await engine.call<Status>("homecli.runtime.status", {}, signal ? { signal } : undefined);
      if (!signal?.aborted) setStatus(value);
    },
    [engine],
  );
  const run = useCallback(
    async (intent: "prepare" | "cancel" | "update") => {
      setError(undefined);
      try {
        await engine.call(`homecli.runtime.${intent}`, {}, { write: true });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        await refresh().catch(() => undefined);
      }
    },
    [engine, refresh],
  );

  useEffect(() => {
    if (desktop) void run("prepare");
  }, [desktop, run]);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const tick = async () => {
      if (pending) return;
      pending = true;
      try {
        await refresh(controller.signal);
      } catch {
        /* The next tick reads the current Engine. */
      } finally {
        pending = false;
      }
    };
    void tick();
    const timer = setInterval(() => {
      void tick();
    }, 700);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  if (!status) return null;
  const phase = status.phase;
  const step = phase in progress ? progress[phase as keyof typeof progress] : undefined;
  return (
    <section aria-label="HC 宿主">
      <Button aria-expanded={details} onClick={() => setDetails(!details)}>
        HC · {status.daemon?.version ?? status.host}
      </Button>
      {step !== undefined ? (
        <>
          <p role="status">{wording[phase as keyof typeof wording]}</p>
          <progress max={4} value={step} aria-label="HC 准备步骤" />
          {desktop ? <Button onClick={() => void run("cancel")}>取消准备</Button> : null}
        </>
      ) : null}
      {error || status.reason ? <p role="alert">{status.reason ?? error}</p> : null}
      {details ? (
        <div>
          <p>Engine 主机 · {status.host}</p>
          {status.executable ? (
            <p>
              可执行文件 · {status.executable.version} · {status.executable.path} · {status.executable.source}
            </p>
          ) : null}
          {status.daemon ? (
            <p>
              运行中 · {status.daemon.version} · 协议 {status.daemon.generation} · {status.ownership === "owned" ? "受管" : "借用"}
            </p>
          ) : null}
          {status.executable?.manager ? <p>由 {status.executable.manager} 管理，请通过对应包管理器更新。</p> : null}
          {desktop && status.executable && !status.executable.manager ? (
            <Button disabled={step !== undefined} onClick={() => setConfirm(true)}>
              更新 HC
            </Button>
          ) : null}
        </div>
      ) : null}
      {desktop && step === undefined && phase !== "ready" ? <Button onClick={() => void run("prepare")}>重新检测 HC</Button> : null}
      <Dialog open={confirm} title="更新宿主 HC" onClose={() => setConfirm(false)}>
        <p>同一系统用户的 Huhu Vault 共用这个安装。官方更新保留正在运行的终端，Huhu 更新后核对当前 Core。</p>
        <Button onClick={() => setConfirm(false)}>取消</Button>
        <Button
          onClick={() => {
            setConfirm(false);
            void run("update");
          }}
        >
          开始更新
        </Button>
      </Dialog>
    </section>
  );
}
