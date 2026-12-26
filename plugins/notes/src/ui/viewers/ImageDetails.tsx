import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button } from "@huhu/ui";
import { splitDocument } from "@huhu/vault/markdown";
import { useWorkbenchTimeZone, useCapability } from "@huhu/workbench";
import { FolderOpen } from "lucide-react";
import { humanSize } from "./dispatch.js";
import { FileRevealVault, ViewerPrimaryFileAction } from "./FileChrome.js";
import { v } from "./strings.js";

export function ImageDetails({
  path,
  name,
  dir,
  size,
  mtimeMs,
  dimensions,
  allowRelated = true,
  onOpenFile,
}: {
  path: string;
  name: string;
  dir: string;
  size: number;
  mtimeMs: number;
  dimensions: { width: number; height: number } | undefined;
  allowRelated?: boolean;
  onOpenFile: ((path: string) => void) | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const backlinks = useCapability<{ path: string; title: string }[]>(
    "notes.backlinks",
    { path },
    { enabled: allowRelated },
  );
  const links = allowRelated ? (backlinks.data ?? []) : [];
  const reference = links[0]?.path;
  const note = useCapability<{ text: string }>("notes.read", { path: reference }, { enabled: reference !== undefined });
  const summary =
    note.data &&
    splitDocument(note.data.text)
      .body.split(/\r?\n\r?\n/)
      .map((paragraph) => paragraph.trim())
      .find((paragraph) => /^[\p{L}\p{N}]/u.test(paragraph));
  const number = new Intl.NumberFormat("zh-CN");
  return (
    <>
      <div className="notes-image-crumb" data-with-description={summary ? "" : undefined}>
        <FolderOpen size={15} aria-hidden /> <span>知识库{dir ? ` / ${dir.split("/").join(" / ")}` : ""}</span>
      </div>
      {summary ? (
        <section>
          <h2>{v.imageDescription}</h2>
          <p>{summary}</p>
        </section>
      ) : null}
      <section>
        <dl className="notes-image-metadata">
          <dt>{v.fileName}</dt>
          <dd>{name}</dd>
          {dimensions?.width && dimensions.height ? (
            <>
              <dt>{v.dimensions}</dt>
              <dd>
                {number.format(dimensions.width)} × {number.format(dimensions.height)} px
              </dd>
            </>
          ) : null}
          <dt>{v.fileBytes}</dt>
          <dd>{humanSize(size)}</dd>
          <dt>{v.location}</dt>
          <dd>{path}</dd>
          <dt>{v.modified}</dt>
          <dd>{formatVaultInstant(mtimeMs, zone)}</dd>
        </dl>
      </section>
      {links.length > 0 ? (
        <section>
          <h2>{v.imageRelated}</h2>
          <ul className="notes-image-references">
            {links.map((link) => (
              <li key={link.path}>
                {onOpenFile ? (
                  <Button variant="ghost" onClick={() => onOpenFile(link.path)}>
                    {link.title}
                  </Button>
                ) : (
                  link.title
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="notes-image-file-actions">
        <ViewerPrimaryFileAction key={path} path={path} />
        <FileRevealVault />
      </div>
    </>
  );
}
