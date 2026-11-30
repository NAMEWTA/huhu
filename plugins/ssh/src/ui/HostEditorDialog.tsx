import { Button, Field, FormDialog, IconButton } from "@huhu/ui";
import { CapabilityError, host as desktopHost, useCapability, useEngine } from "@huhu/workbench";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import { purposes, type AuthKind, type Purpose } from "../shared/host-auth.js";
import type { ConfigureHost, HostAuthSummary } from "../engine/auth-profile.js";
import { authLabels, credentialLabels, credentialState, type Host, type ManagedHost } from "./host-record.js";
import { t } from "./i18n.js";
import type { SshKeySummary } from "../shared/key-library.js";
import type { DraftConnectionResult } from "../shared/draft-connection.js";
import type { ProxyProfile } from "../shared/outbound-proxy.js";
import { routeForHost, validateConfiguredRoutes } from "../shared/route.js";
import type { EditHostRoutes, HostRouteImpact } from "../engine/route-edits.js";
import { hasSharedRouteImpact, RouteImpactDialog } from "./RouteImpactDialog.js";
import { useDevicePreferences } from "./device-preferences.js";

function EditorField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      {children(id)}
    </Field>
  );
}

const initialTags = (host: ManagedHost | null) => host?.tags.join("，") ?? "";

