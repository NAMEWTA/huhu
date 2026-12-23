import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Button,
  Field,
  FormDialog,
  IconButton,
  Select,
} from "@huhu/ui";
import { CapabilityError, host as desktopHost, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import type { ConnectionStatus } from "../shared/trust.js";
import type { FileSession } from "../shared/files.js";
import { purposes, type AuthKind, type Purpose } from "../shared/host-auth.js";
import type { DirectoryView } from "../engine/directory-schema.js";
import { directoryGroupPath } from "../shared/host-directory.js";
import { ActionMenu } from "./HostSidebar.js";
import { RouteChain, resolveRoute, type RouteDisplayHost } from "./HostOverview.js";
import type { ConfigureHost, HostAuthSummary } from "../engine/auth-profile.js";
import { authLabels, credentialLabels, credentialState, type Host } from "./host-record.js";
import { t } from "./i18n.js";
import type { SshKeySummary } from "../shared/key-library.js";
import type { DraftConnectionResult } from "../shared/draft-connection.js";
import type { ForwardRule } from "../shared/forwarding.js";
import type { WorkspaceTemplate } from "../shared/workspace.js";
import type { ProxyProfile } from "../shared/outbound-proxy.js";
import { routeForHost, validateConfiguredRoutes } from "../shared/route.js";
import type { EditHostRoutes, HostRouteImpact } from "../engine/route-edits.js";
import { hasSharedRouteImpact, RouteImpactDialog } from "./RouteImpactDialog.js";
import { PassphraseHint } from "./UnlockCredentials.js";
import type { LockState } from "../engine/vault-key.js";
import { useDevicePreferences } from "./device-preferences.js";

function EditorField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      {children(id)}
    </Field>
  );
}

const initialTags = (host: Host | null) => host?.tags.join("，") ?? "";
const draftFields = [
  "port",
  "tags",
  "outboundProxy",
  "connectTimeoutSec",
  "keepaliveIntervalSec",
  "keepaliveCountMax",
] as const;
export type HostCreateDraft = {
  identity: { name: string; host: string; port: number; user: string };
  groupId: string;
  authKind: AuthKind;
  jump: string;
  routeDisabled: boolean;
  useJump: boolean;
  fields: Partial<Record<(typeof draftFields)[number], string>>;
};

