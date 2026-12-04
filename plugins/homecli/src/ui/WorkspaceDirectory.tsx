import { CopyFeedbackButton } from "@huhu/ui";
import { host } from "@huhu/workbench";

export function WorkspaceDirectory({ directory, scope }: { directory: string; scope: string }) {
  const pathWithoutTrailingSeparators = directory.replace(/[\\/]+$/, "");
  const lastSeparator = Math.max(pathWithoutTrailingSeparators.lastIndexOf("/"), pathWithoutTrailingSeparators.lastIndexOf("\\"));
  const prefix = directory.slice(0, lastSeparator + 1);
  const tail = directory.slice(lastSeparator + 1);
  return (
    <div className="homecli-current-directory" data-testid="homecli-current-directory">
      <code title={directory} aria-label={`当前工作目录 ${directory}`}>
        <span className="homecli-directory-prefix">{prefix}</span>
        <span className="homecli-directory-tail">{tail}</span>
      </code>
      <CopyFeedbackButton
        key={JSON.stringify([scope, directory])}
        className="homecli-directory-copy"
        label="复制工作目录"
        errorMessage="剪贴板写入失败，可重试"
        onCopy={async () => {
          const desktop = host();
          if (desktop?.copyText) await desktop.copyText(directory);
          else await navigator.clipboard.writeText(directory);
        }}
      />
    </div>
  );
}
