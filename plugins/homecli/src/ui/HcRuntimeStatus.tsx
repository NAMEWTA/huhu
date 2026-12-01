import { useCallback, useEffect, useState } from "react";
import { Button, Dialog } from "@huhu/ui";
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
const wording = { checking: "检查宿主", waiting: "等待宿主安装锁", download: "下载官方安装器", install: "运行官方 HC 安装或更新", handshake: "核对 Core 握手" } as const;

export function HcRuntimeStatus({ desktop, compact = false, onReady }: { desktop: boolean; compact?: boolean; onReady?(): void }) {
  const engine = useEngine();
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
    [engine, refresh],
  );

  useEffect(() => {
    if (desktop && compact) void run("prepare");
  }, [compact, desktop, run]);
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
  return (
    <section className={compact ? "homecli-hc-preparation" : "hu-settings-section hu-card"} aria-label={compact ? "HC 宿主" : "运行时 Herdr Core"} data-testid={compact ? undefined : "homecli-core-row"}>
      {!compact ? (
        <>
          <h2>运行时 Herdr Core</h2>
          <dl className="homecli-runtime-details">
            <dt>宿主</dt>
            <dd>{status?.host ?? "待检测"}</dd>
            <dt>连接</dt>
            <dd>{status?.ownership === "shared" ? "宿主全局 Core" : status?.ownership === "borrowed" ? "借用 Core" : "私有 Core"}</dd>
            <dt>可执行文件</dt>
            <dd>
              <code>{status?.executable?.path ?? "待检测"}</code>
            </dd>
            <dt>二进制版本</dt>
            <dd>{status?.executable?.version ?? "待检测"}</dd>
            <dt>服务版本</dt>
            <dd>{status?.daemon?.version ?? "未连接"}</dd>
            <dt>协议代次</dt>
            <dd>{status?.daemon?.generation ?? "未连接"}</dd>
            <dt>安装来源</dt>
            <dd>{status?.executable?.manager ?? status?.executable?.source ?? "待检测"}</dd>
          </dl>
        </>
      ) : null}
      {step !== undefined ? (
        <div>
          <p role="status">{wording[phase as keyof typeof wording]}</p>
          <progress max={4} value={step} aria-label="HC 准备步骤" />
          {desktop && (
            <Button variant="ghost" onClick={() => void run("cancel")}>
              取消准备
            </Button>
          )}
        </div>
      ) : null}
      {error || status?.reason ? <p role="alert">{error ?? status?.reason}</p> : null}
      {missing && step === undefined ? <p className="homecli-tools-muted">homecli 通过官方 HC 管理本机与远程机器上的终端和 Agent。安装由官方用户级安装器完成，不修改系统目录；已安装且兼容的版本不会再次安装。</p> : null}
      {desktop && step === undefined && (!compact || !ready) ? (
        <div className="row">
          <Button variant={missing ? "primary" : "secondary"} disabled={busy} data-testid={missing ? "homecli-hc-install" : undefined} onClick={() => void run("prepare")}>
            {missing ? "安装 HC" : "重新检测 HC"}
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
              重启 Core
            </Button>
          ) : null}
          {!compact && status?.executable && !status.executable.manager ? (
            <Button disabled={busy} onClick={() => setConfirm("update")}>
              检查并更新 HC
            </Button>
          ) : null}
        </div>
      ) : null}
      <Dialog
        open={!!confirm}
        title={confirm === "restart" ? "重启 Herdr Core" : "更新宿主 HC"}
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
        <p>{confirm === "restart" ? "宿主 Core 将短暂重新连接，运行中的终端由 HC 保留。" : "同一系统用户的 Huhu Vault 共用这个安装。更新后将重新核对可执行文件和服务版本。"}</p>
      </Dialog>
    </section>
  );
}
