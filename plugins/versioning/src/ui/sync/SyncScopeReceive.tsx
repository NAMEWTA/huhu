import { Button } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { ScopeReceivePreview, ScopeReceivedLedgerArchive } from "../../shared/sync-scope-receive.js";
import { ScopeRestorePointer } from "../../shared/sync-scope-restore-pointer.js";

// These fields are read from the existing native Ledger backup capability;
// verification and all actual restore writes remain in that owner.
const NativePreview = z.object({
  previewId: z.uuidv4(),
  source: z.literal("huhu"),
  sourceBookId: z.uuidv4(),
  suggestedName: z.string().min(1).max(100),
  modules: z.array(z.enum(["accounts", "records", "budgets", "cycles", "mappings", "attachments"])).min(1),
  counts: z.object({
    accounts: z.number().int().nonnegative(),
    records: z.number().int().nonnegative(),
    attachments: z.number().int().nonnegative(),
  }),
  issues: z.array(z.unknown()).max(0),
  warnings: z.array(z.string()),
});
type NativePreview = z.infer<typeof NativePreview>;
const NativeBook = z.object({ id: z.uuidv4(), name: z.string().min(1).max(100) });

export function SyncScopeReceive({
  writable,
  onBack,
  onClose,
}: {
  writable: boolean;
  onBack(): void;
  onClose(): void;
}) {
  const engine = useEngine();
  const [preview, setPreview] = useState<ScopeReceivePreview | null>(null);
  const previewRef = useRef<ScopeReceivePreview | null>(null);
  const [backup, setBackup] = useState<NativePreview | null>(null);
  const backupRef = useRef<NativePreview | null>(null);
  const [name, setName] = useState("");
  const [pointer, setPointer] = useState<ScopeRestorePointer | null>(null);
  const [pointerReady, setPointerReady] = useState(false);
  const [statusMissing, setStatusMissing] = useState(false);
  const [restored, setRestored] = useState<z.infer<typeof NativeBook> | null>(null);
  const [pending, setPending] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const restoringRef = useRef(false);
  const live = useRef(0);
  const request = useRef<AbortController | null>(null);
  const replyRequest = useRef<AbortController | null>(null);

  const cancelRequest = useCallback(() => {
    request.current?.abort();
    request.current = null;
  }, []);
  const dropReceive = useCallback(
    (id: string) => {
      void engine.call("sync.scope.receive.cancel", { id }).catch(() => undefined);
    },
    [engine],
  );
  const dropBackup = useCallback(
    (previewId: string) => {
      void engine.call("ledger.backups.cancel", { previewId }).catch(() => undefined);
    },
    [engine],
  );
  const cancelPrepared = useCallback(() => {
    const prior = previewRef.current;
    previewRef.current = null;
    if (prior) dropReceive(prior.id);
    const old = backupRef.current;
    backupRef.current = null;
    if (old && !restoringRef.current) dropBackup(old.previewId);
  }, [dropBackup, dropReceive]);
  const refreshPointer = useCallback(async () => {
    const generation = live.current;
    replyRequest.current?.abort();
    const controller = new AbortController();
    replyRequest.current = controller;
    setPointerReady(false);
    setStatusMissing(false);
    try {
      const raw = await engine.call<unknown>("sync.scope.restore.pointer", {}, { signal: controller.signal });
      if (generation !== live.current || controller.signal.aborted) return;
      const parsed = ScopeRestorePointer.nullable().parse(raw);
      setPointer(parsed);
      setPointerReady(true);
      return parsed;
    } catch {
      if (generation === live.current && !controller.signal.aborted)
        setError("无法核对本机原恢复指针，当前不能准备新恢复。");
    } finally {
      if (replyRequest.current === controller) replyRequest.current = null;
    }
  }, [engine]);
  useLayoutEffect(() => {
    live.current++;
    void refreshPointer();
    return () => {
      live.current++;
      replyRequest.current?.abort();
      cancelRequest();
      cancelPrepared();
    };
  }, [refreshPointer, cancelRequest, cancelPrepared]);

  const isCurrent = (controller: AbortController) => request.current === controller && !controller.signal.aborted;

  async function readRemote() {
    if (restoringRef.current || pending) return;
    cancelRequest();
    cancelPrepared();
    setPreview(null);
    setBackup(null);
    setError(null);
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const value = await engine.call<unknown>(
        "sync.scope.receive.preview",
        {},
        { write: true, signal: controller.signal },
      );
      const checked = ScopeReceivePreview.safeParse(value);
      if (!isCurrent(controller)) {
        if (checked.success) dropReceive(checked.data.id);
        return;
      }
      if (!checked.success) throw new Error("invalid snapshot");
      previewRef.current = checked.data;
      setPreview(checked.data);
    } catch {
      if (isCurrent(controller)) setError("无法核对配置远端的专用资料快照。未修改本机资料。");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  async function prepareBook(bookId: string) {
    const selected = previewRef.current;
    if (
      !selected ||
      !writable ||
      pending ||
      restoringRef.current ||
      !pointerReady ||
      pointer ||
      !selected.indexPresent ||
      !selected.books.some((book) => book.id === bookId && book.hasBody)
    )
      return;
    const old = backupRef.current;
    backupRef.current = null;
    if (old) dropBackup(old.previewId);
    setBackup(null);
    setError(null);
    cancelRequest();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    try {
      const archive = ScopeReceivedLedgerArchive.parse(
        await engine.call<unknown>(
          "sync.scope.receive.book",
          { id: selected.id, bookId },
          { write: true, signal: controller.signal },
        ),
      );
      if (!isCurrent(controller)) return;
      const native = NativePreview.safeParse(
        await engine.call<unknown>("ledger.backups.preview", { base64: archive.base64 }, { signal: controller.signal }),
      );
      if (!isCurrent(controller)) {
        if (native.success) dropBackup(native.data.previewId);
        return;
      }
      if (!native.success || native.data.sourceBookId !== bookId) {
        if (native.success) dropBackup(native.data.previewId);
        throw new Error("invalid ledger backup preview");
      }
      backupRef.current = native.data;
      setBackup(native.data);
      setName((native.data.suggestedName + "（远端快照）").slice(0, 100));
    } catch {
      if (isCurrent(controller))
        setError(
          "暂时不能生成已核验的原生账本恢复包。请确认账本已启用、资料关系完整且未超单次原生恢复包容量；未创建账本。",
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  async function clearPointer(original: ScopeRestorePointer, decision: "confirmed" | "abandon") {
    const cleared = await engine.call<{ cleared: boolean; outcome: "confirmed" | "cancelled" }>(
      "sync.scope.restore.clear",
      { previewId: original.previewId, decision },
      { write: true, idempotencyKey: original.previewId },
    );
    if (
      cleared.cleared !== true ||
      !["confirmed", "cancelled"].includes(cleared.outcome) ||
      (decision === "confirmed" && cleared.outcome !== "confirmed")
    )
      throw new Error("pointer not cleared by owner");
    setPointer(null);
    setPointerReady(true);
    setStatusMissing(false);
    return cleared.outcome;
  }

  async function restore() {
    const selected = previewRef.current;
    const native = backupRef.current;
    const targetName = name.trim();
    if (
      !selected ||
      !native ||
      !writable ||
      !pointerReady ||
      pointer ||
      !targetName ||
      targetName.length > 100 ||
      restoringRef.current ||
      pending
    )
      return;
    const generation = live.current;
    restoringRef.current = true;
    setRestoring(true);
    setError(null);
    let original: ScopeRestorePointer | undefined;
    try {
      original = ScopeRestorePointer.parse(
        await engine.call<unknown>(
          "sync.scope.restore.track",
          { id: selected.id, bookId: native.sourceBookId, previewId: native.previewId },
          { write: true, idempotencyKey: native.previewId },
        ),
      );
      if (
        original.previewId !== native.previewId ||
        original.remote !== selected.remote ||
        original.ref !== selected.ref ||
        original.commit !== selected.commit ||
        original.sourceBookId !== native.sourceBookId
      )
        throw new Error("invalid original pointer");
      if (generation === live.current) setPointer(original);
      backupRef.current = null;
      if (generation === live.current) setBackup(null);
      // This is the existing Ledger owner operation, not a Versioning write.
      // Its own durable previewId/owner/revision semantics are unchanged.
      const result = NativeBook.parse(
        await engine.call<unknown>(
          "ledger.backups.confirm",
          { previewId: native.previewId, name: targetName, modules: native.modules, decisions: {} },
          { write: true, idempotencyKey: native.previewId },
        ),
      );
      if (result.id === native.sourceBookId || result.name !== targetName) throw new Error("invalid restored book");
      if (generation !== live.current) return; // reopen will read owner status using the original durable pointer
      setRestored(result);
      try {
        await clearPointer(original, "confirmed");
      } catch {
        setError("新账本已恢复，但本机原指针仍待清理；请回查同一恢复。");
      }
    } catch {
      if (generation === live.current) {
        setBackup(null);
        backupRef.current = null;
        setError("原账本恢复结果待核对，不会再次创建账本。");
        const tracked = await refreshPointer();
        if (generation === live.current && tracked === null) {
          dropBackup(native.previewId);
          setError("本次未登记原恢复指针，也未获得调用账本恢复的确认。请重新准备。");
        }
      }
    } finally {
      restoringRef.current = false;
      if (generation === live.current) setRestoring(false);
    }
  }

  async function readOwnerStatus(original: ScopeRestorePointer, active: AbortSignal) {
    const response = await engine.call<unknown>(
      "ledger.backups.status",
      { previewId: original.previewId },
      { signal: active },
    );
    const book = NativeBook.nullable().parse(response);
    if (book?.id === original.sourceBookId) throw new Error("invalid owner result");
    return book;
  }

  async function readRestoreStatus(abandon = false) {
    if (!pointer || pending || restoringRef.current || (abandon && !statusMissing)) return;
    const original = pointer;
    cancelRequest();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError(null);
    try {
      let book = await readOwnerStatus(original, controller.signal);
      if (!isCurrent(controller)) return;
      if (!book && abandon) {
        // The Ledger status waits for its own write queue before answering.
        // Explicitly cancel that original preview, then check again before
        // dropping our pointer. Never call Ledger confirm to resolve unknown.
        await engine.call("ledger.backups.cancel", { previewId: original.previewId }, { signal: controller.signal });
        if (!isCurrent(controller)) return;
        book = await readOwnerStatus(original, controller.signal);
        if (!isCurrent(controller)) return;
      }
      if (book) {
        setRestored(book);
        await clearPointer(original, "confirmed");
      } else if (abandon) {
        const outcome = await clearPointer(original, "abandon");
        if (outcome === "confirmed") {
          const currentBook = await readOwnerStatus(original, controller.signal);
          if (!isCurrent(controller)) return;
          if (currentBook) setRestored(currentBook);
          else setError("Ledger owner 已确认曾恢复原预览，但当前账本不可读取。不会再次恢复。");
        } else setError("Ledger owner 已取消原预览并核实尚无已提交新账本。");
      } else {
        setStatusMissing(true);
        setError("账本 owner 尚无已提交恢复回执。可稍后再查，或明确放弃并再次核对原预览。");
      }
    } catch {
      if (isCurrent(controller)) setError("暂时无法核对原恢复，保留指针且不再次提交。");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return (
    <section data-testid="sync-scope-receive" aria-label="显式收取资料" className="hu-sync-scope-draft">
      <h2>显式收取资料</h2>
      <p>
        只有点击读取才访问配置远端的专用资料 ref；不会默认下载或改普通 Git
        工作区。账本恢复只会创建新的账本，不覆盖已有账本。
      </p>
      <div className="hu-row">
        <Button
          data-testid="sync-scope-receive-preview"
          disabled={pending || restoring}
          onClick={() => void readRemote()}
        >
          读取远端资料快照
        </Button>
        <Button data-testid="sync-scope-receive-back" disabled={restoring} variant="ghost" onClick={onBack}>
          返回显式发送
        </Button>
        <Button data-testid="sync-scope-receive-close" disabled={restoring} variant="ghost" onClick={onClose}>
          关闭并恢复原默认范围
        </Button>
      </div>
      {!pointerReady ? (
        <Button data-testid="sync-scope-restore-refresh" disabled={restoring} onClick={() => void refreshPointer()}>
          核对本机原恢复指针
        </Button>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {pointer ? (
        <div data-testid="sync-scope-restore-original" role="status">
          <p>
            原恢复预览 <code>{pointer.previewId}</code> · 来源 <code>{pointer.ref}</code> ·{" "}
            <code>{pointer.commit}</code>
          </p>
          <p>回查原账本 owner 的结果之前不会准备或再次提交新恢复。</p>
          <Button
            data-testid="sync-scope-restore-status"
            disabled={pending || restoring}
            onClick={() => void readRestoreStatus()}
          >
            回查原账本恢复
          </Button>
          {statusMissing ? (
            <Button
              data-testid="sync-scope-restore-abandon"
              variant="ghost"
              disabled={pending || restoring}
              onClick={() => void readRestoreStatus(true)}
            >
              放弃尚未提交的原预览并再次核对
            </Button>
          ) : null}
        </div>
      ) : null}
      {restored ? (
        <p role="status" data-testid="sync-scope-restore-done">
          已在本机创建新账本「{restored.name}」。已有账本保留。
        </p>
      ) : null}
      {preview ? (
        <div data-testid="sync-scope-receive-result">
          <p>
            远端 <code>{preview.remote}</code> · 专用 ref <code>{preview.ref}</code> · 快照{" "}
            <code>{preview.commit}</code>
          </p>
          <ul>
            {preview.files.map((file) => (
              <li key={file.path}>
                <code>{file.path}</code> · {file.size} 字节 ·{" "}
                <code title={file.sha256}>{file.sha256.slice(0, 12)}</code>
              </li>
            ))}
          </ul>
          <h3>收到的账本</h3>
          {preview.books.map((book) => (
            <div key={book.id} data-testid="sync-scope-received-book">
              <code>{book.id}</code> · {book.hasBody ? "有正文" : "仅独立凭证"} · {book.attachments} 个凭证
              <Button
                data-testid="sync-scope-receive-book"
                disabled={
                  !writable ||
                  pending ||
                  restoring ||
                  !pointerReady ||
                  !!pointer ||
                  !preview.indexPresent ||
                  !book.hasBody
                }
                onClick={() => void prepareBook(book.id)}
              >
                核对恢复为新账本
              </Button>
              {!preview.indexPresent || !book.hasBody ? (
                <p>未同时收到索引和正文，孤立凭证不能自动关联或恢复。</p>
              ) : null}
            </div>
          ))}
          <h3>MCP 可移植声明</h3>
          <ul data-testid="sync-scope-received-mcp">
            {preview.portableSources.map(({ namespace, transport }) => (
              <li key={namespace}>
                <code>{namespace}</code> · {transport} · 本机需要重新配置与授权
              </li>
            ))}
          </ul>
          <p>
            本机现有 MCP 配置和授权不改变。请在本机 MCP
            设置中重新填写来源并授权；不会生成、导入或执行原设备命令、地址、密钥或工具授权。
          </p>
        </div>
      ) : null}
      {backup ? (
        <div data-testid="sync-scope-native-preview">
          <h3>原生账本恢复预览</h3>
          <p>
            {backup.counts.accounts} 个账户 · {backup.counts.records} 条流水 · {backup.counts.attachments} 份凭证
          </p>
          {backup.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          <label>
            新账本名称
            <input
              data-testid="sync-scope-restore-name"
              maxLength={100}
              value={name}
              disabled={restoring}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <p>只有以下明确确认会调用账本原有恢复能力；已存在账本不会被覆盖。</p>
          <Button
            data-testid="sync-scope-restore-confirm"
            disabled={!writable || !pointerReady || !!pointer || restoring || pending || !name.trim()}
            onClick={() => void restore()}
          >
            确认恢复到新账本
          </Button>
          <Button
            data-testid="sync-scope-restore-cancel"
            disabled={restoring}
            variant="ghost"
            onClick={() => {
              const old = backupRef.current;
              backupRef.current = null;
              if (old) dropBackup(old.previewId);
              setBackup(null);
            }}
          >
            取消账本恢复
          </Button>
        </div>
      ) : null}
    </section>
  );
}
