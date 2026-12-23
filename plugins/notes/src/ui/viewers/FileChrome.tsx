import { ContentButton } from "@huhu/ui/controls";
import { Button, FileIcon, useWorkbenchFeedback } from "@huhu/ui";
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

export function FileOpenExternal({ path }: { path: string }) {
  const feedback = useWorkbenchFeedback();
  const open = host()?.openVaultFile;
  if (!open) return null;
  const openExternally = async () => {
    try {
      const result = await open(path);
      if (result === "opened") feedback(v.openedExternal);
      else if (result === "revealed") feedback(v.revealed, "info");
      else feedback(result === "missing" ? v.missing : v.cannotOpen, "error");
    } catch {
      feedback(v.cannotOpen, "error");
    }
  };
  return (
    <Button
      icon={ExternalLink}
      title={v.openExternal}
      aria-label={v.openExternal}
      data-testid="file-open-external"
      onClick={() => void openExternally()}
    >
      <span className="notes-file-action-label">{v.openExternal}</span>
    </Button>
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
