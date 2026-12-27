import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, FileIcon } from "@huhu/ui";
import { useWorkbenchTimeZone } from "@huhu/workbench";
import { useContext } from "react";
import { humanSize, limitLabel, type UnknownReason } from "./dispatch.js";
import { FileInspector, ViewerPrimaryFileAction } from "./FileChrome.js";
import { v } from "./strings.js";
import "./viewers.css";

/** 未知 / 超限 / 二进制：只有元信息与适用操作，不伪装成功渲染。 */
export function UnknownView({
  path,
  size,
  mtimeMs,
  reason,
  ext,
  onRetryImage,
}: {
  path: string;
  size: number;
  mtimeMs: number;
  reason: UnknownReason;
  ext: string;
  onRetryImage?: (() => void) | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const inspector = useContext(FileInspector);
  const name = path.split("/").at(-1) ?? path;
  return (
    <section className="hu-empty-state notes-unknown-file" data-testid="file-unknown">
      <FileIcon name={name} size={36} />
      <h3>{name}</h3>
      <dl className="notes-property-grid">
        <dt>{v.type}</dt>
        <dd>{ext ? v.fileKind(ext) : v.noExt}</dd>
        <dt>{v.size}</dt>
        <dd data-testid="file-size">{humanSize(size)}</dd>
        <dt>{v.modified}</dt>
        <dd>{formatVaultInstant(mtimeMs, zone)}</dd>
        <dt>{v.location}</dt>
        <dd>{path}</dd>
      </dl>
      <p className="hu-hint-text">{reason === "too-large" ? v.metadataOnlyLarge(limitLabel(ext)) : v.metadataOnly}</p>
      <div className="notes-unknown-file-actions">
        {onRetryImage && <Button onClick={onRetryImage}>{v.retryImage}</Button>}
        <ViewerPrimaryFileAction key={path} path={path} />
        {inspector}
      </div>
    </section>
  );
}
