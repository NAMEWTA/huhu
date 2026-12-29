import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { watchStorageAccess } from "./settings-data.js";
import { useEngine, useDiscoveredCapabilities, useQueryClient } from "../engine-client/react.js";
import { host } from "./host.js";
import { randomUuidV4 } from "../engine-client/client.js";
import { usePackageReceipts, uncertainPackage, type Exported, type Imported } from "./package-receipts.js";
import { usePackageTransferProgress, type PackageTransferOperation } from "./PackageTransferProgress.js";
type PackageRun = { operation: PackageTransferOperation; controller: AbortController };
interface Options {
  readOnly: boolean;
  busy: "export" | "import" | "clear" | "reindex" | null;
  setBusy(value: "export" | "import" | null): void;
  setMsg(msg: { kind: "error"; testid: string; text: string } | null): void;
  fail(e: unknown, testid: string): void;
}
export function useDesktopPackages({ readOnly, busy, setBusy, setMsg, fail }: Options) {
  const engine = useEngine();
  const qc = useQueryClient();
  const receipts = usePackageReceipts(engine);
  const discovered = useDiscoveredCapabilities();
  const progressSupported =
    !discovered.isError && discovered.data?.some((entry) => entry.name === "vault.packageProgress") === true;
  const [packageOperation, setPackageOperation] = useState<PackageTransferOperation>();
  const pkgProgress = usePackageTransferProgress(engine, progressSupported, packageOperation);
  const packageRun = useRef<PackageRun | null>(null);
  const exporting = useRef(false);
  const [exported, setExported] = useState<Exported | null>(null);
  const [imported, setImported] = useState<Imported | null>(null);
  const [attachments, setAttachments] = useState(true);
  const [purpose, setPurpose] = useState<"backup" | "share">("backup");
  const [zipPath, setZipPath] = useState("");
  const [targetDir, setTargetDir] = useState("");
  const mounted = useRef(true);
  // An outstanding native picker belongs to one continuous writable session.
  // A submitted operation keeps its original receipt even after access changes.
  const access = useMemo(() => ({ engine, readOnly }), [engine, readOnly]);
  const view = useRef(access);
  useLayoutEffect(() => {
    view.current = access;
  }, [access]);
  const writable = () => mounted.current && view.current === access && !readOnly;
  useLayoutEffect(() => {
    mounted.current = true;
    exporting.current = false;
    setPackageOperation(undefined);
    setExported(null);
    setImported(null);
    setZipPath("");
    setTargetDir("");
    setPurpose("backup");
    setAttachments(true);
    return () => {
      // Detach the view without cancelling an already accepted durable operation.
      mounted.current = false;
      packageRun.current = null;
    };
  }, [engine]);
  function beginPackage(kind: "export" | "import", lookupKey?: string) {
    const controller = new AbortController();
    const operation: PackageTransferOperation = {
      engine,
      operationId: lookupKey ?? randomUuidV4(),
      kind,
      signal: controller.signal,
    };
    const run = { operation, controller };
    packageRun.current = run;
    if (!lookupKey) setPackageOperation(operation);
    return run;
  }
  const currentPackage = (run: PackageRun) =>
    mounted.current && view.current.engine === engine && packageRun.current === run;
  function finishPackage(run: PackageRun) {
    if (!currentPackage(run)) return;
    packageRun.current = null;
    setPackageOperation(undefined);
    setBusy(null);
  }
  function cancelPackage() {
    const run = packageRun.current;
    if (!run) return;
    run.controller.abort();
    setPackageOperation(undefined);
  }
  function packageFailure(e: unknown, run: PackageRun, testid: string) {
    if (!currentPackage(run)) return;
    const unknown = uncertainPackage(e);
    const message = e instanceof Error ? e.message : String(e);
    setMsg({
      kind: "error",
      testid,
      text: run.controller.signal.aborted
        ? "请求已取消。写入可能已经完成，请核对原操作。"
        : unknown
          ? message + " 操作结果未知，请核对原操作。"
          : message,
    });
  }
  async function doExport() {
    if (!writable() || busy || exporting.current || packageRun.current || receipts.pending.export || !h?.pickSavePath)
      return;
    exporting.current = true;
    setBusy("export");
    setMsg(null);
    setExported(null);
    let run: PackageRun | undefined;
    const checkAccess = watchStorageAccess(qc, engine.vaultId);
    try {
      const dest = await h.pickSavePath(`HUHU-${new Date().toISOString().slice(0, 10)}.zip`);
      if (!checkAccess() || !dest || !writable()) return;
      run = beginPackage("export");
      const result = await receipts.submit(
        {
          capability: "vault.exportPackage",
          key: run.operation.operationId,
          input: { dest, includeAttachments: attachments, purpose },
        },
        run.controller.signal,
      );
      if (currentPackage(run) && "path" in result) setExported(result);
    } catch (e) {
      if (run) packageFailure(e, run, "storage-export-msg");
      else if (checkAccess() && writable()) fail(e, "storage-export-msg");
    } finally {
      if (mounted.current && view.current.engine === engine) {
        exporting.current = false;
        if (run) finishPackage(run);
        else setBusy(null);
      }
    }
  }
  async function doImport() {
    if (!writable() || busy || packageRun.current || receipts.pending.import || !zipPath.trim() || !targetDir.trim())
      return;
    setBusy("import");
    setMsg(null);
    setImported(null);
    const run = beginPackage("import");
    try {
      const result = await receipts.submit(
        {
          capability: "vault.importPackage",
          key: run.operation.operationId,
          input: { zipPath: zipPath.trim(), targetDir: targetDir.trim() },
        },
        run.controller.signal,
      );
      if (currentPackage(run) && "targetDir" in result) setImported(result);
    } catch (e) {
      packageFailure(e, run, "storage-import-msg");
    } finally {
      finishPackage(run);
    }
  }
  async function checkPackage(kind: "export" | "import") {
    const lookup = receipts.pending[kind];
    if (busy || packageRun.current || !lookup) return;
    setBusy(kind);
    setMsg(null);
    const run = beginPackage(kind, lookup.intent.key);
    try {
      const { intent, result } = await receipts.check(kind, run.controller.signal);
      if (!currentPackage(run)) return;
      if (intent.capability === "vault.exportPackage" && "path" in result) {
        setPurpose(intent.input.purpose);
        setAttachments(intent.input.includeAttachments);
        setExported(result);
      } else if (intent.capability === "vault.importPackage" && "targetDir" in result) {
        setZipPath(intent.input.zipPath);
        setTargetDir(intent.input.targetDir);
        setImported(result);
      }
    } catch (error) {
      if (currentPackage(run)) fail(error, "storage-" + kind + "-msg");
    } finally {
      finishPackage(run);
    }
  }
  function changePath(field: "zip" | "directory", path: string) {
    if (!writable() || importLocked || packageRun.current?.operation.kind === "import") return;
    setImported(null);
    if (field === "zip") setZipPath(path);
    else setTargetDir(path);
  }
  const h = host();

  const exportLocked = readOnly || busy === "export" || !!receipts.pending.export;
  const importLocked = readOnly || busy === "import" || !!receipts.pending.import;
  async function pickPath(field: "zip" | "directory") {
    if (!writable() || importLocked || !h?.pickOpenPath) return;
    const checkAccess = watchStorageAccess(qc, engine.vaultId);
    try {
      const path = await h.pickOpenPath(field);
      if (checkAccess() && path) changePath(field, path);
    } catch (error) {
      if (checkAccess() && writable()) fail(error, "storage-import-msg");
    }
  }
  function changePurpose(next: "share" | "backup") {
    if (exportLocked) return;
    setExported(null);
    setPurpose(next);
  }
  function changeAttachments(value: boolean) {
    if (exportLocked) return;
    setExported(null);
    setAttachments(value);
  }
  const previousExport = receipts.pending.export?.intent;
  const previousImport = receipts.pending.import?.intent;
  const originalExport = previousExport?.capability === "vault.exportPackage" ? previousExport.input : undefined;
  const originalImport = previousImport?.capability === "vault.importPackage" ? previousImport.input : undefined;
  return {
    exported,
    imported,
    purpose: originalExport?.purpose ?? purpose,
    attachments: originalExport?.includeAttachments ?? attachments,
    zipPath: originalImport?.zipPath ?? zipPath,
    targetDir: originalImport?.targetDir ?? targetDir,
    changePurpose,
    changeAttachments,
    changePath,
    doExport,
    doImport,
    checkPackage,
    cancelPackage,
    packageOperation,
    progressSupported,
    pkgProgress,
    canPickSave: !!h?.pickSavePath,
    canPickOpen: !!h?.pickOpenPath,
    pickPath,
    exportLocked,
    importLocked,
    previousExport: !!originalExport,
    previousImport: !!originalImport,
  };
}
