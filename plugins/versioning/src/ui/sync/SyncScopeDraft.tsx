import { Button } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  DEFAULT_SYNC_SCOPE,
  SyncScopePreviewSchema,
  type SyncScopePreview,
  type SyncScopeSelection,
} from "../../shared/sync-scope.js";
import { ScopeSendConfirmation, ScopeSendReceipt } from "../../shared/sync-scope-confirmation.js";
import { SyncScopeReceive } from "./SyncScopeReceive.js";

const options = [
  ["includeLedgerRecords", "账本正文"],
  ["includeLedgerAttachments", "账本附件原件"],
  ["includeMcpPortable", "MCP 可移植声明（仅命名空间和传输类型）"],
] as const satisfies readonly (readonly [keyof SyncScopeSelection, string])[];

export function SyncScopeDraft({
  revision,
  writable,
  onCancel,
}: {
  revision: string | undefined;
  writable: boolean;
  onCancel(): void;
}) {
  const engine = useEngine();
  const [selection, setSelection] = useState<SyncScopeSelection>({ ...DEFAULT_SYNC_SCOPE });
  const [preview, setPreview] = useState<SyncScopePreview | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const cancelRequest = useCallback(() => {
    request.current?.abort();
    request.current = null;
  }, []);
  const [confirmation, setConfirmation] = useState<ScopeSendConfirmation | null>(null);
  const confirmationRef = useRef<ScopeSendConfirmation | null>(null);
  const [receipt, setReceipt] = useState<ScopeSendReceipt | null>(null);
  const [receiptReady, setReceiptReady] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const receiptRequest = useRef<AbortController | null>(null);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const generation = useRef(0);
  const dropApproval = useCallback(
    (id: string) => {
      void engine.call("sync.scope.cancel", { id }).catch(() => undefined);
    },
    [engine],
  );
  const cancelApproval = useCallback(() => {
    const approved = confirmationRef.current;
    confirmationRef.current = null;
    if (approved) dropApproval(approved.id);
  }, [dropApproval]);
  const refreshReceipt = useCallback(async () => {
    const current = generation.current;
    receiptRequest.current?.abort();
    const controller = new AbortController();
    receiptRequest.current = controller;
    setReceiptReady(false);
    try {
      const response = await engine.call<unknown>("sync.scope.receipt", {}, { signal: controller.signal });
      if (generation.current !== current || controller.signal.aborted) return;
      const checked = ScopeSendReceipt.nullable().safeParse(response);
      if (!checked.success) throw new Error("invalid receipt");
      setReceipt(checked.data);
      setReceiptReady(true);
      return checked.data;
    } catch {
      if (generation.current === current && !controller.signal.aborted)
        setError("暂时无法核验本机发送回执，当前不可再发送。");
    } finally {
      if (receiptRequest.current === controller) receiptRequest.current = null;
    }
  }, [engine]);
  useLayoutEffect(() => {
    generation.current++;
    void refreshReceipt();
    return () => {
      generation.current++;
      receiptRequest.current?.abort();
      cancelRequest();
      cancelApproval();
    };
  }, [cancelRequest, cancelApproval, refreshReceipt, revision]);

  function change(key: keyof SyncScopeSelection, value: boolean) {
    if (sendingRef.current) return;
    cancelRequest();
    cancelApproval();
    setConfirmation(null);
    setPending(false);
    setPreview(null);
    setError(null);
    setSelection((current) => ({ ...current, [key]: value }));
  }
  async function inspect() {
    if (sendingRef.current) return;
    cancelRequest();
    cancelApproval();
    setConfirmation(null);
    const controller = new AbortController();
    request.current = controller;
    const draft = { ...selection };
    setPending(true);
    setPreview(null);
    setError(null);
    try {
      // This is a local read capability. Do not invoke useCall (which requests
      // write and invalidates the whole Vault) or any network/write capability.
      const result = await engine.call<unknown>("sync.scope.preview", draft, { signal: controller.signal });
      if (request.current !== controller || controller.signal.aborted) return;
      const checked = SyncScopePreviewSchema.safeParse(result);
      if (
        !checked.success ||
        (revision && checked.data.revision !== revision) ||
        options.some(([key]) => checked.data.selection[key] !== draft[key])
      ) {
        setError("同步范围或配置已经变化，请重新预览。");
      } else setPreview(checked.data);
    } catch {
      if (request.current === controller && !controller.signal.aborted)
        setError("暂时无法核对所选同步范围，未执行任何同步。");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  const canPrepare = Boolean(
    writable &&
    receiptReady &&
    receipt?.phase !== "unknown" &&
    !sending &&
    !pending &&
    !confirmation &&
    preview?.destination.status === "matched" &&
    preview.planned.some(({ category }) => category !== "default"),
  );

  async function prepare() {
    if (!canPrepare || !preview) return;
    cancelRequest();
    cancelApproval();
    const controller = new AbortController();
    request.current = controller;
    const draft = preview;
    const current = generation.current;
    setPending(true);
    setError(null);
    try {
      // An explicit separate request to read only the existing dedicated ref.
      const response = await engine.call<unknown>("sync.scope.prepare", draft, {
        write: true,
        signal: controller.signal,
      });
      const checked = ScopeSendConfirmation.safeParse(response);
      if (generation.current !== current || request.current !== controller || controller.signal.aborted) {
        if (checked.success) dropApproval(checked.data.id);
        return;
      }
      if (
        !checked.success ||
        checked.data.revision !== draft.revision ||
        checked.data.remote !== draft.destination.remote ||
        checked.data.ordinaryBranch !== draft.destination.branch ||
        JSON.stringify(checked.data.sourceRevisions) !== JSON.stringify(draft.sourceRevisions) ||
        options.some(([key]) => checked.data.selection[key] !== draft.selection[key]) ||
        JSON.stringify(checked.data.planned) !==
          JSON.stringify(draft.planned.filter(({ category }) => category !== "default"))
      ) {
        if (checked.success) dropApproval(checked.data.id);
        setError("远端或所选资料已变化，请重新预览。");
        return;
      }
      confirmationRef.current = checked.data;
      setConfirmation(checked.data);
    } catch {
      if (request.current === controller && !controller.signal.aborted)
        setError("无法核对专用资料 ref 的旧版本，尚未发送任何资料。");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  async function send() {
    const approved = confirmationRef.current;
    if (!approved || sendingRef.current || !writable || !receiptReady || receipt?.phase === "unknown") return;
    const current = generation.current;
    confirmationRef.current = null; // consume once, never retry on lost response
    sendingRef.current = true;
    setSending(true);
    setConfirmation(null);
    setPreview(null);
    setReceiptReady(false);
    setError(null);
    try {
      // The accepted operation may finish while this view is parked.
      // The durable original receipt is looked up on the next open.
      const result = await engine.call<unknown>(
        "sync.scope.send",
        { id: approved.id },
        { write: true, idempotencyKey: approved.id },
      );
      if (generation.current !== current) return;
      const checked = ScopeSendReceipt.safeParse(result);
      if (
        !checked.success ||
        checked.data.id !== approved.id ||
        checked.data.remote !== approved.remote ||
        checked.data.ref !== approved.ref ||
        checked.data.previous !== approved.previous ||
        checked.data.files !== approved.planned.length ||
        options.some(([key]) => checked.data.selection[key] !== approved.selection[key])
      )
        throw new Error("invalid original receipt");
      setReceipt(checked.data);
      setReceiptReady(true);
      setSelection({ ...DEFAULT_SYNC_SCOPE });
    } catch {
      if (generation.current === current) {
        setError("发送回执未返回，正在核对原操作，不会再次发送。");
        const original = await refreshReceipt();
        if (generation.current === current && original !== undefined) {
          setSelection({ ...DEFAULT_SYNC_SCOPE });
          setError(original?.id === approved.id ? null : "本次没有可核对的已受理回执，请重新预览；不会重发原操作。");
        }
      }
    } finally {
      sendingRef.current = false;
      if (generation.current === current) setSending(false);
    }
  }

  async function readBack() {
    if (!receipt || receipt.phase !== "unknown" || sendingRef.current || pending) return;
    const original = receipt;
    const controller = new AbortController();
    cancelRequest();
    request.current = controller;
    setPending(true);
    setError(null);
    try {
      const result = await engine.call<unknown>("sync.scope.readback", {}, { write: true, signal: controller.signal });
      if (request.current !== controller || controller.signal.aborted) return;
      const checked = ScopeSendReceipt.safeParse(result);
      if (
        !checked.success ||
        checked.data.id !== original.id ||
        checked.data.candidate !== original.candidate ||
        checked.data.ref !== original.ref ||
        checked.data.remote !== original.remote
      )
        throw new Error("invalid original receipt");
      setReceipt(checked.data);
    } catch {
      if (request.current === controller && !controller.signal.aborted)
        setError("暂时无法回查原候选，保持未知；不会再次发送。");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  if (receiveOpen)
    return <SyncScopeReceive writable={writable} onBack={() => setReceiveOpen(false)} onClose={onCancel} />;

  return (
    <section className="hu-sync-scope-draft" data-testid="sync-scope-draft" aria-label="显式同步范围">
      <h2>显式同步范围预览</h2>
      <p>这些勾选仅用于本次显式资料范围，不保存默认设置。先本地预览，再单独核对远端，最终确认前绝不发送资料。</p>
      {receipt ? (
        <div data-testid="sync-scope-receipt" role="status">
          <p>
            {receipt.phase === "confirmed"
              ? "远端已回读并确认显式资料快照。"
              : receipt.phase === "not-sent"
                ? "本次在发送前拒绝，未尝试写入远端。"
                : "显式快照发送结果尚未确认，不会再次发送。目标服务也可能不支持专用 ref；不会退到普通分支。"}
          </p>
          <p>
            目标远端：<code>{receipt.remote}</code> · <code>{receipt.ref}</code>
          </p>
          <p>
            原候选：<code>{receipt.candidate}</code> · {receipt.files} 个选择资料项
          </p>
          {receipt.phase === "unknown" ? (
            <Button data-testid="sync-scope-readback" disabled={pending || sending} onClick={() => void readBack()}>
              回查原候选（不发送）
            </Button>
          ) : null}
        </div>
      ) : null}
      {sending ? <p role="status">已确认发送，正在核对专用远端结果；不会重复发出。</p> : null}
      {!receiptReady && !sending ? (
        <Button data-testid="sync-scope-refresh-receipt" onClick={() => void refreshReceipt()}>
          核对本机原回执（当前不可发送）
        </Button>
      ) : null}
      <Button
        data-testid="sync-scope-receive-open"
        disabled={sending || pending || !!confirmation}
        onClick={() => {
          cancelRequest();
          cancelApproval();
          setConfirmation(null);
          setPreview(null);
          setSelection({ ...DEFAULT_SYNC_SCOPE });
          setReceiveOpen(true);
        }}
      >
        收取已明确发送的资料
      </Button>

      <fieldset>
        <legend>候选扩展范围（默认均不纳入）</legend>
        {options.map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              disabled={sending}
              checked={selection[key]}
              onChange={(event) => change(key, event.target.checked)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="hu-row">
        <Button
          loading={pending}
          disabled={pending || sending}
          data-testid="sync-scope-inspect"
          onClick={() => void inspect()}
        >
          预览已选范围
        </Button>
        <Button
          variant="ghost"
          data-testid="sync-scope-cancel"
          disabled={sending}
          onClick={() => {
            cancelRequest();
            cancelApproval();
            onCancel();
          }}
        >
          取消并恢复原范围
        </Button>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {preview ? (
        <div data-testid="sync-scope-result">
          <p>
            目标远端：<code>{preview.destination.remote}</code> · 分支 {preview.destination.branch}
          </p>
          <p role="status">
            {preview.destination.status === "matched"
              ? "已核对当前 Git 推送地址。"
              : preview.destination.status === "not-bound"
                ? "Git 尚未绑定该地址；当前不能核实推送目标。"
                : "实际 Git 推送地址与配置不符；当前不能核实推送目标。"}
          </p>
          {preview.sourceRevisions.ledger ? (
            <p>
              账本快照 <code title={preview.sourceRevisions.ledger}>{preview.sourceRevisions.ledger.slice(0, 12)}</code>
            </p>
          ) : null}
          {preview.sourceRevisions.mcp ? (
            <p>
              MCP 声明快照 <code title={preview.sourceRevisions.mcp}>{preview.sourceRevisions.mcp.slice(0, 12)}</code>
            </p>
          ) : null}
          <h3>候选纳入 {preview.planned.length} 项（未发送）</h3>
          <p>原默认项仅供比较，不随专用资料 ref 发送。</p>
          <ul data-testid="sync-scope-planned">
            {preview.planned.map(({ path, detail, category }) => (
              <li key={path} data-category={category}>
                <code>{path}</code> · {detail}
              </li>
            ))}
          </ul>
          <h3>跳过 {preview.skipped.length} 项</h3>
          <ul data-testid="sync-scope-skipped">
            {preview.skipped.map(({ path, reason }) => (
              <li key={path}>
                <code>{path}</code> · {reason}
              </li>
            ))}
          </ul>
          {preview.notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
          <p role="status">
            本地草稿尚未确认专用远端与旧快照，当前不可发送；取消后仍可使用原默认同步。取消不会撤回既有远端 Git 历史。
          </p>
          <Button data-testid="sync-scope-prepare" disabled={!canPrepare} onClick={() => void prepare()}>
            核对专用远端及旧版本
          </Button>
        </div>
      ) : null}
      {confirmation ? (
        <div data-testid="sync-scope-confirmation">
          <h3>最终核对：显式资料快照</h3>
          <p>
            普通分支：<code>{confirmation.ordinaryBranch}</code>（不会推送此分支）
          </p>
          <p>
            目标远端：<code>{confirmation.remote}</code> · 专用 ref：<code>{confirmation.ref}</code>
          </p>
          <p>
            已核对旧版本：<code>{confirmation.previous ?? "尚未存在"}</code>
          </p>
          <ul data-testid="sync-scope-confirmed-paths">
            {confirmation.planned.map(({ path, detail, category }) => (
              <li key={path} data-category={category}>
                <code>{path}</code> · {detail}
              </li>
            ))}
            <li>
              <code>{confirmation.manifestPath}</code> · 本次快照的选择与完整性清单
            </li>
          </ul>
          <p>
            原默认同步范围和普通 Git 暂存区均不随此次发送。专用 ref 不是远端访问控制；远端现有权限决定谁能读取。
            取消、后续删除或取消勾选不能撤回已发送的历史和其他副本。本机的 MCP
            命令、秘密和授权不随声明发送，换机需要重新授权。
            可另行显式收取快照并恢复为新账本；孤立凭证自动关联尚未接入，MCP须在本机重新配置授权。
          </p>
          <Button
            data-testid="sync-scope-confirm-send"
            type="button"
            disabled={!writable || sending || !receiptReady || receipt?.phase === "unknown"}
            onClick={() => void send()}
          >
            确认发送上述资料到专用 ref
          </Button>
        </div>
      ) : null}
    </section>
  );
}
