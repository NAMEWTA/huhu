import { FileInput, Button, ChoiceSwitch, Field, Select, SettingsGroup, SettingsRow } from "@huhu/ui";
import { useEffect, useRef, useState } from "react";
import { CapabilityError, randomUuidV4, type EngineClient } from "../engine-client/client.js";
import {
  PackageTransferProgress,
  usePackageTransferProgress,
  type PackageTransferOperation,
} from "./PackageTransferProgress.js";
import { useCapability, useDiscoveredCapabilities, useEngine, useQueryClient } from "../engine-client/react.js";
import { downloadBrowserTransfer } from "../engine-client/transfers.js";

type Archive = { filename: string; size: number; version: string };
type Restore = { targetDir: string; files: number; knowledge?: { warning?: string } };

export function BrowserPackages({ readOnly }: { readOnly: boolean }) {
  const engine = useEngine();
  const queries = useQueryClient();
  const available = useDiscoveredCapabilities();
  const [destination, setDestination] = useState("client");
  const [source, setSource] = useState("client");
  const [filename, setFilename] = useState(() => "HUHU-" + new Date().toISOString().slice(0, 10) + ".zip");
  const [attachments, setAttachments] = useState(true);
  const [file, setFile] = useState<File>();
  const [archiveName, setArchiveName] = useState("");
  const [restoreName, setRestoreName] = useState("");
  const [pending, setPending] = useState<"export" | "import">();
  const [message, setMessage] = useState<{
    engine: EngineClient;
    kind: "export" | "import";
    text: string;
    error?: boolean;
  }>();
  const active = useRef<AbortController | null>(null);
  const viewEngine = useRef(engine);
  viewEngine.current = engine;
  const [operation, setOperation] = useState<PackageTransferOperation>();
  const supported = (name: string) =>
    !available.isError && available.data?.some((entry) => entry.name === name) === true;
  const progress = usePackageTransferProgress(engine, supported("vault.packageProgress"), operation);
  const archives = useCapability<Archive[]>(
    "vault.browserPackage.list",
    {},
    { enabled: source === "server" && supported("vault.browserPackage.list") },
  );
  const chosenArchive = archives.data?.find((entry) => entry.filename === archiveName);
  const canExport = supported(destination === "client" ? "vault.browserPackage.download" : "vault.browserPackage.save");
  const canImport = supported(source === "client" ? "vault.browserPackage.upload" : "vault.browserPackage.restore");

  useEffect(() => {
    setPending(undefined);
    setOperation(undefined);
    setMessage(undefined);
    return () => {
      const previous = active.current;
      active.current = null;
      previous?.abort();
    };
  }, [engine]);

  async function run(kind: "export" | "import", work: (signal: AbortSignal, operationId: string) => Promise<string>) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const operationId = randomUuidV4();
    setOperation({ engine, operationId, kind, signal: controller.signal });
    setPending(kind);
    setMessage(undefined);
    try {
      const text = await work(controller.signal, operationId);
      if (active.current === controller && viewEngine.current === engine) setMessage({ engine, kind, text });
    } catch (cause) {
      if (active.current !== controller || viewEngine.current !== engine) return;
      const unknown = cause instanceof CapabilityError && cause.details?.["outcome"] === "unknown";
      const text = cause instanceof Error ? cause.message : "操作失败。";
      setMessage({
        engine,
        kind,
        error: !controller.signal.aborted,
        text: controller.signal.aborted
          ? "请求已取消。已完成的写入可在服务器上核对。"
          : unknown
            ? text + " 操作结果未知，请先在服务器核对。"
            : text,
      });
    } finally {
      if (active.current === controller && viewEngine.current === engine) {
        active.current = null;
        setOperation(undefined);
        setPending(undefined);
      }
    }
  }

  function prepareExport() {
    void run("export", async (signal, operationId) => {
      const input = { filename: filename.trim(), includeAttachments: attachments };
      if (destination === "server") {
        const saved = await engine.call<{ path: string }>("vault.browserPackage.save", input, {
          write: true,
          signal,
          idempotencyKey: operationId,
        });
        void queries.invalidateQueries({ queryKey: [engine.vaultId, "vault.browserPackage.list"] });
        return "已保存到服务器 " + saved.path;
      }
      const { handle } = await engine.call<{ handle: string }>("vault.browserPackage.download", input, {
        write: true,
        signal,
        idempotencyKey: operationId,
      });
      signal.throwIfAborted();
      downloadBrowserTransfer(handle);
      return "已提交浏览器下载，可在下载列表查看进度。";
    });
  }

  function restore() {
    void run("import", async (signal, operationId) => {
      const name = restoreName.trim();
      let result: Restore;
      if (source === "client" && file) {
        const { handle } = await engine.call<{ handle: string }>(
          "vault.browserPackage.upload",
          { filename: file.name, bytes: file.size, restoreName: name },
          { write: true, signal, idempotencyKey: operationId },
        );
        result = await engine.uploadBrowserTransfer<Restore>(handle, file, signal);
        if (!result || typeof result.targetDir !== "string" || !Number.isSafeInteger(result.files))
          throw new CapabilityError("INTERNAL", "数据包上传未收到有效回执。", { outcome: "unknown", handle });
      } else if (source === "server" && chosenArchive) {
        result = await engine.call<Restore>(
          "vault.browserPackage.restore",
          { filename: chosenArchive.filename, version: chosenArchive.version, restoreName: name },
          { write: true, signal, idempotencyKey: operationId },
        );
      } else throw new Error("请选择 ZIP 数据包。");
      return ["已导入 " + result.files + " 个文件至服务器新 Vault " + result.targetDir, result.knowledge?.warning]
        .filter(Boolean)
        .join("。");
    });
  }

  const status = (kind: "export" | "import") =>
    message?.engine === engine && message.kind === kind ? (
      <p role={message.error ? "alert" : "status"} data-testid={"package-" + kind + "-result"}>
        {message.text}
      </p>
    ) : null;

  return (
    <div className="hu-settings-stack">
      <SettingsGroup title="导出数据包">
        <form
          className="hu-stack"
          onSubmit={(event) => {
            event.preventDefault();
            prepareExport();
          }}
        >
          <Field label="导出去向">
            <Select
              aria-label="导出去向"
              data-testid="package-destination"
              value={destination}
              disabled={!!pending}
              onChange={(event) => setDestination(event.target.value)}
            >
              <option value="client">下载到本机</option>
              <option value="server">保存到服务器</option>
            </Select>
          </Field>
          <Field label={destination === "server" ? "服务器保存文件名" : "下载文件名"}>
            <input
              aria-label="ZIP 文件名"
              data-testid="package-filename"
              required
              value={filename}
              disabled={!!pending}
              onChange={(event) => setFilename(event.target.value)}
            />
          </Field>
          <SettingsRow title="包含附件">
            <ChoiceSwitch label="包含附件" checked={attachments} disabled={!!pending} onChange={setAttachments} />
          </SettingsRow>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              disabled={!canExport || readOnly || !!pending || !filename.trim()}
              loading={pending === "export"}
            >
              {destination === "client" ? "下载到本机" : "保存到服务器"}
            </Button>
            {pending === "export" && (
              <Button
                type="button"
                onClick={() => {
                  active.current?.abort();
                  setOperation(undefined);
                }}
              >
                取消导出
              </Button>
            )}
          </div>
          {operation?.engine === engine && operation.kind === "export" && supported("vault.packageProgress") && (
            <PackageTransferProgress value={progress} kind="export" />
          )}
          {status("export")}
        </form>
      </SettingsGroup>
      <SettingsGroup title="导入数据包">
        <form
          className="hu-stack"
          onSubmit={(event) => {
            event.preventDefault();
            restore();
          }}
        >
          <Field label="导入来源">
            <Select
              aria-label="导入来源"
              data-testid="package-source"
              value={source}
              disabled={!!pending}
              onChange={(event) => {
                setSource(event.target.value);
                setFile(undefined);
              }}
            >
              <option value="client">从本机上传</option>
              <option value="server">从服务器导入</option>
            </Select>
          </Field>
          {source === "client" ? (
            <Field label="选择本机 ZIP 文件">
              <FileInput
                aria-label="选择本机 ZIP 文件"
                data-testid="package-file"
                accept=".zip,application/zip"
                required
                disabled={!!pending}
                onChange={(event) => setFile(event.currentTarget.files?.[0])}
              />
            </Field>
          ) : (
            <Field label="服务器上的数据包">
              <Select
                aria-label="服务器上的数据包"
                data-testid="package-server-source"
                value={archiveName}
                required
                disabled={!!pending || archives.isPending}
                onChange={(event) => setArchiveName(event.target.value)}
              >
                <option value="">请选择数据包</option>
                {archives.data?.map(({ filename }) => (
                  <option key={filename} value={filename}>
                    {filename}
                  </option>
                ))}
              </Select>
              {archives.isError && <p role="alert">无法读取服务器上的数据包。</p>}
            </Field>
          )}
          <Field label="服务器新 Vault 目录名">
            <input
              aria-label="服务器新 Vault 目录名"
              data-testid="package-restore-name"
              required
              value={restoreName}
              disabled={!!pending}
              onChange={(event) => setRestoreName(event.target.value)}
            />
          </Field>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              disabled={
                !canImport ||
                readOnly ||
                !!pending ||
                !restoreName.trim() ||
                (source === "client" ? !file?.size : !chosenArchive)
              }
              loading={pending === "import"}
            >
              导入到服务器新 Vault
            </Button>
            {pending === "import" && (
              <Button
                type="button"
                onClick={() => {
                  active.current?.abort();
                  setOperation(undefined);
                }}
              >
                取消导入
              </Button>
            )}
          </div>
          {operation?.engine === engine && operation.kind === "import" && supported("vault.packageProgress") && (
            <PackageTransferProgress value={progress} kind="import" waitingForUpload={source === "client"} />
          )}
          {status("import")}
        </form>
      </SettingsGroup>
    </div>
  );
}
