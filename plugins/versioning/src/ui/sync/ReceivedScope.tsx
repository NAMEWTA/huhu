import { Button } from "@huhu/ui";
import type { ScopeReceivePreview } from "../../shared/sync-scope-receive.js";
import type { ScopeRestorePointer } from "../../shared/sync-scope-restore-pointer.js";

export function ReceivedScope({
  preview,
  writable,
  pending,
  restoring,
  pointer,
  pointerReady,
  statusMissing,
  readRestoreStatus,
  prepareBook,
  restored,
}: {
  preview: ScopeReceivePreview | null;
  writable: boolean;
  pending: boolean;
  restoring: boolean;
  pointer: ScopeRestorePointer | null;
  pointerReady: boolean;
  statusMissing: boolean;
  readRestoreStatus(abandon?: boolean): Promise<void>;
  prepareBook(bookId: string): Promise<void>;
  restored: { name: string } | null;
}) {
  return (
    <>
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
    </>
  );
}
