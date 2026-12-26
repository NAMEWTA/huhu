import "./gateway.css";
import type { HostAccessStatus } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Disclosure, Badge, Banner, Button, CrossfadeSwitch, Dialog, EmptyState, Field, PageHead } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { Activity, Blocks, Command, Folder, HeartPulse, Monitor, Play, Plug, Server, Settings } from "lucide-react";
import { useRef, useState } from "react";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleProps } from "../contributions.js";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "../settings/WorkbenchTimeZone.js";
import { tGateway as g } from "../i18n/zh-CN.js";
import { openSettings, type UiState } from "../state/ui-store.js";
import { CliSection } from "./CliSection.js";

interface AuditRow {
  at: string;
  entry: string;
  capability: string;
  code: string;
  ms: number;
}
function maskCredentialText(value: string) {
  return value.replace(/huhu_[\w-]{32}|Bearer\s+[^\s"]+/gi, "已隐藏");
}

function maskCredentials(key: string, value: unknown) {
  if (
    /^(?:password|passphrase|secret|token|(?:access|refresh|id)[_-]?token|authorization|cookie|api[_-]?key|private[_-]?key)$/i.test(
      key,
    )
  )
    return "已隐藏";
  return typeof value === "string" ? maskCredentialText(value) : value;
}

type Verdict = { found: boolean; identities: { identity: string; allowed: boolean; reason: string }[] };

const TITLE: Record<string, string> = { cli: "CLI 命令行", server: "服务端", desktop: "桌面宿主" };

export function GatewayModule({ section, ui }: ModuleProps & { ui: StoreApi<UiState> }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const desktop = engine.endpoint.host.kind === "desktop";
  const publicHost = useCapability<HostAccessStatus>("host.status", {}, { enabled: section === "server" });
  const qc = useQueryClient();
  const cancelDanger = useRef<HTMLButtonElement>(null);
  const [clearingAudit, setClearingAudit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bench, setBench] = useState("");
  const [argsText, setArgsText] = useState("{}");
  const [invoked, setInvoked] = useState<{ ok: boolean; code: string; body: string } | null>(null);
  const audit = useCapability<AuditRow[]>("gateway.audit.list", {}, { enabled: section === "server" });
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });
  async function act<T>(cap: string, input: unknown): Promise<T | null> {
    setError(null);
    try {
      const r = await engine.call<T>(cap, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  const argsError = (() => {
    try {
      const v: unknown = JSON.parse(argsText);
      return v !== null && typeof v === "object" && !Array.isArray(v) ? null : "参数必须是 JSON 对象";
    } catch {
      return "不是合法的 JSON";
    }
  })();
  async function invoke(): Promise<void> {
    if (argsError || !bench.trim()) return;
    try {
      const data = await engine.call<unknown>(bench.trim(), JSON.parse(argsText), { write: true });
      setInvoked({ ok: true, code: "OK", body: JSON.stringify(data, maskCredentials, 2) ?? "null" });
    } catch (e) {
      setInvoked({
        ok: false,
        code: e instanceof CapabilityError ? e.code : "ERROR",
        body: maskCredentialText(e instanceof Error ? e.message : String(e)),
      });
    }
    await refresh();
  }

  const tester = desktop ? (
    <div className="hu-panel-frame shell-capability-tester" role="group" aria-label="开发者测试台">
      <Disclosure label="开发者测试台">
        <p className="hu-hint-text">{g.benchHint}</p>
        <form
          className="shell-tester-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void act<Verdict>("gateway.check", { capability: bench.trim() }).then((r) => setVerdict(r));
          }}
        >
          <div className="hu-stack">
            <Field label="能力">
              <input
                aria-label={g.bench}
                placeholder="tasks.create"
                value={bench}
                onChange={(e) => {
                  setBench(e.target.value);
                  setInvoked(null);
                  setVerdict(null);
                }}
              />
            </Field>
            <Button type="submit" variant="primary" icon={Play} disabled={!bench.trim()}>
              {g.check}
            </Button>
          </div>
          <div className="shell-tester-output">
            {verdict ? (
              verdict.found ? (
                verdict.identities.map((v) => (
                  <div
                    key={v.identity}
                    className="row"
                    data-testid="bench-row"
                    data-identity={v.identity}
                    data-allowed={v.allowed}
                  >
                    <strong>{v.identity}</strong>
                    <Badge tone={v.allowed ? "success" : "danger"}>{v.allowed ? g.allowed : g.denied}</Badge>
                    <span className="small muted">{v.reason}</span>
                  </div>
                ))
              ) : (
                <p role="status" data-testid="bench-notfound">
                  {g.notFound}
                </p>
              )
            ) : (
              <div className="shell-tester-empty">
                <Plug size={27} aria-hidden />
                <p>
                  选择能力并发起检查
                  <br />
                  这里会显示每个入口是否允许调用
                </p>
              </div>
            )}
          </div>
        </form>
        <form
          className="tester-invoke"
          onSubmit={(e) => {
            e.preventDefault();
            void invoke();
          }}
        >
          <Field label="参数（JSON）" error={argsError}>
            <textarea
              aria-label="调用参数 JSON"
              rows={5}
              spellCheck={false}
              className="mono"
              value={argsText}
              onChange={(e) => (setArgsText(e.target.value), setInvoked(null))}
            />
          </Field>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              icon={Play}
              disabled={!bench.trim() || argsError !== null}
              data-testid="bench-invoke"
            >
              调用
            </Button>
            <span className="small muted">测试台以桌面身份调用，与外部开放状态无关；写入类调用会真实执行。</span>
          </div>
          {invoked ? (
            <div className="shell-tester-output" data-testid="bench-result" data-ok={invoked.ok}>
              <Badge tone={invoked.ok ? "success" : "danger"}>{invoked.ok ? "成功" : `失败 · ${invoked.code}`}</Badge>
              <pre className="code-block">{invoked.body}</pre>
            </div>
          ) : null}
        </form>
      </Disclosure>
    </div>
  ) : null;

  return (
    <div className="hu-module-layout" data-testid="gateway-module">
      <div className="hu-view-content shell-interfaces-view">
        <PageHead title={TITLE[section] ?? TITLE["cli"]!} />
        <div className="hu-scroll hu-page-gutter">
          {error && !clearingAudit ? (
            <div role="alert" className="hu-callout danger">
              <p>{error}</p>
            </div>
          ) : null}
          {section === "server" && publicHost.isError && (
            <Banner tone="danger" action={<Button onClick={() => void refresh()}>重试读取状态</Button>}>
              无法读取宿主监听状态。
            </Banner>
          )}
          <CrossfadeSwitch
            activeKey={TITLE[section] ? section : "cli"}
            paneClassName="hu-stack"
            panes={[
              {
                key: TITLE[section] ? section : "cli",
                node:
                  section !== "server" && section !== "desktop" ? (
                    <CliSection />
                  ) : section === "server" ? (
                    <>
                      <section className="hu-card hu-gateway-overview">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Server size={24} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>浏览器访问</h2>
                            <p>
                              {publicHost.isError
                                ? "监听状态未知。"
                                : publicHost.data?.listener.state === "running"
                                  ? `监听 ${publicHost.data.listener.bind}，端口 ${publicHost.data.listener.port}`
                                  : publicHost.data?.listener.state === "error"
                                    ? publicHost.data.listener.message
                                    : publicHost.isPending
                                      ? "正在读取监听状态…"
                                      : publicHost.data?.listener.state === "starting"
                                        ? "正在启动…"
                                        : publicHost.data?.listener.state === "closing"
                                          ? "正在停止…"
                                          : "浏览器访问已停止。"}
                            </p>
                          </div>
                          <Button icon={Settings} onClick={() => openSettings(ui, "host-access")}>
                            网页与远程访问
                          </Button>
                        </div>
                      </section>
                      <section className="hu-card hu-stack shell-system-card" data-testid="gateway-audit">
                        <div className="shell-card-head">
                          <h2>调用记录</h2>
                          <Button
                            disabled={(audit.data ?? []).length === 0}
                            data-testid="audit-clear"
                            onClick={() => {
                              setError(null);
                              setClearingAudit(true);
                            }}
                          >
                            清空
                          </Button>
                        </div>
                        <p className="hu-hint-text">
                          只记录外部入口（CLI / MCP / HTTP）的调用：时间、入口、能力、结果与耗时，不含输入内容。
                        </p>
                        {audit.isError ? (
                          <Banner
                            tone="danger"
                            action={<Button onClick={() => void audit.refetch()}>重试读取记录</Button>}
                          >
                            无法读取调用记录。
                          </Banner>
                        ) : audit.isPending ? (
                          <p role="status">正在读取调用记录…</p>
                        ) : (audit.data ?? []).length === 0 ? (
                          <EmptyState icon={Activity} title="还没有外部调用" />
                        ) : (
                          <DataTable
                            label="外部调用记录"
                            rows={(audit.data ?? []).slice(0, 500)}
                            rowKey={(r) => `${r.at}-${r.capability}-${r.entry}-${r.ms}`}
                            rowTestId="audit-row"
                            columns={[
                              {
                                id: "at",
                                header: "时间",
                                width: 185,
                                cell: (r) => formatVaultInstant(r.at, zone, { seconds: true }),
                              },
                              { id: "entry", header: "入口", width: 90, cell: (r) => r.entry },
                              {
                                id: "capability",
                                header: "能力",
                                width: 260,
                                cell: (r) => <code>{r.capability}</code>,
                              },
                              {
                                id: "code",
                                header: "结果",
                                width: 130,
                                cell: (r) => <Badge tone={r.code === "OK" ? "success" : "danger"}>{r.code}</Badge>,
                              },
                              { id: "ms", header: "耗时", width: 90, cell: (r) => `${r.ms} ms` },
                            ]}
                          />
                        )}
                      </section>
                      {tester}
                    </>
                  ) : !desktop ? (
                    <Banner>本机交互入口仅在桌面工作台可用。</Banner>
                  ) : (
                    <>
                      <section className="hu-card hu-gateway-overview">
                        <div className="row">
                          <span className="shell-plugin-large-icon">
                            <Monitor size={26} aria-hidden />
                          </span>
                          <div className="hu-flex-fill">
                            <h2>本机工作台</h2>
                            <p>从系统文件管理器打开资料库，或前往设置调整连接。</p>
                          </div>
                        </div>
                      </section>
                      <section className="hu-card hu-stack shell-system-card">
                        <div className="shell-card-head">
                          <h2>桌面交互入口</h2>
                        </div>
                        <div className="shell-desktop-action-grid">
                          <Button icon={Folder} onClick={() => openSettings(ui, "vault")}>
                            Vault配置
                          </Button>
                          <Button icon={Command} onClick={() => ui.getState().setPaletteOpen(true)}>
                            命令面板
                          </Button>
                          <Button icon={Blocks} onClick={() => ui.getState().openModule("plugins")}>
                            插件生命周期
                          </Button>
                          <Button icon={HeartPulse} onClick={() => ui.getState().openModule("health")}>
                            宿主诊断
                          </Button>
                        </div>
                      </section>
                    </>
                  ),
              },
            ]}
          />
        </div>
        <Dialog
          open={clearingAudit}
          title="清空网关调用记录？"
          initialFocusRef={cancelDanger}
          error={error}
          busy={deleting}
          onClose={() => {
            setClearingAudit(false);
          }}
          actions={
            <>
              <Button
                ref={cancelDanger}
                disabled={deleting}
                onClick={() => {
                  setClearingAudit(false);
                }}
              >
                取消
              </Button>
              <Button
                variant="danger"
                loading={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    const result = await act("gateway.audit.clear", {});
                    if (result !== null) {
                      setClearingAudit(false);
                    }
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                确认清空
              </Button>
            </>
          }
        >
          <p>该操作会移除现有调用记录。</p>
        </Dialog>
      </div>
    </div>
  );
}
