import { Badge, Button, Field, Select } from "@huhu/ui";
import { useId, type ReactNode, type RefObject } from "react";
import type { z } from "zod";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { AuthKind } from "../shared/host-auth.js";
import type { DraftConnectionResult } from "../shared/draft-connection.js";
import type { ProxyProfile } from "../shared/outbound-proxy.js";
import { directoryGroupPath } from "../shared/host-directory.js";
import { RouteChain, type RouteDisplayHost } from "./HostOverview.js";
import { ActionMenu } from "./HostSidebar.js";
import type { Host } from "./host-record.js";
import { t } from "./i18n.js";

export function EditorField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      {children(id)}
    </Field>
  );
}

export const draftFields = [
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

/** Non-credential connection fields; parent retains draft, validation, writes,
 * permission/credential decisions and dialog lifecycle. These components own
 * only their original three fieldsets in the actual FormDialog slots. */
export function HostEndpointFields({
  disabled,
  nameControl,
  identity,
  draftPort,
  setIdentity,
}: {
  disabled: boolean;
  nameControl: RefObject<HTMLInputElement | null>;
  identity: HostCreateDraft["identity"];
  draftPort: string | undefined;
  setIdentity(identity: HostCreateDraft["identity"]): void;
}) {
  return (
    <fieldset disabled={disabled} className="ssh-host-fields">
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
              defaultValue={draftPort ?? identity.port}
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
  );
}

export function HostRouteFields({
  disabled,
  fieldChanged,
  routeControl,
  directRadio,
  useJump,
  jump,
  routeDisabled,
  hosts,
  editing,
  routeMap,
  route,
  draftId,
  routeError,
  testing,
  staleTest,
  testResult,
  setUseJump,
  setJump,
  setRouteDisabled,
  setEditingHop,
}: {
  disabled: boolean;
  fieldChanged(): void;
  routeControl: RefObject<HTMLInputElement | null>;
  directRadio: string;
  useJump: boolean;
  jump: string;
  routeDisabled: boolean;
  hosts: readonly Host[];
  editing: Host | null;
  routeMap: ReadonlyMap<string, Host>;
  route: RouteDisplayHost[];
  draftId: string;
  routeError: string | undefined;
  testing: boolean;
  staleTest: boolean;
  testResult: DraftConnectionResult | null;
  setUseJump(value: boolean): void;
  setJump(value: string): void;
  setRouteDisabled(value: boolean): void;
  setEditingHop(value: { host: Host; mode: "address" | "parent" | "remove" | "direct" }): void;
}) {
  return (
    <fieldset disabled={disabled} className="ssh-host-fields" onChange={fieldChanged}>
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
}

export function HostAdvancedFields({
  disabled,
  fieldChanged,
  directory,
  groupId,
  setGroupId,
  createDraft,
  editing,
  initialTagText,
  desktop,
  originalProxy,
  proxyProfiles,
}: {
  disabled: boolean;
  fieldChanged(): void;
  directory: z.output<typeof DirectoryView> | undefined;
  groupId: string;
  setGroupId(value: string): void;
  createDraft: HostCreateDraft | undefined;
  editing: Host | null;
  initialTagText: string;
  desktop: boolean;
  originalProxy: string;
  proxyProfiles: readonly ProxyProfile[] | undefined;
}) {
  return (
    <fieldset className="ssh-host-fields" disabled={disabled} onChange={fieldChanged}>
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
            defaultValue={createDraft?.fields.tags ?? initialTagText}
          />
        )}
      </EditorField>
      {desktop ? (
        <EditorField label="首段出站代理">
          {(id) => (
            <Select id={id} name="outboundProxy" defaultValue={createDraft?.fields.outboundProxy ?? originalProxy}>
              <option value="inherit">沿用 Vault 默认</option>
              <option value="direct">直接连接首段</option>
              {editing?.outboundProxy?.mode === "profile" && !proxyProfiles?.some(({ id }) => id === originalProxy) ? (
                <option value={originalProxy}>原代理配置不可用</option>
              ) : null}
              {proxyProfiles?.map((profile) => (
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
}
