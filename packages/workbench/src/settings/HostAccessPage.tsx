import {
  PublicHostConfigSchema,
  isBlockedHttpPort,
  publicHostOrigin,
  webKeyLink,
  type AccessKeyCreateResult,
  type AccessKeyPurpose,
  type HostAccessStatus,
  type PublicHostConfig,
  type PublicHostStatus,
  type WorkbenchAccessKey,
} from "@huhu/contracts";
import { Badge, Button, CopyFeedbackButton, DataTable, Dialog, Field, SettingsGroup, SettingsRow } from "@huhu/ui";
import { Plus } from "lucide-react";
import { useState } from "react";
import { host } from "./host.js";
import { useCapability, useEngine, useHasCapability } from "../engine-client/react.js";

const automatic = { enabled: false, bind: "127.0.0.1", port: 0 };
const keyLabel = (purpose: AccessKeyPurpose) => (purpose === "web" ? "Web Key" : "Tool Key");

function HostConnectionForm({ info, canConfigure, refresh }: { info: HostAccessStatus; canConfigure: boolean; refresh(): void }) {
  const engine = useEngine();
  const { listener, engineMode, mcpEnabled, localMcpUrl } = info;
  const initial = listener.requested ?? automatic;
  const [enabled, setEnabled] = useState(initial.enabled);
  const [bind, setBind] = useState(initial.bind);
  const [port, setPort] = useState(String(initial.port));
  const [origin, setOrigin] = useState(listener.requested?.publicOrigin ?? "");
  const [stopping, setStopping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = listener.state === "running" ? listener : undefined;
  const publicAddress = publicHostOrigin(listener, engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined);
  const statusLabel = { stopped: "已停止", running: "运行中", error: "启动失败", starting: "正在启动", closing: "正在停止" }[listener.state];

  async function apply(config: PublicHostConfig) {
    setBusy(true);
    setError("");
    try {
      await engine.call<PublicHostStatus>("host.configure", config);
      setStopping(false);
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法应用 Host 设置");
    } finally {
      setBusy(false);
    }
  }
  function submit(approved: boolean) {
    if (!canConfigure || busy) return;
    if (!/^\d+$/.test(port) || Number(port) > 65535) return setError("端口应为 0 到 65535 的整数。0 代表自动选择。");
    if (isBlockedHttpPort(Number(port))) return setError("浏览器限制了此端口。请选择可用的 HTTP 端口。");
    const url = origin.trim();
    const config = PublicHostConfigSchema.safeParse({ enabled, bind: bind.trim(), port: Number(port), ...(url && { publicOrigin: url }) });
    if (!config.success) return setError("请检查监听 IP 和公开 Origin。Origin 只能包含主机和可选端口。");
    if (active && !enabled && !approved) return setStopping(true);
    void apply(config.data);
  }
  return (
    <>
      <SettingsGroup title="监听与连接" actions={<Badge tone={active ? "success" : listener.state === "error" ? "danger" : "neutral"}>{statusLabel}</Badge>}>
        <form
          className="host-access-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
        >
          <SettingsRow title="公开 Host" description="通过局域网或部署者配置的 HTTPS 反向代理访问当前 Vault。">
            <label>
              <input type="checkbox" role="switch" checked={enabled} disabled={!canConfigure || busy} onChange={(e) => setEnabled(e.target.checked)} /> 允许浏览器访问
            </label>
          </SettingsRow>
          <SettingsRow title="Engine 模式" description={engineMode === "resident" ? "桌面退出后服务继续运行。" : "桌面退出时对外服务一并停止。"}>
            <Badge>{engineMode === "resident" ? "常驻" : "临时"}</Badge>
          </SettingsRow>
          <div className="host-access-fields">
            <Field label="监听地址" htmlFor="host-bind">
              <input id="host-bind" className="hu-input" list="host-listeners" autoCapitalize="none" spellCheck={false} disabled={!canConfigure || busy} value={bind} onChange={(e) => setBind(e.target.value)} />
              <datalist id="host-listeners">
                {["127.0.0.1", "0.0.0.0", "::1", "::"].map((ip) => (
                  <option key={ip} value={ip} />
                ))}
              </datalist>
            </Field>
            <Field label="端口" htmlFor="host-port">
              <input id="host-port" className="hu-input" type="number" inputMode="numeric" min={0} max={65535} disabled={!canConfigure || busy} value={port} onChange={(e) => setPort(e.target.value)} />
            </Field>
            <Field label="公开 HTTP(S) Origin（可选）" htmlFor="host-origin">
              <input id="host-origin" className="hu-input" type="url" placeholder="https://huhu.example" autoCapitalize="none" spellCheck={false} disabled={!canConfigure || busy} value={origin} onChange={(e) => setOrigin(e.target.value)} />
            </Field>
          </div>
          <div className="host-access-actions">
            {canConfigure ? (
              <Button type="submit" variant="primary" loading={busy}>
                应用设置
              </Button>
            ) : (
              <p>可在桌面或本机控制端修改监听设置。</p>
            )}
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
        {listener.state === "error" && <p role="alert">{listener.message}</p>}
        {active?.addresses.map(({ url, interfaceName }) => (
          <SettingsRow key={url} title={interfaceName ?? "本机地址"} description={<code>{url}</code>}>
            <CopyFeedbackButton label="复制访问地址" value={url} />
          </SettingsRow>
        ))}
        <SettingsRow title="公开 MCP" description={mcpEnabled && publicAddress ? <code>{publicAddress}/mcp</code> : mcpEnabled ? "开启公开 Host 后显示地址。" : "MCP 未启用。"} />
        <SettingsRow
          title="私有 MCP"
          description={
            localMcpUrl ? (
              <>
                <code>{localMcpUrl}</code> · 仅本机
              </>
            ) : (
              "仅本机可用。"
            )
          }
        />
      </SettingsGroup>
      <Dialog
        open={stopping}
        title="停止公开 Host？"
        busy={busy}
        onClose={() => setStopping(false)}
        actions={
          <>
            <Button disabled={busy} onClick={() => setStopping(false)}>
              取消
            </Button>
            <Button variant="danger" loading={busy} onClick={() => submit(true)}>
              停止公开 Host
            </Button>
          </>
        }
      >
        <p>当前 Web 会话和公开 MCP 连接将断开。访问 Key 和本机工作台会保留。</p>
        {error && <p role="alert">{error}</p>}
      </Dialog>
    </>
  );
}

function AccessKeys({ listener, readOnly }: { listener: PublicHostStatus; readOnly: boolean }) {
  const engine = useEngine();
  const keys = useCapability<WorkbenchAccessKey[]>("access.keys.list");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState<AccessKeyPurpose>("web");
  const [created, setCreated] = useState<AccessKeyCreateResult | null>(null);
  const [revoking, setRevoking] = useState<WorkbenchAccessKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rows = (keys.data ?? []).filter((k) => (!filter || k.purpose === filter) && (k.name + " " + k.id).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const link = created?.purpose === "web" ? webKeyLink(listener, created.token, engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined) : undefined;
  async function change(action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
      await keys.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "访问 Key 操作失败");
    } finally {
      setBusy(false);
    }
  }
  const close = () => {
    if (!busy) {
      setCreating(false);
      setRevoking(null);
      setError("");
    }
  };
  return (
    <>
      <SettingsGroup
        title="访问 Key"
        actions={
          <Button
            variant="primary"
            icon={Plus}
            disabled={readOnly}
            onClick={() => {
              setName("");
              setPurpose("web");
              setError("");
              setCreating(true);
            }}
          >
            创建 Key
          </Button>
        }
      >
        <div className="host-access-fields">
          <Field label="查找 Key" htmlFor="key-search">
            <input id="key-search" type="search" placeholder="名称或 ID" className="hu-input" value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          <Field label="用途" htmlFor="key-filter">
            <select id="key-filter" className="hu-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">全部用途</option>
              <option value="web">Web Key</option>
              <option value="tool">Tool Key</option>
            </select>
          </Field>
        </div>
        {keys.isError ? (
          <p role="alert">{keys.error.message}</p>
        ) : keys.isPending ? (
          <p role="status">正在读取 Key…</p>
        ) : rows.length ? (
          <DataTable
            label="访问 Key 列表"
            rows={rows}
            rowKey={(row) => row.id}
            columns={[
              {
                id: "name",
                header: "名称",
                cell: (key) => (
                  <div>
                    <strong>{key.name}</strong>
                    <small className="host-key-id">{key.id}</small>
                  </div>
                ),
              },
              { id: "purpose", header: "用途", cell: (key) => <Badge>{keyLabel(key.purpose)}</Badge> },
              { id: "sessions", header: "浏览器会话", cell: (key) => (key.purpose === "web" ? key.sessions : "—") },
              { id: "created", header: "创建日期", cell: (key) => new Date(key.createdAt).toLocaleDateString() },
              {
                id: "revoke",
                header: "操作",
                cell: (key) => (
                  <Button
                    disabled={readOnly}
                    aria-label={`撤销 ${key.name}`}
                    variant="ghost"
                    onClick={() => {
                      setError("");
                      setRevoking(key);
                    }}
                  >
                    撤销
                  </Button>
                ),
              },
            ]}
          />
        ) : (
          <p>未找到符合条件的 Key。</p>
        )}
      </SettingsGroup>
      <Dialog
        open={creating}
        title="创建访问 Key"
        busy={busy}
        onClose={close}
        actions={
          <>
            <Button disabled={busy} onClick={close}>
              取消
            </Button>
            <Button variant="primary" type="submit" form="create-access-key" disabled={!name.trim()} loading={busy}>
              创建 Key
            </Button>
          </>
        }
      >
        <form
          id="create-access-key"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void change(async () => {
              const key = await engine.call<AccessKeyCreateResult>("access.keys.create", { name: name.trim(), purpose });
              setCreating(false);
              setCreated(key);
            });
          }}
        >
          <Field label="名称" htmlFor="create-key-name">
            <input id="create-key-name" className="hu-input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="用途" htmlFor="create-key-purpose">
            <select id="create-key-purpose" className="hu-input" value={purpose} onChange={(e) => setPurpose(e.target.value === "tool" ? "tool" : "web")}>
              <option value="web">Web Key · 浏览器工作台</option>
              <option value="tool">Tool Key · API 与 MCP</option>
            </select>
          </Field>
          {error && <p role="alert">{error}</p>}
        </form>
      </Dialog>
      <Dialog
        open={!!created}
        title="请保存访问 Key"
        onClose={() => setCreated(null)}
        actions={
          <Button variant="primary" onClick={() => setCreated(null)}>
            完成
          </Button>
        }
      >
        {created && (
          <>
            <p>明文只在本次创建后显示。</p>
            <SettingsRow title={keyLabel(created.purpose)} description={<code>{created.token}</code>}>
              <CopyFeedbackButton label="复制 Key" value={created.token} />
            </SettingsRow>
            {link && (
              <SettingsRow title="工作台登录链接" description={<code>{link}</code>}>
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => {
                    const open = host()?.openExternal;
                    if (open) {
                      event.preventDefault();
                      void open(link).then(
                        (opened) => {
                          if (!opened) setError("未打开浏览器，可复制登录链接。");
                        },
                        () => setError("未打开浏览器，可复制登录链接。"),
                      );
                    }
                  }}
                >
                  试用链接
                </a>{" "}
                <CopyFeedbackButton label="复制登录链接" value={link} />
              </SettingsRow>
            )}
            {error && <p role="alert">{error}</p>}
            {created.purpose === "tool" && <p>通过 Bearer 凭据调用已开放的 API 或 MCP 工具。</p>}
          </>
        )}
      </Dialog>
      <Dialog
        open={!!revoking}
        title={`撤销「${revoking?.name ?? ""}」？`}
        busy={busy}
        onClose={close}
        actions={
          <>
            <Button onClick={close} disabled={busy}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => {
                if (revoking)
                  void change(async () => {
                    await engine.call("access.keys.revoke", { id: revoking.id });
                    setRevoking(null);
                  });
              }}
            >
              确认撤销
            </Button>
          </>
        }
      >
        {revoking && <p>{revoking.purpose === "web" ? `此 Key 的 ${revoking.sessions} 个浏览器会话将结束。` : "使用此 Key 的 API 与 MCP 客户端将失去访问权限。"}</p>}
        {error && <p role="alert">{error}</p>}
      </Dialog>
    </>
  );
}

export function HostAccessPage() {
  const status = useCapability<HostAccessStatus>("host.status");
  const canConfigure = useHasCapability("host.configure");
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const readOnly = vault.data?.readOnly === true;
  if (!status.data) return <p role={status.isError ? "alert" : "status"}>{status.isError ? status.error.message : "正在读取 Host 状态…"}</p>;
  return (
    <div className="host-access-settings">
      {readOnly && <p role="status">当前 Vault 为只读，无法修改监听设置或访问 Key。</p>}
      <HostConnectionForm key={JSON.stringify(status.data.listener.requested)} info={status.data} canConfigure={canConfigure && !readOnly} refresh={() => void status.refetch()} />
      <AccessKeys listener={status.data.listener} readOnly={readOnly} />
    </div>
  );
}
