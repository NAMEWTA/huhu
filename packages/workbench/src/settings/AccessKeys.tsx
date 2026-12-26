import {
  webKeyLink,
  type AccessKeyCreateResult,
  type AccessKeyPurpose,
  type PublicHostStatus,
  type WorkbenchAccessKey,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import {
  Badge,
  Button,
  CopyFeedbackButton,
  Dialog,
  Field,
  SearchBox,
  Select,
  SettingsGroup,
  SettingsRow,
  useRetainedValue,
} from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { host } from "./host.js";
import { useCapability, useEngine } from "../engine-client/react.js";
import { useWorkbenchTimeZone } from "./WorkbenchTimeZone.js";

const keyLabel = (purpose: AccessKeyPurpose) => (purpose === "web" ? "网页访问密钥" : "外部工具访问密钥");

export function AccessKeys({ listener, readOnly }: { listener: PublicHostStatus; readOnly: boolean }) {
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
