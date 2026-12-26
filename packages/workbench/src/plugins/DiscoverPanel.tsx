import type { PluginStatus } from "@huhu/contracts";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { Badge, Banner, Button, Card, Dialog, EmptyState, SearchBox } from "@huhu/ui";
import { FolderOpen, PackageOpen, ShieldCheck, FileArchive } from "lucide-react";
import { useRef, useState } from "react";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { host } from "../settings/host.js";
import "./discover.css";

interface Example {
  id: string;
  manifest: {
    id: string;
    title: string;
    description: string;
    version: string;
    permissions: string[];
    dependsOn: string[];
    defaultEnabled: boolean;
    activation: "vault-open" | "on-demand";
  };
  publisher: string;
  tags: string[];
  installed: boolean;
  source: string;
}
interface Inspected {
  manifest: Example["manifest"];
  permissions: { name: string; capabilities: string[] }[];
  publisher?: string;
  contentDigest: string;
}

/** 发现插件：随应用提供的示例扩展 + 从文件夹 / zip 安装。安装前列出每个权限对应的能力并确认（security §6）。 */
export function DiscoverPanel({
  writeBlocked,
  onInstalled,
  onOpenInstalled,
}: {
  writeBlocked: boolean;
  onInstalled(status: PluginStatus): void;
  onOpenInstalled(id: string): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const examples = useCapability<Example[]>("plugins.examples", {});
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const search = useRef<HTMLInputElement>(null);
  const details = useRef(new Map<string, HTMLButtonElement>());
  const neighbours = useRef<string[]>([]);
  const selected = examples.data?.find(({ id }) => id === selectedId);
  const [pending, setPending] = useState<{ source: string; info: Inspected } | null>(null);
  const [enable, setEnable] = useState(false);
  const [changed, setChanged] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const operation = useRef(false);
  const installedResult = useRef<PluginStatus | undefined>(undefined);
  const invoker = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const filter = query.trim().toLocaleLowerCase();
  const visible = (examples.data ?? []).filter(({ manifest, publisher, tags }) =>
    [manifest.title, manifest.description, publisher, ...tags].some((text) =>
      text.toLocaleLowerCase().includes(filter),
    ),
  );
  const h = host();
  const refresh = () =>
    qc.invalidateQueries({
      predicate: ({ queryKey: [vaultId, capability] }) =>
        vaultId === engine.vaultId &&
        typeof capability === "string" &&
        /^(?:plugins\.|capabilities\.|home\.|health\.)/.test(capability),
    });

  async function inspect(source: string | null): Promise<void> {
    if (!source || operation.current || writeBlocked) return;
    operation.current = true;
    setInspecting(true);
    setError(null);
    try {
      setPending({ source, info: await engine.call<Inspected>("plugins.inspect", { source }) });
      setEnable(false);
      setChanged(false);
      setPreviewOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      operation.current = false;
      setInspecting(false);
    }
  }
  async function install(): Promise<void> {
    if (!pending || operation.current || writeBlocked || !pending.info.contentDigest) return;
    operation.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await engine.call<PluginStatus>(
        "plugins.install",
        {
          source: pending.source,
          grants: pending.info.manifest.permissions,
          expectedDigest: pending.info.contentDigest,
          ...(enable && { enable: true }),
        },
        { write: true },
      );
      await refresh();
      installedResult.current = r;
      setPreviewOpen(false);
    } catch (e) {
      await refresh();
      if (e instanceof CapabilityError && e.code === "VERSION_CONFLICT") {
        try {
          const info = await engine.call<Inspected>("plugins.inspect", { source: pending.source });
          setPending({ source: pending.source, info });
          setChanged(true);
          setEnable(false);
        } catch (failure) {
          setPending((preview) => preview && { ...preview, info: { ...preview.info, contentDigest: "" } });
          setError(failure instanceof Error ? failure.message : String(failure));
        }
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function close() {
    if (operation.current) return;
    setPreviewOpen(false);
    setError(null);
  }

  function openDetails(id: string, index: number) {
    neighbours.current = visible
      .map((entry, i) => ({ id: entry.id, distance: Math.abs(index - i), i }))
      .filter((entry) => entry.id !== id)
      .sort((a, b) => a.distance - b.distance || b.i - a.i)
      .map((entry) => entry.id);
    setSelectedId(id);
  }

  const master = (
    <div className="hu-discover-list">
      {error && !pending ? <Banner tone="danger">{error}</Banner> : null}
      <div className="hu-discover-toolbar">
        <div className="hu-discover-search" role="search" aria-label="扩展目录">
          <SearchBox inputRef={search} value={query} onChange={setQuery} placeholder="搜索扩展" />
        </div>
        {h ? (
          <>
            <Button
              icon={FolderOpen}
              data-testid="plugin-install-folder"
              disabled={inspecting || writeBlocked}
              onClick={(event) => {
                invoker.current = event.currentTarget;
                void h
                  .pickOpenPath("directory")
                  .then(inspect)
                  .catch((failure) => setError(String(failure)));
              }}
            >
              从文件夹安装…
            </Button>
            <Button
              icon={FileArchive}
              data-testid="plugin-install-zip"
              disabled={inspecting || writeBlocked}
              onClick={(event) => {
                invoker.current = event.currentTarget;
                void h
                  .pickOpenPath("file")
                  .then(inspect)
                  .catch((failure) => setError(String(failure)));
              }}
            >
              从 zip 安装…
            </Button>
          </>
        ) : null}
      </div>
      <p className="hu-hint-text">
        {h
          ? "此处列出随应用提供的示例扩展，也可选择本机文件夹或 zip 包。"
          : "此处列出随应用提供的示例扩展。选择本机安装包需使用桌面工作台。"}
      </p>
      {examples.isPending && <Banner>正在读取示例扩展…</Banner>}
      {examples.isError && (
        <Banner tone="danger" action={<Button onClick={() => void examples.refetch()}>重试</Button>}>
          无法读取示例扩展。
        </Banner>
      )}
      {visible.length ? (
        <ul className="hu-card-grid hu-discover-grid" role="list">
          {visible.map((entry, index) => (
            <li key={entry.id} data-testid="plugin-example" data-plugin={entry.id}>
              <Card
                title={entry.manifest.title}
                metadata={<Badge>v{entry.manifest.version}</Badge>}
                actions={
                  <>
                    <Button
                      ref={(element) => {
                        if (element) details.current.set(entry.id, element);
                        else details.current.delete(entry.id);
                      }}
                      aria-pressed={selectedId === entry.id}
                      onClick={() => openDetails(entry.id, index)}
                    >
                      查看详情
                    </Button>
                    {entry.installed ? (
                      <Button
                        variant="ghost"
                        data-testid="plugin-view-installed"
                        onClick={() => onOpenInstalled(entry.id)}
                      >
                        查看已安装
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        data-testid="plugin-example-install"
                        disabled={inspecting || writeBlocked}
                        onClick={(event) => {
                          invoker.current = event.currentTarget;
                          void inspect(entry.source);
                        }}
                      >
                        预览安装
                      </Button>
                    )}
                  </>
                }
              >
                <div className="hu-discover-card-content">
                  <p className="small muted">{entry.publisher}</p>
                  <p className="hu-discover-description">{entry.manifest.description}</p>
                  {entry.tags.length > 0 && (
                    <div className="hu-discover-tags" role="group" aria-label="分类">
                      {entry.tags.map((tag) => (
                        <Badge key={tag} tone="blue">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="hu-discover-tags hu-discover-permissions" role="group" aria-label="权限">
                    <span className="small muted">权限</span>
                    {entry.manifest.permissions.length ? (
                      entry.manifest.permissions.map((permission) => <code key={permission}>{permission}</code>)
                    ) : (
                      <span className="small muted">无</span>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : examples.isSuccess ? (
        <EmptyState
          icon={PackageOpen}
          title={filter ? "没有符合条件的扩展" : "没有可用的示例扩展"}
          action={filter && <Button onClick={() => setQuery("")}>清除搜索</Button>}
        />
      ) : null}
    </div>
  );

  return (
    <div className="hu-discover" data-testid="plugin-discover">
      <MasterDetailPane
        breakpoint={901}
        className={selected ? "hu-discover-reader" : "hu-discover-reader hu-discover-directory-only"}
        masterWidth="min(56%, 640px)"
        open={Boolean(selected)}
        master={master}
        detail={
          <div className="hu-discover-detail">
            {selected ? (
              <Card
                title={selected.manifest.title}
                metadata={<Badge>v{selected.manifest.version}</Badge>}
                actions={
                  selected.installed ? (
                    <Button
                      variant="ghost"
                      data-testid="plugin-view-installed"
                      onClick={() => onOpenInstalled(selected.id)}
                    >
                      查看已安装
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      disabled={inspecting || writeBlocked}
                      onClick={(event) => {
                        invoker.current = event.currentTarget;
                        void inspect(selected.source);
                      }}
                    >
                      预览安装
                    </Button>
                  )
                }
              >
                <div className="hu-discover-card-content">
                  <p className="small muted">{selected.publisher}</p>
                  <p>{selected.manifest.description}</p>
                  <p>权限 · {selected.manifest.permissions.join("、") || "无"}</p>
                  <p>依赖 · {selected.manifest.dependsOn.join("、") || "无"}</p>
                  <p>普通安装后默认{selected.manifest.defaultEnabled ? "开启" : "关闭"}</p>
                </div>
              </Card>
            ) : (
              <EmptyState icon={PackageOpen} title="选择扩展查看详情" />
            )}
          </div>
        }
        onBack={() => setSelectedId(undefined)}
        resolveReturnFocus={() =>
          neighbours.current.map((id) => details.current.get(id)).find(Boolean) ?? search.current
        }
        backLabel="发现"
        testId="plugin-discover-detail"
      />
      {pending ? (
        <Dialog
          open={previewOpen}
          compact
          title={`安装 ${pending.info.manifest.title}`}
          description={`${pending.info.publisher ?? "未知发布者"} · v${pending.info.manifest.version}`}
          error={error}
          testId="plugin-permission-dialog"
          onClose={close}
          onClosed={() => {
            setPending(null);
            const result = installedResult.current;
            installedResult.current = undefined;
            if (result) onInstalled(result);
          }}
          busy={busy}
          initialFocusRef={cancel}
          returnFocusRef={invoker}
          actions={
            <>
              <Button ref={cancel} onClick={close} disabled={busy}>
                取消
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={writeBlocked || !pending.info.contentDigest}
                data-testid="plugin-install-confirm"
                onClick={() => void install()}
              >
                授权并安装
              </Button>
            </>
          }
        >
          <p>{pending.info.manifest.description}</p>
          {changed && (
            <Banner data-testid="plugin-install-preview-updated">扩展内容已变化。请重新核对当前摘要与权限。</Banner>
          )}
          {pending.info.contentDigest && (
            <div className="shell-plugin-center-digest">
              <strong>内容摘要</strong>
              <code data-testid="plugin-install-digest">{pending.info.contentDigest}</code>
            </div>
          )}
          <h3>请求的权限</h3>
          {pending.info.permissions.length === 0 ? (
            <p className="muted">这个扩展不请求任何权限。</p>
          ) : (
            <ul>
              {pending.info.permissions.map((p) => (
                <li key={p.name}>
                  <code>{p.name}</code> → {p.capabilities.join("、")}
                </li>
              ))}
            </ul>
          )}
          <p className="shell-plugin-center-reason" data-testid="plugin-install-default">
            普通安装后将跟随清单，默认{pending.info.manifest.defaultEnabled ? "开启" : "关闭"}。
            {pending.info.manifest.defaultEnabled && pending.info.manifest.activation === "on-demand"
              ? "等待首次获授权的能力调用。"
              : ""}
          </p>
          <label className="shell-plugin-center-check">
            <input
              type="checkbox"
              data-testid="plugin-install-enable"
              checked={enable}
              disabled={busy || writeBlocked}
              onChange={(event) => setEnable(event.currentTarget.checked)}
            />
            安装后显式启用
          </label>
          <div className="hu-callout">
            <ShieldCheck size={16} aria-hidden />
            <p>扩展以你的系统权限运行，只安装你信任的扩展。</p>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
