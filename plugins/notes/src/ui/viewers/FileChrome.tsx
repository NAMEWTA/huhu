import { ContentButton } from "@huhu/ui/controls";
import { Button, CopyFeedbackButton, FileIcon, useWorkbenchFeedback } from "@huhu/ui";
import { host } from "@huhu/workbench";
import { ExternalLink, FolderSearch } from "lucide-react";
import { createContext, useContext, type ReactNode } from "react";
import { v } from "./strings.js";

/** 各查看器和图片目录把同一个详情入口放进自己的标题行。 */
export const FileInspector = createContext<ReactNode>(null);

export function FileToolbar({ path, children }: { path: string; children?: ReactNode }) {
  const inspector = useContext(FileInspector);
  const name = path.split("/").at(-1) ?? path;
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : v.rootDir;
  return (
    <div className="notes-document-toolbar notes-file-toolbar" data-testid="file-toolbar">
      <div className="notes-file-path">
        <span className="notes-breadcrumb" title={folder}>
          {folder}
        </span>
        <FileIcon name={name} />
        <span className="notes-filename" title={path}>
          {name}
        </span>
      </div>
      {children}
      {inspector}
      <FileOpenExternal key={path} path={path} />
    </div>
  );
}

export function FileOpenExternal({ path, reveal = false }: { path: string; reveal?: boolean }) {
  const feedback = useWorkbenchFeedback();
  const open = host()?.openVaultFile;
  if (!open) return null;
  const openExternally = async () => {
    try {
      const result = await (reveal ? open(path, true) : open(path));
      if (result === "opened") feedback(v.openedExternal);
      else if (result === "revealed") feedback(v.revealed, "info");
      else feedback(result === "missing" ? v.missing : v.cannotOpen, "error");
    } catch {
      feedback(v.cannotOpen, "error");
    }
  };
  const label = reveal ? v.revealFile : v.openExternal;
  return (
    <Button
      icon={reveal ? FolderSearch : ExternalLink}
      title={label}
      aria-label={label}
      data-testid="file-open-external"
      onClick={() => void openExternally()}
    >
      <span className="notes-file-action-label">{label}</span>
    </Button>
  );
}

/** Only chooses the label and request kind. The desktop host independently authorizes the actual path and operation. */
const hostOpenExtensions = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "txt",
  "csv",
  "json",
  "yaml",
  "yml",
  "docx",
  "xlsx",
  "pptx",
  "doc",
  "xls",
  "ppt",
  "odt",
  "ods",
  "odp",
  "rtf",
  "mp3",
  "mp4",
  "mov",
  "wav",
  "zip",
]);

/** The explicit primary action for a visual/metadata-only viewer; Web never offers a native action. */
export function ViewerPrimaryFileAction({ path }: { path: string }) {
  const name = path.split("/").at(-1) ?? path;
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "";
  return host()?.openVaultFile ? (
    <FileOpenExternal path={path} reveal={!hostOpenExtensions.has(ext)} />
  ) : (
    <CopyFeedbackButton label={v.copyRelative} text={v.copyRelative} value={path} />
  );
}

export function FileRevealVault() {
  if (!host()?.revealVault) return null;
  return (
    <ContentButton
      variant="link"
      title={v.showVault}
      aria-label={v.showVault}
      onClick={() => void host()?.revealVault()}
    >
      <FolderSearch size={12} aria-hidden /> <span className="notes-file-action-label">{v.showVault}</span>
    </ContentButton>
  );
}
