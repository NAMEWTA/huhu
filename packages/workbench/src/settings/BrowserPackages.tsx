import { FileInput, Button, ChoiceSwitch, Field, Select, SettingsGroup, SettingsRow } from "@huhu/ui";
import { useEffect, useRef, useState } from "react";
import { randomUuidV4, type EngineClient } from "../engine-client/client.js";
import {
  PackageTransferProgress,
  usePackageTransferProgress,
  type PackageTransferOperation,
} from "./PackageTransferProgress.js";
import { useCapability, useDiscoveredCapabilities, useEngine, useQueryClient } from "../engine-client/react.js";
import { downloadBrowserTransfer } from "../engine-client/transfers.js";
import { uncertainPackage, usePackageReceipts, type Imported } from "./package-receipts.js";

type Archive = { filename: string; size: number; version: string };
function restored(result: Imported) {
  return ["已导入 " + result.files + " 个文件至服务器新 Vault " + result.targetDir, result.knowledge?.warning]
    .filter(Boolean)
    .join("。");
}

export function BrowserPackages({ readOnly }: { readOnly: boolean }) {
  const engine = useEngine();
  const receipts = usePackageReceipts(engine);
  const queries = useQueryClient();
  const available = useDiscoveredCapabilities();
  const previousExport = receipts.pending.export?.intent;
  const previousImport = receipts.pending.import?.intent;
  const originalExport = previousExport?.capability === "vault.browserPackage.save" ? previousExport.input : undefined;
  const originalRestore =
    previousImport?.capability === "vault.browserPackage.restore" ? previousImport.input : undefined;
  const [destination, setDestination] = useState(originalExport ? "server" : "client");
  const [source, setSource] = useState(originalRestore ? "server" : "client");
  const [filename, setFilename] = useState(
    () => originalExport?.filename ?? "HUHU-" + new Date().toISOString().slice(0, 10) + ".zip",
  );
  const [attachments, setAttachments] = useState(originalExport?.includeAttachments ?? true);
  const [file, setFile] = useState<File>();
  const [archiveName, setArchiveName] = useState(originalRestore?.filename ?? "");
  const [restoreName, setRestoreName] = useState(
    originalRestore?.restoreName ??
      (previousImport?.capability === "vault.browserPackage.upload" ? previousImport.input.restoreName : ""),
  );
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

  async function run(
    kind: "export" | "import",
    work: (signal: AbortSignal, operationId: string) => Promise<string>,
    checking = false,
  ) {
    if (active.current || checking !== !!receipts.pending[kind]) return;
    const controller = new AbortController();
    active.current = controller;
    const operationId = receipts.pending[kind]?.intent.key ?? randomUuidV4();
    if (!checking) setOperation({ engine, operationId, kind, signal: controller.signal });
    setPending(kind);
    setMessage(undefined);
    try {
      const text = await work(controller.signal, operationId);
      if (active.current === controller && viewEngine.current === engine) setMessage({ engine, kind, text });
    } catch (cause) {
      if (active.current !== controller || viewEngine.current !== engine) return;
      const unknown = !checking && uncertainPackage(cause);
      const text = cause instanceof Error ? cause.message : "操作失败。";
      setMessage({
        engine,
        kind,
        error: !controller.signal.aborted,
        text: controller.signal.aborted
          ? "请求已取消。已完成的写入可在服务器上核对。"
          : unknown
            ? text + " 操作结果未知，请先核对。"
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

  function saved(path: string) {
    void queries.invalidateQueries({ queryKey: [engine.vaultId, "vault.browserPackage.list"] });
    return "已保存到服务器 " + path;
  }

  function check(kind: "export" | "import") {
    void run(
      kind,
      async (signal) => {
        const { intent, result } = await receipts.check(kind, signal);
        if (signal.aborted || viewEngine.current !== engine) return "";
        if (intent.capability === "vault.browserPackage.save" && "path" in result) {
          setDestination("server");
          setFilename(intent.input.filename);
          setAttachments(intent.input.includeAttachments);
          return saved(result.path);
        }
        if (
          (intent.capability === "vault.browserPackage.restore" ||
            intent.capability === "vault.browserPackage.upload") &&
          "targetDir" in result
        ) {
          setRestoreName(intent.input.restoreName);
          if (intent.capability === "vault.browserPackage.restore") {
            setSource("server");
            setArchiveName(intent.input.filename);
          }
          return restored(result);
        }
        throw new Error("回执与原操作不符。");
      },
      true,
    );
  }

  function prepareExport() {
    if (!canExport || readOnly || !filename.trim()) return;
    void run("export", async (signal, operationId) => {
      const input = { filename: filename.trim(), includeAttachments: attachments };
      if (destination === "server") {
        const result = await receipts.submit(
          { capability: "vault.browserPackage.save", input, key: operationId },
          signal,
        );
        if (!("path" in result)) throw new Error("导出结果不符。");
        return saved(result.path);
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
    if (!canImport || readOnly || !restoreName.trim()) return;
    void run("import", async (signal, operationId) => {
      const name = restoreName.trim();
      let result;
      if (source === "client" && file) {
        const { handle } = await engine.call<{ handle: string }>(
          "vault.browserPackage.upload",
          { filename: file.name, bytes: file.size, restoreName: name },
          { write: true, signal, idempotencyKey: operationId },
        );
        signal.throwIfAborted();
        if (!handle) throw new Error("未收到上传句柄。");
        result = await receipts.submit(
          {
            capability: "vault.browserPackage.upload",
            key: handle,
            input: { restoreName: name },
          },
          signal,
          file,
        );
      } else if (source === "server" && chosenArchive) {
        result = await receipts.submit(
          {
            capability: "vault.browserPackage.restore",
            key: operationId,
            input: { filename: chosenArchive.filename, version: chosenArchive.version, restoreName: name },
          },
          signal,
        );
      } else throw new Error("请选择 ZIP 数据包。");
      if (!("targetDir" in result)) throw new Error("导入结果不符。");
      return restored(result);
    });
  }

  const clear = (kind: "export" | "import") => {
    if (message?.kind === kind) setMessage(undefined);
  };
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
          onChange={() => clear("export")}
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
              disabled={!!pending || !!receipts.pending.export}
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
              disabled={!!pending || !!receipts.pending.export}
              onChange={(event) => setFilename(event.target.value)}
            />
          </Field>
          <SettingsRow title="包含附件">
            <ChoiceSwitch
              label="包含附件"
              checked={attachments}
              disabled={!!pending || !!receipts.pending.export}
              onChange={(value) => {
                clear("export");
                setAttachments(value);
              }}
            />
          </SettingsRow>
          <div className="row">
            <Button
              type="submit"
              variant="primary"
              disabled={!canExport || readOnly || !!pending || !!receipts.pending.export || !filename.trim()}
              loading={pending === "export"}
            >
              {destination === "client" ? "下载到本机" : "保存到服务器"}
            </Button>
            {receipts.pending.export && !pending && (
              <Button type="button" onClick={() => check("export")}>
                核对原导出
              </Button>
            )}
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
          onChange={() => clear("import")}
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
              disabled={!!pending || !!receipts.pending.import}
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
                disabled={!!pending || !!receipts.pending.import}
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
                disabled={!!pending || !!receipts.pending.import || archives.isPending}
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
              disabled={!!pending || !!receipts.pending.import}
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
                !!receipts.pending.import ||
                !!pending ||
                !restoreName.trim() ||
                (source === "client" ? !file?.size : !chosenArchive)
              }
              loading={pending === "import"}
            >
              导入到服务器新 Vault
            </Button>
            {receipts.pending.import && !pending && (
              <Button type="button" onClick={() => check("import")}>
                核对原导入
              </Button>
            )}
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