export function HostEditorDialog({
  presentation,
  editing: original,
  hosts,
  directory,
  routeMode = "address",
  createDraft,
  onKeepDraft,
  onClose,
  onSaved,
  onTemporary,
}: {
  editing: Host | null;
  hosts: readonly Host[];
  directory: z.output<typeof DirectoryView> | undefined;
  routeMode?: "address" | "parent" | "remove" | "direct";
  createDraft?: HostCreateDraft | undefined;
  onKeepDraft?(draft: HostCreateDraft): void;
  onClose(): void;
  onSaved(hostId: string, connect: boolean, warning?: string): Promise<void>;
  onTemporary(input: ConfigureHost, password: string | undefined): Promise<void>;
} & { presentation?: DialogPresentation }) {
  const [editing, setEditing] = useState(original);
  const connections = useCapability<ConnectionStatus[]>("ssh.connections.status", {}, { enabled: !!editing });
  const fileSessions = useCapability<FileSession[]>("ssh.fileSessions.list", {}, { enabled: !!editing });
  const inUse =
    editing &&
    (connections.data?.some(
      (item) =>
        item.state !== "failed" &&
        item.state !== "disconnected" &&
        item.state !== "key-changed" &&
        (item.hostId === editing.id || item.route?.some((hop) => hop.id === editing.id)),
    ) ||
      fileSessions.data?.some((item) => item.hostId === editing.id && item.state === "ready"));
  const [groupId, setGroupId] = useState(
    createDraft?.groupId ?? directory?.hosts.find(({ hostId }) => hostId === editing?.id)?.groupId ?? "",
  );
  const [versionConflict, setVersionConflict] = useState(false);
  const [visiblePassword, setVisiblePassword] = useState(false);
  const nameControl = useRef<HTMLInputElement>(null);
  const routeControl = useRef<HTMLInputElement>(null);
  const directRadio = useId();
  const passwordRadio = useId();
  const engine = useEngine();
  const qc = useQueryClient();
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
  const credentialStatus = useCapability<LockState>("ssh.hosts.credentialStatus", {});
  const [phrase, setPhrase] = useState("");
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [passwordMode, setPasswordMode] = useState<"keep" | "replace" | "clear" | "temporary">(
    editing ? "keep" : "replace",
  );
  const [confirmation, setConfirmation] = useState<{
    impact: Omit<HostRouteImpact, "revision">;
    previewRevision?: string;
    input: ConfigureHost;
    connect: boolean;
  }>();
  const [editingHop, setEditingHop] = useState<{ host: Host; mode: "address" | "parent" | "remove" | "direct" }>();
  const [staleTest, setStaleTest] = useState(false);
  const [authKind, setAuthKind] = useState<AuthKind>(createDraft?.authKind ?? editing?.auth.kind ?? defaultAuthKind);
  const [keyId, setKeyId] = useState(editing?.keyId ?? "");
  const [values, setValues] = useState<Partial<Record<Purpose, string>>>({});
  const [cleared, setCleared] = useState<Partial<Record<Purpose, boolean>>>({});
  const [jump, setJump] = useState(
    createDraft?.jump ?? (routeMode === "remove" ? "" : (editing?.jumpHostIds[0] ?? "")),
  );
  const [routeDisabled, setRouteDisabled] = useState(
    createDraft?.routeDisabled ?? Boolean(routeMode === "direct" ? jump : editing?.routeDisabled && jump),
  );
  const [useJump, setUseJump] = useState(createDraft?.useJump ?? Boolean(jump && !routeDisabled));
  const [identity, setIdentity] = useState(
    createDraft?.identity ?? {
      name: editing?.name ?? "",
      host: editing?.host ?? "",
      port: editing?.port ?? 22,
      user: editing?.user ?? "",
    },
  );
  const fields = useRef({ ...createDraft?.fields });
  const targetChanged = (target: Pick<Host, "host" | "user" | "port">) =>
    !!editing &&
    (target.host.trim() !== editing.host || target.user.trim() !== editing.user || target.port !== editing.port);
  const blockedTarget = !!inUse && targetChanged(identity);
  const originalProxy =
    editing?.outboundProxy?.mode === "profile"
      ? editing.outboundProxy.profileId
      : (editing?.outboundProxy?.mode ?? "inherit");
  const draftRun = useRef<AbortController | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<DraftConnectionResult | null>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const storedKey = authKind === "key" && keyId !== "";
  const credentialPurposes = storedKey ? [] : purposes[authKind];
  const replacing = credentialPurposes.some(
    (purpose) => !!values[purpose] && !cleared[purpose] && (purpose !== "password" || passwordMode === "replace"),
  );
  const needsPhrase = replacing && (credentialStatus.data === "new" || credentialStatus.data === "locked");
  const primaryPurpose = credentialPurposes[0];
  const draftId = editing?.id ?? "draft";
  const routeMap = new Map(hosts.map((host) => [host.id, host]));
  let route: RouteDisplayHost[] = [];
  let routeError: string | undefined;
  try {
    if (useJump && !jump) throw new Error("请选择直接跳板。");
    const candidate: RouteDisplayHost = {
      ...identity,
      id: draftId,
      name: identity.name || identity.host || "新主机",
      jumpHostIds: jump ? [jump] : [],
      ...(routeDisabled && { routeDisabled: true }),
    };
    const graph = new Map<string, RouteDisplayHost>(routeMap).set(draftId, candidate);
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
    draftRun.current?.abort();
    draftRun.current = null;
    setTesting(false);
  }

  function close() {
    if (working.current || picking.current) return;
    clearTest();
    onKeepDraft?.({ identity, groupId, authKind, jump, routeDisabled, useJump, fields: fields.current });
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
        fieldChanged();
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
          credentials.push({
            purpose,
            action: "replace",
            value: values.password,
            ...(editing?.authState.password === "needs-reconfiguration" && { reconfigure: true }),
          });
        }
        continue;
      }
      const value = purpose === "identityFile" ? values[purpose]?.trim() : values[purpose];
      if (cleared[purpose]) credentials.push({ purpose, action: "clear" });
      else if (value) {
        credentials.push({
          purpose,
          action: "replace",
          value,
          ...(editing?.authState[purpose] === "needs-reconfiguration" && { reconfigure: true }),
        });
      }
    }
    return {
      ...(editing && { hostId: editing.id }),
      expectedRevision: editing?.revision ?? null,
      name: text("name") || text("host"),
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
      ...(desktop &&
        proxy &&
        proxy !== originalProxy && {
          outboundProxy:
            proxy === "inherit" || proxy === "direct"
              ? { mode: proxy }
              : { mode: "profile" as const, profileId: proxy },
        }),
      authKind,
      ...(authKind === "key" && keyId !== (editing?.keyId ?? "") && { keyId: keyId || null }),
      credentials,
    };
  }

  async function testDraft(element: HTMLFormElement | null) {
    if (!element || working.current || picking.current || draftRun.current) return;
    const input = readDraft(element, true);
    if (
      routeError ||
      !input.host ||
      !input.user ||
      input.port < 1 ||
      input.port > 65535 ||
      !Number.isInteger(input.port)
    ) {
      setTestResult({ state: "failed", message: "请检查服务器地址、端口和用户名。" });
      return;
    }
    const run = new AbortController();
    draftRun.current = run;
    setTesting(true);
    setStaleTest(false);
    setTestResult(null);
    try {
      const result = await engine.call<DraftConnectionResult>(
        "ssh.hosts.testDraft",
        { ...input, name: input.name || input.host },
        { write: true, signal: run.signal },
      );
      if (draftRun.current === run) setTestResult(result);
    } catch (reason) {
      if (draftRun.current === run)
        setTestResult({ state: "failed", message: reason instanceof Error ? reason.message : "测试连接失败。" });
    } finally {
      if (draftRun.current === run) {
        draftRun.current = null;
        setTesting(false);
      }
    }
  }

  function changedRoute(input: ConfigureHost): EditHostRoutes | undefined {
    if (
      !editing ||
      (editing.jumpHostIds[0] === input.jumpHostIds[0] &&
        Boolean(editing.routeDisabled) === Boolean(input.routeDisabled))
    )
      return;
    return {
      targets: [{ hostId: editing.id, expectedRevision: editing.revision }],
      change: {
        action: "setJump",
        jumpHostId: input.jumpHostIds[0] ?? null,
        ...(input.routeDisabled !== undefined && { enabled: !input.routeDisabled }),
      },
    };
  }

  async function previewEndpoint(input: ConfigureHost) {
    if (
      !editing ||
      (editing.host === input.host &&
        editing.port === input.port &&
        editing.user === input.user &&
        editing.auth.kind === input.authKind)
    )
      return;
    const affected = hosts.flatMap((target) => {
      const chain = resolveRoute(hosts, target.id).chain;
      if (!chain.some(({ id }) => id === editing.id)) return [];
      return [
        {
          id: target.id,
          name: target.name,
          before: chain.map((hop) =>
            hop.id === editing.id ? `${hop.name} (${hop.user}@${hop.host}:${hop.port})` : hop.name,
          ),
          after: chain.map((hop) =>
            hop.id === editing.id ? `${input.name} (${input.user}@${input.host}:${input.port})` : hop.name,
          ),
        },
      ];
    });
    if (!affected.some(({ id }) => id !== editing.id)) return;
    const targetIds = new Set(affected.map(({ id }) => id));
    const [templates, rules] = await Promise.all([
      engine.call<WorkspaceTemplate[]>("ssh.workspace.templates.list", {}),
      engine.call<ForwardRule[]>("ssh.forwarding.rules.list", {}),
    ]);
    return {
      hosts: affected,
      templates: templates
        .filter(({ panes }) => panes.some(({ hostId }) => targetIds.has(hostId)))
        .map(({ name }) => name),
      rules: rules.filter(({ hostId }) => targetIds.has(hostId)).map(({ name }) => name),
    };
  }

  async function commit(input: ConfigureHost, connect: boolean, accepted?: { previewRevision?: string }) {
    if (working.current) return;
    if (inUse && targetChanged(input)) {
      setError("当前会话仍在使用此目标，请先断开连接再更改地址、端口或用户名。");
      return;
    }
    if (!input.host || !input.user) {
      setError("请输入地址和用户名。");
      return;
    }
    if (needsPhrase && (!phrase.trim() || (credentialStatus.data === "new" && phrase !== confirmPhrase))) {
      setError(credentialStatus.data === "new" ? "请填写两次相同的加密口令。" : "请输入当前资料库的 SSH 加密口令。");
      return;
    }
    working.current = true;
    clearTest();
    setBusy(true);
    setError(null);
    setStorageUnavailable(false);
    try {
      const edit = changedRoute(input);
      let previewRevision = accepted?.previewRevision;
      if (edit && !accepted) {
        const impact = await engine.call<HostRouteImpact>("ssh.routes.preview", edit);
        if (hasSharedRouteImpact(impact, edit.targets)) {
          setConfirmation({ impact, previewRevision: impact.revision, input, connect });
          return;
        }
        previewRevision = impact.revision;
      }
      if (!edit && !accepted) {
        const impact = await previewEndpoint(input);
        if (impact) {
          setConfirmation({ impact, input, connect });
          return;
        }
      }
      const result = await engine.call<z.output<typeof HostAuthSummary>>(
        "ssh.hosts.configure",
        {
          ...input,
          ...(needsPhrase && { vaultPassphrase: phrase }),
          ...(previewRevision && { routePreviewRevision: previewRevision }),
        },
        { write: true },
      );
      let warning: string | undefined;
      const previousGroup = directory?.hosts.find(({ hostId }) => hostId === result.hostId)?.groupId ?? "";
      if (directory && groupId !== previousGroup) {
        try {
          await engine.call(
            "ssh.hosts.organize",
            {
              expectedVersion: directory.version,
              operation: { type: "hosts.move", hostIds: [result.hostId], groupId: groupId || null },
            },
            { write: true },
          );
        } catch (cause) {
          warning = `主机已保存，分组未能更新：${cause instanceof Error ? cause.message : String(cause)}`;
        }
      }
      await onSaved(result.hostId, connect, warning);
    } catch (e) {
      if (e instanceof CapabilityError) {
        setVersionConflict(e.code === "VERSION_CONFLICT");
        setStorageUnavailable(e.details?.reason === "credential-storage-failed");
        void credentialStatus.refetch();
        setError(
          e.code === "VERSION_CONFLICT" ? "主机或引用的配置已更新。当前草稿已保留，请重新核对路由及版本。" : e.message,
        );
      } else setError("无法确认保存结果。请核对主机目录。");
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working.current || picking.current || routeError || versionConflict) return;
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
      {versionConflict && editing && (
        <Button
          onClick={async () => {
            try {
              const latest = (await engine.call<Host[]>("ssh.hosts.list", {})).find(({ id }) => id === editing.id);
              if (!latest) {
                setError("主机已移除，请取消并返回主机目录。");
                return;
              }
              setEditing(latest);
              setVersionConflict(false);
              setError(null);
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : String(cause));
            }
          }}
        >
          读取最新版本并保留草稿
        </Button>
      )}
      {inUse && (
        <p className="hu-callout" role={blockedTarget ? "alert" : "status"}>
          当前会话仍在使用此目标，请先断开连接再更改地址、端口或用户名。
        </p>
      )}
      <fieldset disabled={busy || choosingFile} className="ssh-host-fields">
        <EditorField label={t.hostName}>
          {(id) => (
            <input
              ref={nameControl}
              id={id}
              name="name"
              value={identity.name}
              placeholder="留空则使用地址"
              onChange={(event) => setIdentity({ ...identity, name: event.currentTarget.value })}
            />
          )}
        </EditorField>
        <div className="ssh-host-endpoint-fields">
          <EditorField label={t.address}>
            {(id) => (
              <input
                id={id}
                name="host"
                required
                value={identity.host}
                onChange={(event) => setIdentity({ ...identity, host: event.currentTarget.value })}
              />
            )}
          </EditorField>
          <EditorField label={t.port}>
            {(id) => (
              <input
                id={id}
                name="port"
                type="number"
                min={1}
                max={65535}
                required
                defaultValue={createDraft?.fields.port ?? identity.port}
                onChange={(event) => setIdentity({ ...identity, port: event.currentTarget.valueAsNumber })}
              />
            )}
          </EditorField>
        </div>
        <EditorField label={t.user}>
          {(id) => (
            <input
              id={id}
              name="user"
              autoComplete="username"
              required
              value={identity.user}
              onChange={(event) => setIdentity({ ...identity, user: event.currentTarget.value })}
            />
          )}
        </EditorField>
      </fieldset>
      <fieldset disabled={busy || choosingFile} className="ssh-host-fields">
        <legend className="hu-field-label">认证</legend>
        <EditorField label="认证方式">
          {(id) => (
            <Select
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
                    {kind === "identity-file" ? "证书 / 本机身份文件" : label}
                  </option>
                ))}
            </Select>
          )}
        </EditorField>
        {authKind === "agent" ? <p className="hu-hint-text">连接时检查本机系统 ssh-agent（SSH_AUTH_SOCK）。</p> : null}
        {authKind === "key" && (keys.data || keyId) && (
          <EditorField label="私钥来源">
            {(id) => (
              <Select
                id={id}
                value={keyId}
                onChange={(event) => {
                  setKeyId(event.target.value);
                  setValues({});
                  setCleared({});
                }}
              >
                <option value="">为此主机配置私钥</option>
                {keyId && !keys.data?.some((key) => key.id === keyId) && (
                  <option value={keyId}>密钥库中的原密钥（不可用）</option>
                )}
                {keys.data?.map((key) => (
                  <option key={key.id} value={key.id} disabled={!key.available && key.id !== editing?.keyId}>
                    {key.name} · {key.keyType}
                    {key.available ? "" : " · 本机不可用"}
                  </option>
                ))}
              </Select>
            )}
          </EditorField>
        )}
        {authKind === "password" && (
          <fieldset className="ssh-password-modes">
            <legend className="hu-field-label">密码用法</legend>
            {(
              [
                ["keep", editing ? "保留已存密码" : "暂不设置"],
                ["replace", editing ? "替换为新密码" : "保存到当前资料库"],
                ["clear", "清空已存密码"],
                ["temporary", "仅本次输入"],
              ] as const
            )
              .filter(([mode]) => (editing || mode !== "clear") && (desktop || mode !== "temporary"))
              .map(([mode, label]) => (
                <label key={mode}>
                  <input
                    type="radio"
                    name={passwordRadio}
                    value={mode}
                    checked={passwordMode === mode}
                    onChange={() => setPasswordMode(mode)}
                  />{" "}
                  {label}
                </label>
              ))}
          </fieldset>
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
                  disabled:
                    (purpose === "password" ? passwordMode === "clear" : cleared[purpose]) ||
                    (purpose === "identityFile" && !desktop),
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
                      <div className="ssh-secret-field">
                        <input
                          {...props}
                          type={
                            purpose === "identityFile" || (purpose === "password" && visiblePassword)
                              ? "text"
                              : "password"
                          }
                          autoComplete={purpose === "identityFile" ? "off" : "new-password"}
                        />
                        {purpose === "password" && (
                          <IconButton
                            icon={visiblePassword ? EyeOff : Eye}
                            label={visiblePassword ? "隐藏密码" : "显示密码"}
                            onClick={() => setVisiblePassword(!visiblePassword)}
                          />
                        )}
                      </div>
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
                          {(purpose === "password" ? passwordMode === "clear" : cleared[purpose])
                            ? `撤销清空${label}`
                            : `清空${label}`}
                        </Button>
                      ) : null}
                    </div>
                  </>
                );
              }}
            </EditorField>
          );
        })}
        {needsPhrase && (
          <fieldset className="hu-stack">
            <legend className="hu-field-label">
              {credentialStatus.data === "new" ? "设置 SSH 加密口令" : "解锁 SSH 凭据"}
            </legend>
            <p className="hu-hint-text">
              {credentialStatus.data === "new"
                ? "本库主机凭据共用一个加密口令，请另设与登录密码不同的口令。"
                : "请输入原加密口令以解锁此副本。忘记口令后无法恢复原密码。"}
            </p>
            <EditorField label={credentialStatus.data === "new" ? "独立加密口令" : "加密口令"}>
              {(id) => (
                <input
                  id={id}
                  type="password"
                  autoComplete="off"
                  maxLength={4096}
                  value={phrase}
                  onChange={(event) => setPhrase(event.target.value)}
                />
              )}
            </EditorField>
            {credentialStatus.data === "new" && (
              <EditorField label="再次输入口令">
                {(id) => (
                  <input
                    id={id}
                    type="password"
                    autoComplete="off"
                    maxLength={4096}
                    value={confirmPhrase}
                    onChange={(event) => setConfirmPhrase(event.target.value)}
                  />
                )}
              </EditorField>
            )}
            <PassphraseHint />
          </fieldset>
        )}
        {storageUnavailable && (
          <Button
            onClick={() => {
              setValues((current) => ({ ...current, password: "" }));
              setPasswordMode("keep");
              fieldChanged();
            }}
          >
            改为暂不设置
          </Button>
        )}
        {editing && editing.auth.kind !== authKind ? (
          <p className="hu-hint-text">切换认证方式时，系统会清理旧方式专用的凭据。</p>
        ) : null}
      </fieldset>
    </div>
  );
  const aside = (
    <fieldset disabled={busy || choosingFile} className="ssh-host-fields" onChange={fieldChanged}>
      <legend className="hu-field-label">路由</legend>
      <div className="ssh-route-mode">
        <label>
          <input
            ref={routeControl}
            name={directRadio}
            type="radio"
            checked={!useJump}
            onChange={() => {
              setUseJump(false);
              setRouteDisabled(Boolean(jump));
            }}
          />{" "}
          直连
        </label>
        <label>
          <input
            name={directRadio}
            type="radio"
            checked={useJump}
            onChange={() => {
              setUseJump(true);
              setRouteDisabled(false);
            }}
          />{" "}
          经跳板
        </label>
      </div>
      {useJump && (
        <div data-testid="ssh-jump-picker">
          <EditorField label={jump ? "更换直接跳板" : "添加跳板"}>
            {(id) => (
              <Select id={id} value={jump} onChange={(event) => setJump(event.currentTarget.value)}>
                <option value="">选择直接跳板</option>
                {hosts
                  .filter(({ id }) => id !== editing?.id)
                  .map((host) => (
                    <option key={host.id} value={host.id}>
                      {host.name} · {host.host}
                    </option>
                  ))}
                {jump && !routeMap.has(jump) && <option value={jump}>跳板已移除 · {jump}</option>}
              </Select>
            )}
          </EditorField>
        </div>
      )}
      {jump && (
        <Button
          variant="ghost"
          onClick={() => {
            setJump("");
            setUseJump(false);
            setRouteDisabled(false);
            fieldChanged();
          }}
        >
          移除直接跳板
        </Button>
      )}
      {routeDisabled && <p className="muted">已停用跳板路由，下次将直接连接。</p>}
      {routeError && (
        <p role="alert" className="hu-callout danger" data-testid="ssh-route-error">
          {routeError}
        </p>
      )}
      {!routeError && (
        <div data-testid="ssh-route-preview">
          <RouteChain
            chain={route}
            hosts={hosts}
            target={draftId}
            menu={(hop) => {
              const existing = routeMap.get(hop.id);
              if (!existing) return null;
              return (
                <ActionMenu
                  label={`${hop.name} 的路由操作`}
                  actions={[
                    { label: "编辑地址与账号", run: () => setEditingHop({ host: existing, mode: "address" }) },
                    { label: "更换上级", run: () => setEditingHop({ host: existing, mode: "parent" }) },
                    {
                      label: "移除上级",
                      disabled: !existing.jumpHostIds.length,
                      run: () => setEditingHop({ host: existing, mode: "remove" }),
                    },
                    { label: "改直连", run: () => setEditingHop({ host: existing, mode: "direct" }) },
                  ]}
                />
              );
            }}
          />
        </div>
      )}
      <div className="ssh-draft-test" role="status">
        {testing && <p>正在测试连接…</p>}
        {staleTest && <Badge tone="warning">测试结果已过期</Badge>}
        {testResult && (
          <ol>
            {route.map((host, i) => {
              const blocked = testResult.state === "authenticated" ? Infinity : (testResult.hop ?? 0);
              const state =
                i < blocked
                  ? "已就绪"
                  : i > blocked
                    ? "未测试"
                    : testResult.state === "reachable"
                      ? testResult.reason === "host-key"
                        ? "可达，正式连接时核对指纹"
                        : "可达，正式连接时认证"
                      : testResult.state === "failed"
                        ? testResult.message
                        : "已通过认证";
              return (
                <li key={host.id}>
                  {host.name} · {state}
                </li>
              );
            })}
          </ol>
        )}
        {!testing && !testResult && <p className="muted">测试使用当前草稿，完成后关闭测试连接。</p>}
      </div>
    </fieldset>
  );
  const advanced = (
    <fieldset className="ssh-host-fields" disabled={busy || choosingFile} onChange={fieldChanged}>
      {directory && (
        <EditorField label="分组">
          {(id) => (
            <Select id={id} value={groupId} onChange={(event) => setGroupId(event.currentTarget.value)}>
              <option value="">未分组</option>
              {directory.groups.map((entry) => (
                <option key={entry.groupId} value={entry.groupId}>
                  {directoryGroupPath(new Map(directory.groups.map((item) => [item.groupId, item])), entry.groupId)}
                </option>
              ))}
            </Select>
          )}
        </EditorField>
      )}
      <EditorField label="标签">
        {(id) => (
          <input
            id={id}
            name="tags"
            placeholder="用逗号分隔"
            defaultValue={createDraft?.fields.tags ?? initialTags(editing)}
          />
        )}
      </EditorField>
      {desktop ? (
        <EditorField label="首段出站代理">
          {(id) => (
            <Select id={id} name="outboundProxy" defaultValue={createDraft?.fields.outboundProxy ?? originalProxy}>
              <option value="inherit">沿用 Vault 默认</option>
              <option value="direct">直接连接首段</option>
              {editing?.outboundProxy?.mode === "profile" &&
              !proxies.data?.profiles.some(({ id }) => id === originalProxy) ? (
                <option value={originalProxy}>原代理配置不可用</option>
              ) : null}
              {proxies.data?.profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </Select>
          )}
        </EditorField>
      ) : null}
      <div className="hu-field-grid">
        <EditorField label="连接超时（秒）">
          {(id) => (
            <input
              id={id}
              name="connectTimeoutSec"
              type="number"
              min={1}
              max={300}
              step="any"
              placeholder="使用库内默认值"
              defaultValue={createDraft?.fields.connectTimeoutSec ?? editing?.connectTimeoutSec}
            />
          )}
        </EditorField>
        <EditorField label="协议保活间隔（秒）">
          {(id) => (
            <input
              id={id}
              name="keepaliveIntervalSec"
              type="number"
              min={0}
              max={3600}
              placeholder="使用库内默认值"
              defaultValue={createDraft?.fields.keepaliveIntervalSec ?? editing?.keepaliveIntervalSec}
            />
          )}
        </EditorField>
        <EditorField label="协议保活最大次数">
          {(id) => (
            <input
              id={id}
              name="keepaliveCountMax"
              type="number"
              min={0}
              max={1000}
              placeholder="使用库内默认值"
              defaultValue={createDraft?.fields.keepaliveCountMax ?? editing?.keepaliveCountMax}
            />
          )}
        </EditorField>
      </div>
    </fieldset>
  );
  return (
    <>
      <FormDialog
        {...(presentation ?? { open: true })}
        title={editing ? "编辑主机" : "新建主机"}
        dismissOnBackdrop={!editing}
        initialFocusRef={routeMode === "address" ? nameControl : routeControl}
        testId="ssh-host-dialog"
        onClose={close}
        onChange={(event) => {
          if (!onKeepDraft) return;
          const field = event.target;
          if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
          const name = draftFields.find((key) => key === field.name);
          if (name) fields.current[name] = field.value;
        }}
        onSubmit={save}
        main={main}
        aside={aside}
        advanced={advanced}
        actions={(formId) => (
          <>
            <div className="ssh-editor-test-action">
              {testing ? (
                <Button variant="ghost" onClick={clearTest}>
                  取消测试
                </Button>
              ) : desktop ? (
                <Button
                  type="button"
                  variant="ghost"
                  form={formId}
                  disabled={busy || choosingFile || Boolean(routeError)}
                  onClick={(event) => void testDraft(event.currentTarget.form)}
                >
                  测试
                </Button>
              ) : null}
              {canTemporary && (
                <Button
                  type="button"
                  variant="ghost"
                  form={formId}
                  disabled={busy || choosingFile || Boolean(routeError)}
                  onClick={(event) => void connectTemporarily(event.currentTarget.form)}
                >
                  仅内存临时连接
                </Button>
              )}
            </div>
            <Button type="button" disabled={busy || choosingFile} onClick={close}>
              {t.cancel}
            </Button>
            <Button
              form={formId}
              type="submit"
              data-testid="ssh-host-save"
              loading={busy}
              disabled={blockedTarget || choosingFile || Boolean(routeError) || versionConflict}
            >
              保存
            </Button>
            <Button
              form={formId}
              type="submit"
              data-connect="true"
              variant="primary"
              loading={busy}
              disabled={
                blockedTarget ||
                choosingFile ||
                Boolean(routeError) ||
                versionConflict ||
                (authKind === "password" && passwordMode === "temporary")
              }
            >
              保存并连接
            </Button>
          </>
        )}
      />
      <DialogPresence>
        {(presentation) =>
          confirmation && (
            <RouteImpactDialog
              presentation={presentation}
              impact={confirmation.impact}
              title="确认修改共用跳板"
              onClose={() => setConfirmation(undefined)}
              onConfirm={() => {
                setConfirmation(undefined);
                void commit(confirmation.input, confirmation.connect, confirmation);
              }}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          editingHop && (
            <HostEditorDialog
              presentation={presentation}
              editing={editingHop.host}
              hosts={hosts}
              directory={directory}
              routeMode={editingHop.mode}
              onClose={() => setEditingHop(undefined)}
              onSaved={async (hostId, connect) => {
                setEditingHop(undefined);
                fieldChanged();
                if (connect) await onSaved(hostId, true);
                else await qc.invalidateQueries({ queryKey: [engine.vaultId, "ssh.hosts.list"] });
              }}
              onTemporary={onTemporary}
            />
          )
        }
      </DialogPresence>
    </>
  );
}
