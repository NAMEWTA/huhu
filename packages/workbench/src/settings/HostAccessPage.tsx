import "./host-access.css";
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
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  Disclosure,
  Badge,
  Button,
  ChoiceSwitch,
  CopyFeedbackButton,
  CrossfadeSwitch,
  Dialog,
  Field,
  SearchBox,
  Select,
  SettingsGroup,
  SettingsRow,
  useRetainedValue,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { host } from "./host.js";
import { useCapability, useEngine, useHasCapability } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "./WorkbenchTimeZone.js";

const automatic = { enabled: false, bind: "127.0.0.1", port: 0 };
const keyLabel = (purpose: AccessKeyPurpose) => (purpose === "web" ? "网页访问密钥" : "外部工具访问密钥");

function HostConnectionForm({
  info,
  canConfigure,
  refresh,
}: {
  info: HostAccessStatus;
  canConfigure: boolean;
  refresh(): void;
}) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback();
  const { listener, engineMode, mcpEnabled, localMcpUrl } = info;
  const initial = listener.requested ?? automatic;
  const [enabled, setEnabled] = useState(initial.enabled);
  const [bind, setBind] = useState(initial.bind);
  const [port, setPort] = useState(String(initial.port));
  const configuredOrigin = listener.requested?.publicOrigin ?? "";
  const [origin, setOrigin] = useState(configuredOrigin);
  const [advanced, setAdvanced] = useState(Boolean(configuredOrigin));
  const originField = useRef<HTMLInputElement>(null);
  const focusOrigin = useRef(false);
  useLayoutEffect(() => {
    if (advanced && focusOrigin.current) {
      focusOrigin.current = false;
      originField.current?.focus();
    }
  }, [advanced]);
  const [stopping, setStopping] = useState(false);
  const configuring = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changed =
    enabled !== initial.enabled ||
    bind !== initial.bind ||
    port !== String(initial.port) ||
    origin !== configuredOrigin;
  function discard() {
    setEnabled(initial.enabled);
    setBind(initial.bind);
    setPort(String(initial.port));
    setOrigin(configuredOrigin);
    setAdvanced(Boolean(configuredOrigin));
    setError("");
  }
  const active = listener.state === "running" ? listener : undefined;
  const publicAddress = publicHostOrigin(
    listener,
    engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined,
  );
  const statusLabel = {
    stopped: "已停止",
    running: "运行中",
    error: "启动失败",
    starting: "正在启动",
    closing: "正在停止",
  }[listener.state];

  async function apply(config: PublicHostConfig) {
    if (configuring.current) return;
    configuring.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = await engine.call<PublicHostStatus>("host.configure", config);
      refresh();
      if (updated.state === "error") {
        setError(updated.message);
        return;
      }
      setStopping(false);
      if (updated.state === "running" && config.enabled) feedback("已更新网页访问设置", "success");
      else if (updated.state === "stopped" && !config.enabled) feedback("已停止网页访问", "success");
      else feedback("已提交设置，请查看最新监听状态。", "info");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法应用网页访问设置");
    } finally {
      configuring.current = false;
      setBusy(false);
    }
  }
  function submit(approved: boolean) {
    if (!canConfigure || busy) return;
    if (!enabled) {
      if (active && !approved) return setStopping(true);
      void apply({ ...initial, enabled: false });
      return;
    }
    if (!/^\d+$/.test(port) || Number(port) > 65535) return setError("端口应为 0 到 65535 的整数。0 代表自动选择。");
    if (isBlockedHttpPort(Number(port))) return setError("浏览器限制了此端口。请选择可用的 HTTP 端口。");
    const url = origin.trim();
    const config = PublicHostConfigSchema.safeParse({
      enabled,
      bind: bind.trim(),
      port: Number(port),
      ...(url && { publicOrigin: url }),
    });
    if (!config.success) {
      if (config.error.issues.some((issue) => issue.path[0] === "publicOrigin")) {
        if (advanced) originField.current?.focus();
        else {
          focusOrigin.current = true;
          setAdvanced(true);
        }
        return setError("外部访问域名只能包含 HTTP 或 HTTPS 协议、主机和可选端口。");
      }
      return setError("请检查监听地址，输入有效的 IPv4 或 IPv6 地址。");
    }
    void apply(config.data);
  }
  return (
    <>
      <SettingsGroup
        title="监听与连接"
        actions={
          <Badge tone={active ? "success" : listener.state === "error" ? "danger" : "neutral"}>{statusLabel}</Badge>
        }
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
        >
          <SettingsRow title="网页与远程访问" description="允许通过局域网或已配置的 HTTPS 域名访问当前资料库。">
            <ChoiceSwitch
              label="允许浏览器访问"
              checked={enabled}
              disabled={!canConfigure || busy}
              onChange={setEnabled}
            />
          </SettingsRow>
          <SettingsRow
            title="服务运行方式"
            description={engineMode === "resident" ? "桌面退出后服务继续运行。" : "桌面退出时对外服务一并停止。"}
          >
            <Badge>{engineMode === "resident" ? "常驻" : "临时"}</Badge>
          </SettingsRow>
          <CrossfadeSwitch
            activeKey={enabled ? "network" : null}
            panes={
              enabled
                ? [
                    {
                      key: "network",
                      node: (
                        <>
                          <div className="shell-host-access-fields" data-testid="host-network-fields">
                            <Field label="监听地址" htmlFor="host-bind">
                              <input
                                id="host-bind"
                                className="hu-input"
                                list="host-listeners"
                                autoCapitalize="none"
                                spellCheck={false}
                                disabled={!canConfigure || busy}
                                value={bind}
                                onChange={(e) => setBind(e.target.value)}
                              />
                              <datalist id="host-listeners">
                                {["127.0.0.1", "0.0.0.0", "::1", "::"].map((ip) => (
                                  <option key={ip} value={ip} />
                                ))}
                              </datalist>
                            </Field>
                            <Field label="端口" htmlFor="host-port">
                              <input
                                id="host-port"
                                className="hu-input"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={65535}
                                disabled={!canConfigure || busy}
                                value={port}
                                onChange={(e) => setPort(e.target.value)}
                              />
                            </Field>
                          </div>
                          <Disclosure label="高级选项" open={advanced} onOpenChange={setAdvanced}>
                            <Field label="外部访问域名（HTTPS，可选）" htmlFor="host-origin">
                              <input
                                ref={originField}
                                id="host-origin"
                                className="hu-input"
                                type="url"
                                placeholder="https://huhu.example"
                                autoCapitalize="none"
                                spellCheck={false}
                                disabled={!canConfigure || busy}
                                value={origin}
                                onChange={(e) => setOrigin(e.target.value)}
                              />
                            </Field>
                          </Disclosure>
                        </>
                      ),
                    },
                  ]
                : []
            }
          />
          <div className="shell-host-access-actions">
            {canConfigure ? (
              <>
                <Button type="button" disabled={!changed || busy} onClick={discard}>
                  取消更改
                </Button>
                <Button type="submit" variant="primary" loading={busy}>
                  应用设置
                </Button>
              </>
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
        <SettingsRow
          title="外部 MCP 地址"
          description={
            mcpEnabled && publicAddress ? (
              <code>{publicAddress}/mcp</code>
            ) : mcpEnabled ? (
              "开启网页访问后显示地址。"
            ) : (
              "MCP 未启用。"
            )
          }
        >
          {mcpEnabled && publicAddress ? (
            <CopyFeedbackButton label="复制外部 MCP 地址" value={`${publicAddress}/mcp`} />
          ) : null}
        </SettingsRow>
        <SettingsRow
          title="本机 MCP 地址"
          description={
            localMcpUrl ? (
              <>
                <code>{localMcpUrl}</code> · 仅本机
              </>
            ) : (
              "仅本机可用。"
            )
          }
        >
          {localMcpUrl ? <CopyFeedbackButton label="复制本机 MCP 地址" value={localMcpUrl} /> : null}
        </SettingsRow>
      </SettingsGroup>
      <Dialog
        open={stopping}
        title="停止网页访问？"
        busy={busy}
        onClose={() => setStopping(false)}
        actions={
          <>
            <Button disabled={busy} onClick={() => setStopping(false)}>
              取消
            </Button>
            <Button variant="danger" loading={busy} onClick={() => submit(true)}>
              停止网页访问
            </Button>
          </>
        }
      >
        <p>当前网页会话和外部 MCP 连接会断开。已创建的访问密钥和本机工作台会保留。</p>
        {error && <p role="alert">{error}</p>}
      </Dialog>
    </>
  );
}

function AccessKeys({ listener, readOnly }: { listener: PublicHostStatus; readOnly: boolean }) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const keys = useCapability<WorkbenchAccessKey[]>("access.keys.list");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState<AccessKeyPurpose>("web");
  const [created, setCreated] = useState<AccessKeyCreateResult | null>(null);
  const [showCreated, setShowCreated] = useState(false);
  const [inspecting, setInspecting] = useState<WorkbenchAccessKey | null>(null);
  const [revoking, setRevoking] = useState<WorkbenchAccessKey | null>(null);
  const changing = useRef(false);
  const revokePreview = useRetainedValue(revoking);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rows = (keys.data ?? []).filter(
    (k) =>
      (!filter || k.purpose === filter) &&
      (k.name + " " + k.id).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  const link =
    created?.purpose === "web"
      ? webKeyLink(
          listener,
          created.token,
          engine.endpoint.host.kind === "browser" ? engine.endpoint.baseUrl : undefined,
        )
      : undefined;
  async function change(action: () => Promise<void>) {
    if (changing.current) return;
    changing.current = true;
    setError("");
    setBusy(true);
    try {
      await action();
      await keys.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法管理访问密钥");
    } finally {
      changing.current = false;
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
        title="访问密钥"
        actions={
          <Button
            variant="primary"
            icon={Plus}
            disabled={readOnly || busy || showCreated}
            onClick={() => {
              setName("");
              setPurpose("web");
              setError("");
              setCreating(true);
            }}
          >
            创建密钥
          </Button>
        }
      >
        <div className="shell-host-access-fields">
          <Field label="查找密钥">
            <SearchBox label="查找密钥" placeholder="输入名称" value={search} onChange={setSearch} />
          </Field>
          <Field label="用途" htmlFor="key-filter">
            <Select id="key-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">全部用途</option>
              <option value="web">{keyLabel("web")}</option>
              <option value="tool">{keyLabel("tool")}</option>
            </Select>
          </Field>
        </div>
        {keys.isError ? (
          <p role="alert">{keys.error.message}</p>
        ) : keys.isPending ? (
          <p role="status">正在读取访问密钥…</p>
        ) : rows.length ? (
          <DataTable
            label="访问密钥列表"
            rows={rows}
            rowKey={(row) => row.id}
            columns={[
              {
                id: "name",
                header: "名称",
                cell: (key) => (
                  <div>
                    <strong>{key.name}</strong>
                    <Button
                      variant="ghost"
                      controlSize="compact"
                      aria-label={`核对指纹 · ${key.name}`}
                      onClick={() => setInspecting(key)}
                    >
                      核对指纹
                    </Button>
                  </div>
                ),
              },
              { id: "purpose", header: "用途", cell: (key) => <Badge>{keyLabel(key.purpose)}</Badge> },
              { id: "sessions", header: "浏览器会话", cell: (key) => (key.purpose === "web" ? key.sessions : "—") },
              {
                id: "created",
                header: "创建时间",
                cell: (key) => formatVaultInstant(key.createdAt, zone, { includeYear: true }),
              },
              {
                id: "revoke",
                header: "操作",
                cell: (key) => (
                  <Button
                    disabled={readOnly || busy || showCreated}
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
          <p>未找到符合条件的密钥。</p>
        )}
      </SettingsGroup>
      <Dialog open={!!inspecting} title="核对密钥指纹" onClose={() => setInspecting(null)}>
        {inspecting && (
          <SettingsRow
            title={inspecting.name}
            description={
              <>
                公开标识 <code>{inspecting.id}</code>
              </>
            }
          >
            <CopyFeedbackButton label="复制密钥标识" value={inspecting.id} />
          </SettingsRow>
        )}
      </Dialog>
      <Dialog
        open={creating}
        title="创建访问密钥"
        busy={busy}
        onClose={close}
        onClosed={() => {
          if (created) setShowCreated(true);
        }}
        actions={
          <>
            <Button disabled={busy} onClick={close}>
              取消
            </Button>
            <Button variant="primary" type="submit" form="create-access-key" disabled={!name.trim()} loading={busy}>
              创建密钥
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
              const key = await engine.call<AccessKeyCreateResult>("access.keys.create", {
                name: name.trim(),
                purpose,
              });
              setCreating(false);
              setCreated(key);
            });
          }}
        >
          <Field label="名称" htmlFor="create-key-name">
            <input
              id="create-key-name"
              className="hu-input"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="用途" htmlFor="create-key-purpose">
            <Select
              id="create-key-purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value === "tool" ? "tool" : "web")}
            >
              <option value="web">{keyLabel("web")} · 浏览器工作台</option>
              <option value="tool">{keyLabel("tool")} · API 与 MCP</option>
            </Select>
          </Field>
          {error && <p role="alert">{error}</p>}
        </form>
      </Dialog>
      <Dialog
        open={showCreated}
        title="请保存访问密钥"
        onClose={() => setShowCreated(false)}
        onClosed={() => setCreated(null)}
        actions={
          <Button variant="primary" onClick={() => setShowCreated(false)}>
            完成
          </Button>
        }
      >
        {created && (
          <>
            <p>明文只在本次创建后显示。</p>
            <SettingsRow title={keyLabel(created.purpose)} description={<code>{created.token}</code>}>
              <CopyFeedbackButton label="复制访问密钥" value={created.token} />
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
            {created.purpose === "tool" && <p>使用此访问凭据调用已开放的 API 或 MCP 工具。</p>}
          </>
        )}
      </Dialog>
      <Dialog
        open={!!revoking}
        title={`撤销「${revokePreview?.name ?? ""}」？`}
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
        {revokePreview && (
          <p>
            {revokePreview.purpose === "web"
              ? `此密钥的 ${revokePreview.sessions} 个浏览器会话将结束。`
              : "使用此密钥的 API 与 MCP 客户端将失去访问权限。"}
          </p>
        )}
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
  const canWrite = vault.data?.readOnly === false && !vault.isError;
  if (status.isError || vault.isError)
    return (
      <div role="alert" className="hu-callout danger">
        <p>{status.error?.message ?? vault.error?.message ?? "无法读取网页访问状态。"}</p>
        <Button
          onClick={() => {
            void status.refetch();
            void vault.refetch();
          }}
        >
          重试读取
        </Button>
      </div>
    );
  if (!status.data) return <p role="status">正在读取网页访问状态…</p>;
  return (
    <div className="shell-host-access-settings">
      {readOnly && <p role="status">当前资料库为只读，无法修改监听设置或访问密钥。</p>}
      <HostConnectionForm
        key={JSON.stringify(status.data.listener.requested)}
        info={status.data}
        canConfigure={canConfigure && canWrite}
        refresh={() => void status.refetch()}
      />
      <AccessKeys listener={status.data.listener} readOnly={!canWrite} />
    </div>
  );
}