export function HostEditorDialog({
  editing,
  hosts,
  group,
  onClose,
  onSaved,
  onTemporary,
}: {
  editing: ManagedHost | null;
  hosts: readonly Host[];
  group: string;
  onClose(): void;
  onSaved(hostId: string, connect: boolean): Promise<void>;
  onTemporary(input: ConfigureHost, password: string | undefined): Promise<void>;
}) {
  const engine = useEngine();
  const desktop = Boolean(desktopHost());
  const { defaultAuthKind } = useDevicePreferences();
  const keys = useCapability<SshKeySummary[]>("ssh.keys.list", {}, { enabled: desktop });
  const proxies = useCapability<{ profiles: ProxyProfile[] }>("ssh.outboundProxies.list", {}, { enabled: desktop });
  const working = useRef(false);
  const picking = useRef(false);
  const [busy, setBusy] = useState(false);
  const [choosingFile, setChoosingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [passwordMode, setPasswordMode] = useState<"keep" | "replace" | "clear" | "temporary">(editing ? "keep" : "replace");
  const [confirmation, setConfirmation] = useState<{ impact: HostRouteImpact; input: ConfigureHost; connect: boolean }>();
  const [editingHop, setEditingHop] = useState<ManagedHost>();
  const [staleTest, setStaleTest] = useState(false);
  const [authKind, setAuthKind] = useState<AuthKind>(editing?.auth.kind ?? defaultAuthKind);
  const [keyId, setKeyId] = useState(editing?.keyId ?? "");
  const [values, setValues] = useState<Partial<Record<Purpose, string>>>({});
  const [cleared, setCleared] = useState<Partial<Record<Purpose, boolean>>>({});
  const [jump, setJump] = useState(editing?.jumpHostIds[0] ?? "");
  const [routeDisabled, setRouteDisabled] = useState(Boolean(editing?.routeDisabled));
  const originalProxy = editing?.outboundProxy?.mode === "profile" ? editing.outboundProxy.profileId : (editing?.outboundProxy?.mode ?? "inherit");
  const draftRun = useRef<AbortController | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<DraftConnectionResult | null>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const storedKey = authKind === "key" && keyId !== "";
  const credentialPurposes = storedKey ? [] : purposes[authKind];
  const primaryPurpose = credentialPurposes[0];
  const draftId = editing?.id ?? "draft";
  const routeMap = new Map(hosts.filter((host): host is ManagedHost => "revision" in host).map((host) => [host.id, host]));
  let route: { id: string; name: string }[] = [];
  let routeError: string | undefined;
  try {
    const candidate: Pick<ManagedHost, "id" | "name" | "jumpHostIds" | "routeDisabled"> = { id: draftId, name: editing?.name ?? "当前主机", jumpHostIds: jump ? [jump] : [], ...(routeDisabled && { routeDisabled: true }) };
    const graph = new Map<string, typeof candidate>(routeMap).set(draftId, candidate);
    validateConfiguredRoutes(graph, new Set([draftId]));
    route = routeForHost(graph, draftId);
  } catch (error) {
    routeError = error instanceof Error ? error.message : "SSH 路由无效";
  }
  const canTemporary = desktop && authKind === "password" && (passwordMode === "temporary" || storageUnavailable);
  useEffect(() => {
    if (error) errorSummary.current?.focus();
  }, [error]);
  useEffect(() => () => draftRun.current?.abort(), []);

  function clearTest() {
    draftRun.current?.abort();
    draftRun.current = null;
    setTesting(false);
    setTestResult(null);
  }

  function fieldChanged() {
    if (testResult || draftRun.current) setStaleTest(true);
    setError(null);
    setStorageUnavailable(false);
    clearTest();
  }

  function close() {
    if (working.current || picking.current) return;
    clearTest();
    onClose();
  }

  async function chooseIdentityFile() {
    if (picking.current) return;
    picking.current = true;
    setChoosingFile(true);
    try {
      const path = await desktopHost()?.pickOpenPath("file");
      if (path) {
        setValues((current) => ({ ...current, identityFile: path }));
        setError(null);
        clearTest();
      }
    } catch {
      setError("无法打开本机文件选择器，请重试或填写绝对路径。");
    } finally {
      picking.current = false;
      setChoosingFile(false);
    }
  }

  function readDraft(element: HTMLFormElement, forTest = false): ConfigureHost {
    const data = new FormData(element);
    const text = (field: string) => String(data.get(field) ?? "").trim();
    const tags = String(data.get("tags") ?? "");
    const interval = text("keepaliveIntervalSec");
    const count = text("keepaliveCountMax");
    const timeout = text("connectTimeoutSec");
    const proxy = text("outboundProxy");
    const credentials: ConfigureHost["credentials"] = [];
    for (const purpose of credentialPurposes) {
      if (purpose === "password") {
        if (passwordMode === "clear") credentials.push({ purpose, action: "clear" });
        else if ((passwordMode === "replace" || (forTest && passwordMode === "temporary")) && values.password) {
          credentials.push({ purpose, action: "replace", value: values.password, ...(editing?.authState.password === "needs-reconfiguration" && { reconfigure: true }) });
        }
        continue;
      }
      const value = purpose === "identityFile" ? values[purpose]?.trim() : values[purpose];
      if (cleared[purpose]) credentials.push({ purpose, action: "clear" });
      else if (value) {
        credentials.push({ purpose, action: "replace", value, ...(editing?.authState[purpose] === "needs-reconfiguration" && { reconfigure: true }) });
      }
    }
    return {
      ...(editing && { hostId: editing.id }),
      expectedRevision: editing?.revision ?? null,
      name: text("name"),
      host: text("host"),
      user: text("user"),
      port: Number(text("port")),
      tags:
        editing && tags === initialTags(editing)
          ? editing.tags
          : [
              ...new Set(
                tags
                  .split(/[,，]/u)
                  .map((tag) => tag.trim())
                  .filter(Boolean),
              ),
            ],
      ...(timeout && { connectTimeoutSec: Number(timeout) }),
      ...(interval && { keepaliveIntervalSec: Number(interval) }),
      ...(count && { keepaliveCountMax: Number(count) }),
      jumpHostIds: jump ? [jump] : [],
      ...(jump && { routeDisabled }),
      ...(desktop && proxy && proxy !== originalProxy && { outboundProxy: proxy === "inherit" || proxy === "direct" ? { mode: proxy } : { mode: "profile" as const, profileId: proxy } }),
      authKind,
      ...(authKind === "key" && keyId !== (editing?.keyId ?? "") && { keyId: keyId || null }),
      credentials,
    };
  }

  async function testDraft(element: HTMLFormElement | null) {
    if (!element || working.current || picking.current || draftRun.current) return;
    const input = readDraft(element, true);
    if (routeError || !input.host || !input.user || input.port < 1 || input.port > 65535 || !Number.isInteger(input.port)) {
      setTestResult({ state: "failed", message: "请检查服务器地址、端口和用户名。" });
      return;
    }
    const run = new AbortController();
    draftRun.current = run;
    setTesting(true);
    setStaleTest(false);
    setTestResult(null);
    try {
      const result = await engine.call<DraftConnectionResult>("ssh.hosts.testDraft", { ...input, name: input.name || input.host }, { write: true, signal: run.signal });
      if (draftRun.current === run) setTestResult(result);
    } catch (reason) {
      if (draftRun.current === run) setTestResult({ state: "failed", message: reason instanceof Error ? reason.message : "测试连接失败。" });
    } finally {
      if (draftRun.current === run) {
        draftRun.current = null;
        setTesting(false);
      }
    }
  }

  function changedRoute(input: ConfigureHost): EditHostRoutes | undefined {
    if (!editing || (editing.jumpHostIds[0] === input.jumpHostIds[0] && Boolean(editing.routeDisabled) === Boolean(input.routeDisabled))) return;
    return {
      targets: [{ hostId: editing.id, expectedRevision: editing.revision }],
      change: { action: "setJump", jumpHostId: input.jumpHostIds[0] ?? null, ...(input.routeDisabled !== undefined && { enabled: !input.routeDisabled }) },
    };
  }

  async function commit(input: ConfigureHost, connect: boolean, previewRevision?: string) {
    if (working.current) return;
    working.current = true;
    clearTest();
    setBusy(true);
    setError(null);
    setStorageUnavailable(false);
    try {
      const edit = changedRoute(input);
      if (edit && previewRevision === undefined) {
        const impact = await engine.call<HostRouteImpact>("ssh.routes.preview", edit);
        if (hasSharedRouteImpact(impact, edit.targets)) {
          setConfirmation({ impact, input, connect });
          return;
        }
        previewRevision = impact.revision;
      }
      const result = await engine.call<z.output<typeof HostAuthSummary>>("ssh.hosts.configure", { ...input, ...(previewRevision && { routePreviewRevision: previewRevision }) }, { write: true });
      await onSaved(result.hostId, connect);
    } catch (e) {
      if (e instanceof CapabilityError) {
        setStorageUnavailable(["protected-storage-unavailable", "local-protection-unavailable", "credential-storage-failed"].includes(String(e.details?.reason)));
        setError(e.code === "VERSION_CONFLICT" ? "主机或引用的配置已更新。当前草稿已保留，请重新核对路由及版本。" : e.message);
      } else setError("无法确认保存结果。请核对主机目录。");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working.current || picking.current || routeError) return;
    const input = readDraft(event.currentTarget);
    const connect = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-connect") === "true";
    if (connect && authKind === "password" && passwordMode === "temporary") return;
    void commit(input, connect);
  }

  async function connectTemporarily(element: HTMLFormElement | null) {
    if (!element || !element.reportValidity() || working.current || routeError) return;
    working.current = true;
    setBusy(true);
    try {
      await onTemporary(readDraft(element), values.password);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法启动临时连接。");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  const main = (
    <div className="hu-stack" onChange={fieldChanged}>
      {error ? (
        <p ref={errorSummary} role="alert" tabIndex={-1} className="hu-field-error">
          {error}
        </p>
      ) : null}
      <fieldset disabled={busy || choosingFile} className="ssh-host-fields">
        <legend className="hu-field-label">主机配置</legend>
        <div className="hu-field-grid">
          <EditorField label={t.hostName}>{(id) => <input id={id} name="name" required defaultValue={editing?.name} />}</EditorField>
          <EditorField label={t.address}>{(id) => <input id={id} name="host" required defaultValue={editing?.host} />}</EditorField>
          <EditorField label={t.user}>{(id) => <input id={id} name="user" required defaultValue={editing?.user} />}</EditorField>
          <EditorField label={t.port}>{(id) => <input id={id} name="port" type="number" min={1} max={65535} required defaultValue={editing?.port ?? 22} />}</EditorField>
        </div>
        {group && <p className="hu-hint-text">当前分组：{group}</p>}
      </fieldset>
      <fieldset disabled={busy || choosingFile} className="ssh-host-fields">
        <legend className="hu-field-label">本机认证</legend>
        <EditorField label="认证方式">
          {(id) => (
            <select
              id={id}
              value={authKind}
              onChange={(event) => {
                setAuthKind(event.target.value as AuthKind);
                setValues({});
                setCleared({});
              }}
            >
              {Object.entries(authLabels)
                .filter(([kind]) => desktop || kind !== "identity-file" || editing?.auth.kind === kind)
                .map(([kind, label]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
            </select>
          )}
        </EditorField>
        {authKind === "agent" ? <p className="hu-hint-text">连接时检查本机系统 ssh-agent（SSH_AUTH_SOCK）。</p> : null}
        {authKind === "key" && (keys.data || keyId) && (
          <EditorField label="私钥来源">
            {(id) => (
              <select
                id={id}
                value={keyId}
                onChange={(event) => {
                  setKeyId(event.target.value);
                  setValues({});
                  setCleared({});
                }}
              >
                <option value="">为此主机配置私钥</option>
                {keyId && !keys.data?.some((key) => key.id === keyId) && <option value={keyId}>密钥库中的原密钥（不可用）</option>}
                {keys.data?.map((key) => (
                  <option key={key.id} value={key.id} disabled={!key.available && key.id !== editing?.keyId}>
                    {key.name} · {key.keyType}
                    {key.available ? "" : " · 本机不可用"}
                  </option>
                ))}
              </select>
            )}
          </EditorField>
        )}
        {authKind === "password" && (
          <EditorField label="密码用法">
            {(id) => (
              <select id={id} value={passwordMode} onChange={(event) => setPasswordMode(event.currentTarget.value as typeof passwordMode)}>
                <option value="replace">保存新密码</option>
                <option value="keep">{editing ? "保留已存密码" : "暂不设置"}</option>
                {editing && <option value="clear">清空已存密码</option>}
                {desktop && <option value="temporary">仅本次输入</option>}
              </select>
            )}
          </EditorField>
        )}
        {credentialPurposes.map((purpose) => {
          const label = credentialLabels[purpose];
          const canClear = editing && editing.authState[purpose] && editing.authState[purpose] !== "unconfigured";
          const required = purpose !== "password" && (!editing || Boolean(editing.keyId)) && purpose === primaryPurpose;
          const fieldValue = values[purpose] ?? "";
          return (
            <EditorField key={purpose} label={label}>
              {(id) => {
                const props = {
                  id,
                  name: purpose,
                  value: fieldValue,
                  disabled: (purpose === "password" ? passwordMode === "clear" : cleared[purpose]) || (purpose === "identityFile" && !desktop),
                  required: required && (purpose !== "identityFile" || desktop),
                  "aria-describedby": `${id}-state`,
                  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                    const value = event.currentTarget.value;
                    if (purpose === "password" && passwordMode === "keep" && value) setPasswordMode("replace");
                    setValues((current) => ({ ...current, [purpose]: value }));
                  },
                };
                return (
                  <>
                    {purpose === "privateKey" ? (
                      <textarea {...props} rows={4} spellCheck={false} />
                    ) : (
                      <input {...props} type={purpose === "identityFile" ? "text" : "password"} autoComplete={purpose === "identityFile" ? "off" : "new-password"} />
                    )}
                    <div className="row">
                      <span id={`${id}-state`} className="hu-field-description hu-flex-fill">
                        {(purpose === "password" ? passwordMode === "clear" : cleared[purpose])
                          ? "保存时清空"
                          : purpose === "password" && passwordMode === "temporary"
                            ? "仅在本次连接中使用。"
                            : purpose === "password" && !editing
                              ? "留空可在连接时输入。"
                              : purpose === "identityFile" && !desktop
                                ? "在桌面选择身份文件，此处沿用已保存的身份。"
                                : editing
                                  ? `${credentialState(editing, purpose)} · 留空保留`
                                  : purpose === "passphrase"
                                    ? "可选"
                                    : purpose === "identityFile"
                                      ? "填写本机绝对路径"
                                      : "必填"}
                      </span>
                      {purpose === "identityFile" && desktop ? (
                        <Button disabled={cleared[purpose]} onClick={() => void chooseIdentityFile()}>
                          选择本机文件
                        </Button>
                      ) : null}
                      {canClear ? (
                        <Button
                          onClick={() => {
                            setValues((current) => ({ ...current, [purpose]: "" }));
                            if (purpose === "password") setPasswordMode(passwordMode === "clear" ? "keep" : "clear");
                            else setCleared((current) => ({ ...current, [purpose]: !current[purpose] }));
                            fieldChanged();
                          }}
                        >
                          {(purpose === "password" ? passwordMode === "clear" : cleared[purpose]) ? `撤销清空${label}` : `清空${label}`}
                        </Button>
                      ) : null}
                    </div>
                  </>
                );
              }}
            </EditorField>
          );
        })}
        {editing && editing.auth.kind !== authKind ? <p className="hu-hint-text">切换认证方式时，系统会清理旧方式专用的凭据。</p> : null}
      </fieldset>
      <div role="status">
        {testing
          ? "正在测试连接…"
          : staleTest
            ? "测试结果已过期，请重新测试。"
            : testResult?.state === "authenticated"
              ? "测试成功，已通过认证。"
              : testResult?.state === "reachable"
                ? `第 ${testResult.hop + 1} 跳可达，${testResult.reason === "host-key" ? "需要在正式连接时确认指纹" : "等待认证"}。`
                : testResult?.state === "failed"
                  ? `${testResult.hop === undefined ? "" : `第 ${testResult.hop + 1} 跳 · `}${testResult.message}`
                  : ""}
      </div>
    </div>
  );
  const aside = (
    <fieldset disabled={busy || choosingFile} className="ssh-host-fields" onChange={fieldChanged}>
      <legend className="hu-field-label">路由</legend>
      <div className="hu-field" data-testid="ssh-jump-picker">
        {jump ? (
          <div className="row" data-testid="ssh-jump-item">
            <span className="hu-flex-fill">跳板：{hosts.find((host) => host.id === jump)?.name ?? jump}</span>
            <IconButton
              icon={X}
              label="移除跳板"
              onClick={() => {
                setJump("");
                setRouteDisabled(false);
                setError(null);
                fieldChanged();
              }}
            />
          </div>
        ) : (
          <EditorField label="添加跳板">
            {(id) => (
              <select id={id} value="" onChange={(event) => setJump(event.target.value)}>
                <option value="">直接连接</option>
                {hosts
                  .filter((host) => host.id !== editing?.id && "revision" in host)
                  .map((host) => (
                    <option key={host.id} value={host.id}>
                      {host.name}（{host.host}）
                    </option>
                  ))}
              </select>
            )}
          </EditorField>
        )}
      </div>
      {jump && (
        <label className="row">
          <input type="checkbox" checked={!routeDisabled} onChange={(event) => setRouteDisabled(!event.currentTarget.checked)} /> 启用跳板路由
        </label>
      )}
      {jump && !routeDisabled && (
        <EditorField label="更换直接跳板">
          {(id) => (
            <select
              id={id}
              value={jump}
              onChange={(event) => {
                setJump(event.currentTarget.value);
                fieldChanged();
              }}
            >
              {hosts
                .filter((item) => item.id !== editing?.id && "revision" in item)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          )}
        </EditorField>
      )}
      {routeDisabled && <p>已停用路由，下次将直接连接。</p>}
      {routeError ? (
        <p role="alert">{routeError}</p>
      ) : (
        <>
          <p data-testid="ssh-route-preview">Engine → {route.map(({ name }) => name).join(" → ")}</p>
          <ol>
            {route.slice(0, -1).map(({ id, name }) => (
              <li key={id}>
                {name} <Button onClick={() => setEditingHop(routeMap.get(id))}>编辑跳板 {name}</Button>
              </li>
            ))}
          </ol>
        </>
      )}
    </fieldset>
  );
  const advanced = (
    <fieldset className="ssh-host-fields" disabled={busy || choosingFile} onChange={fieldChanged}>
      <EditorField label="标签">{(id) => <input id={id} name="tags" placeholder="用逗号分隔" defaultValue={initialTags(editing)} />}</EditorField>
      {desktop ? (
        <EditorField label="首段出站代理">
          {(id) => (
            <select id={id} name="outboundProxy" defaultValue={originalProxy}>
              <option value="inherit">沿用 Vault 默认</option>
              <option value="direct">直接连接首段</option>
              {editing?.outboundProxy?.mode === "profile" && !proxies.data?.profiles.some(({ id }) => id === originalProxy) ? <option value={originalProxy}>原代理配置不可用</option> : null}
              {proxies.data?.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
          )}
        </EditorField>
      ) : null}
      <div className="hu-field-grid">
        <EditorField label="连接超时（秒）">{(id) => <input id={id} name="connectTimeoutSec" type="number" min={1} max={300} step="any" placeholder="使用库内默认值" defaultValue={editing?.connectTimeoutSec} />}</EditorField>
        <EditorField label="协议保活间隔（秒）">{(id) => <input id={id} name="keepaliveIntervalSec" type="number" min={0} max={3600} placeholder="使用库内默认值" defaultValue={editing?.keepaliveIntervalSec} />}</EditorField>
        <EditorField label="协议保活最大次数">{(id) => <input id={id} name="keepaliveCountMax" type="number" min={0} max={1000} placeholder="使用库内默认值" defaultValue={editing?.keepaliveCountMax} />}</EditorField>
      </div>
    </fieldset>
  );
  return (
    <>
      <FormDialog
        open
        title={editing ? "编辑 SSH 主机" : "新增 SSH 主机"}
        testId="ssh-host-dialog"
        onClose={close}
        onSubmit={save}
        main={main}
        aside={aside}
        advanced={advanced}
        actions={(formId) => (
          <>
            <Button type="button" disabled={busy || choosingFile} onClick={close}>
              {t.cancel}
            </Button>
            {testing ? (
              <Button onClick={clearTest}>取消测试</Button>
            ) : desktop ? (
              <Button type="button" form={formId} disabled={busy || choosingFile || Boolean(routeError)} onClick={(event) => void testDraft(event.currentTarget.form)}>
                测试连接
              </Button>
            ) : null}
            {canTemporary && (
              <Button type="button" form={formId} disabled={busy || choosingFile || Boolean(routeError)} onClick={(event) => void connectTemporarily(event.currentTarget.form)}>
                仅内存临时连接
              </Button>
            )}
            <Button form={formId} type="submit" data-testid="ssh-host-save" loading={busy} disabled={choosingFile || Boolean(routeError)}>
              {editing ? t.save : t.newHost}
            </Button>
            <Button form={formId} type="submit" data-connect="true" variant="primary" loading={busy} disabled={choosingFile || Boolean(routeError) || (authKind === "password" && passwordMode === "temporary")}>
              保存并连接
            </Button>
          </>
        )}
      />
      {confirmation && (
        <RouteImpactDialog
          impact={confirmation.impact}
          onClose={() => setConfirmation(undefined)}
          onConfirm={() => {
            const { input, connect, impact } = confirmation;
            setConfirmation(undefined);
            void commit(input, connect, impact.revision);
          }}
        />
      )}
      {editingHop && (
        <HostEditorDialog
          editing={editingHop}
          hosts={hosts}
          group=""
          onClose={() => setEditingHop(undefined)}
          onSaved={async (hostId, connect) => {
            setEditingHop(undefined);
            fieldChanged();
            if (connect) await onSaved(hostId, true);
          }}
          onTemporary={onTemporary}
        />
      )}
    </>
  );
}
