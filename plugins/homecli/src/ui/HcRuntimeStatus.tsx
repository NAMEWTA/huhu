import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Dialog, CopyFeedbackButton } from "@huhu/ui";
import { host, useEngine } from "@huhu/workbench";

type Status = {
  host: string;
  phase: "idle" | "checking" | "waiting" | "download" | "install" | "handshake" | "ready" | "failed" | "cancelled";
  reason?: string;
  executable: { path: string; version: string; source: string; manager: string | null } | null;
  daemon: { version: string; generation: number } | null;
  ownership: "owned" | "borrowed" | "shared";
};
const progress = { checking: 1, waiting: 1, download: 2, install: 3, handshake: 4 } as const;
const officialPage = "https://github.com/herdrdev/herdr-core";
const wording = {
  checking: "检查终端服务",
  waiting: "等待其他安装完成",
  download: "下载官方安装器",
  install: "安装或更新终端服务",
  handshake: "验证服务连接",
} as const;

export function HcRuntimeStatus({
  desktop,
  compact = false,
  autoPrepare = false,
  onReady,
}: {
  desktop: boolean;
  compact?: boolean;
  /** Automatic preparation is a caller-authorized action, not a condition for showing manual recovery controls. */
  autoPrepare?: boolean;
  onReady?(): void;
}) {
  const engine = useEngine();
  const connection = engine.connectionGeneration;
  const attempted = useRef<{ engine: typeof engine; connection: typeof connection } | undefined>(undefined);
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<"update" | "restart">();
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      const value = await engine.call<Status>("homecli.runtime.status", {}, signal ? { signal } : undefined);
      if (!signal?.aborted) setStatus(value);
    },
    [engine],
  );
  const run = useCallback(
    async (intent: "prepare" | "cancel" | "update" | "coreRestart") => {
      // An explicit user prepare/cancel also settles the automatic intent for
      // this active compact visit. A later read must not undo that choice.
      if (compact && (intent === "prepare" || intent === "cancel")) attempted.current = { engine, connection };
      setError(undefined);
      if (intent !== "cancel") setBusy(true);
      try {
        await engine.call(`homecli.runtime.${intent}`, {}, { write: true });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        await refresh().catch(() => undefined);
        if (intent !== "cancel") setBusy(false);
      }
    },
    [compact, connection, engine, refresh],
  );

  useEffect(() => {
    if (!desktop || !compact) {
      attempted.current = undefined;
      return;
    }
    const past = attempted.current;
    if (!autoPrepare || (past?.engine === engine && past.connection === connection)) return;
    void run("prepare");
  }, [autoPrepare, compact, connection, desktop, engine, run]);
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
    const timer = setInterval(
      () => {
        void tick();
      },
      compact ? 900 : 3000,
    );
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [compact, refresh]);

  const ready = status?.phase === "ready";
  useEffect(() => {
    if (ready) onReady?.();
  }, [ready, onReady]);

  if (compact && (!status || ready)) return null;
  const phase = status?.phase ?? "idle";
  const missing = !!status && !status.executable;
  const step = phase in progress ? progress[phase as keyof typeof progress] : undefined;
  const failure =
    error || status?.reason
      ? "终端服务" +
        (phase === "cancelled" ? "已取消" : "暂不可用") +
        "（" +
        (step ? wording[phase as keyof typeof wording] : "检测连接") +
        "）。请重新检测或检查安装。"
      : null;
  return (
    <section
      className={compact ? "homecli-hc-preparation" : "hu-settings-section hu-card"}
      aria-label={compact ? "终端服务准备" : "终端服务"}
      data-testid={compact ? undefined : "homecli-core-row"}
    >
      {!compact ? (
        <>
          <h2>终端服务</h2>
        </>
      ) : null}
      {step !== undefined ? (
        <div>
          <p role="status">{wording[phase as keyof typeof wording]}</p>
          <progress max={4} value={step} aria-label="终端服务准备进度" />
          {desktop && (
            <Button variant="ghost" onClick={() => void run("cancel")}>
              取消准备
            </Button>
          )}
        </div>
      ) : null}
      {failure && (
        <div role="alert">
          {failure}
          <CopyFeedbackButton
            label="复制脱敏错误"
            value={failure}
            errorMessage="复制失败"
            writeText={host()?.copyText}
          />
        </div>
      )}
      {missing && step === undefined ? (
        <p className="homecli-tools-muted">
          HomeCLI 需要终端服务来管理本机和远程机器上的会话。安装器会将服务装入当前用户目录。
        </p>
      ) : null}
      {desktop && step === undefined && (!compact || !ready) ? (
        <div className="row">
          <Button
            variant={missing ? "primary" : "secondary"}
            disabled={busy}
            data-testid={missing ? "homecli-hc-install" : undefined}
            onClick={() => void run("prepare")}
          >
            {missing ? "安装终端服务" : "重新检测终端服务"}
          </Button>
          {missing ? (
            <Button
              variant="ghost"
              onClick={() => {
                const external = host()?.openExternal;
                if (external) void external(officialPage).catch(() => undefined);
                else window.open(officialPage, "_blank", "noopener,noreferrer");
              }}
            >
              官方安装说明
            </Button>
          ) : null}
          {!compact && status?.ownership !== "borrowed" && status?.daemon ? (
            <Button disabled={busy} data-testid="homecli-core-restart" onClick={() => setConfirm("restart")}>
              重启终端服务
            </Button>
          ) : null}
          {!compact && status?.executable && !status.executable.manager ? (
            <Button disabled={busy} onClick={() => setConfirm("update")}>
              检查并更新终端服务
            </Button>
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={!!confirm}
        title={confirm === "restart" ? "重启终端服务" : "更新终端服务"}
        onClose={() => setConfirm(undefined)}
        actions={
          <>
            <Button onClick={() => setConfirm(undefined)}>取消</Button>
            <Button
              variant="primary"
              data-testid={confirm === "restart" ? "homecli-core-restart-yes" : undefined}
              onClick={() => {
                const intent = confirm;
                setConfirm(undefined);
                if (intent) void run(intent === "restart" ? "coreRestart" : "update");
              }}
            >
              {confirm === "restart" ? "确认重启" : "开始更新"}
            </Button>
          </>
        }
      >
        <p>
          {confirm === "restart"
            ? "服务将短暂断开并重新连接。运行中的终端会保留。"
            : "当前系统用户的所有资料库共用此服务。更新后将重新核对可执行文件和服务版本。"}
        </p>
      </Dialog>
    </section>
  );
}
