import { Button } from "@huhu/ui";
import type { browserDownloads } from "./client-file-download.js";

const byteCount = new Intl.NumberFormat("zh-CN");

type Downloads = ReturnType<typeof browserDownloads>;

export function BrowserDownloadList({
  currentDownloads,
  downloads,
}: {
  currentDownloads: ReturnType<Downloads["snapshot"]>;
  downloads: Downloads;
}) {
  return (
    <ul className="ssh-transfer-list" aria-label="浏览器文件下载">
      {currentDownloads.map(({ id, name, bytes, size, state, error }) => (
        <li key={id} className="hu-stack">
          <strong>{name}</strong>
          {(state === "downloading" || state === "saving" || state === "cancelling") && (
            <progress
              aria-label={`${name} 下载进度`}
              max={Math.max(1, size)}
              value={size === 0 && state === "saving" ? 1 : bytes}
            />
          )}
          {state === "downloading" && (
            <span>
              {byteCount.format(bytes)} / {byteCount.format(size)} B
            </span>
          )}
          {state === "selecting" && <span role="status">等待选择保存位置</span>}
          {state === "preparing" && <span role="status">正在准备浏览器下载</span>}
          {state === "saving" && <span role="status">正在保存到浏览器客户端</span>}
          {state === "cancelling" && <span role="status">正在取消下载</span>}
          {state === "done" && <span role="status">已保存文件</span>}
          {state === "submitted" && <span role="status">已提交浏览器下载，可在下载列表查看进度</span>}
          {state === "cancelled" && <span role="status">已取消下载</span>}
          {state === "failed" && <span role="alert">{error}</span>}
          {(state === "selecting" || state === "preparing" || state === "downloading") && (
            <Button onClick={() => downloads.cancel(id)} aria-label={`取消下载 ${name}`}>
              取消下载
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
