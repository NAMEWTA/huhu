import { Button } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  DEFAULT_SYNC_SCOPE,
  SyncScopePreviewSchema,
  type SyncScopePreview,
  type SyncScopeSelection,
} from "../../shared/sync-scope.js";

const options = [
  ["includeLedgerRecords", "账本正文"],
  ["includeLedgerAttachments", "账本附件原件"],
  ["includeMcpPortable", "MCP 可移植声明（仅命名空间和传输类型）"],
] as const satisfies readonly (readonly [keyof SyncScopeSelection, string])[];

export function SyncScopeDraft({ revision, onCancel }: { revision: string | undefined; onCancel(): void }) {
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
  useLayoutEffect(() => () => cancelRequest(), [cancelRequest, engine, revision]);

  function change(key: keyof SyncScopeSelection, value: boolean) {
    cancelRequest();
    setPending(false);
    setPreview(null);
    setError(null);
    setSelection((current) => ({ ...current, [key]: value }));
  }
  async function inspect() {
    cancelRequest();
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

  return (
    <section className="hu-sync-scope-draft" data-testid="sync-scope-draft" aria-label="显式同步范围">
      <h2>显式同步范围预览</h2>
      <p>这些勾选仅用于本次本地预览，不保存设置、不发送数据。</p>
      <fieldset>
        <legend>候选扩展范围（默认均不纳入）</legend>
        {options.map(([key, label]) => (
          <label key={key}>
            <input type="checkbox" checked={selection[key]} onChange={(event) => change(key, event.target.checked)} />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="hu-row">
        <Button loading={pending} disabled={pending} data-testid="sync-scope-inspect" onClick={() => void inspect()}>
          预览已选范围
        </Button>
        <Button
          variant="ghost"
          data-testid="sync-scope-cancel"
          onClick={() => {
            cancelRequest();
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
            新增范围尚未接入可核验的确认发送步骤，当前不可发送；取消后仍可使用原默认同步。取消不会撤回既有远端 Git
            历史。
          </p>
        </div>
      ) : null}
    </section>
  );
}
