import { Button, EmptyState } from "@huhu/ui";
import { FolderOpen, Link2 } from "lucide-react";

export function ParkedWorkspaceNotice({ count, onOpen, disabled }: { count?: number; onOpen?(): void; disabled?: boolean }) {
  return (
    <div className="homecli-parked-notice">
      <EmptyState
        icon={FolderOpen}
        title="视图已收起"
        hint={count ? `这里有 ${count} 个活跃会话，可重新接入原进程。` : "这个 Space 的标签已收起，进程仍在运行。"}
        action={
          onOpen && (
            <Button icon={Link2} variant="ghost" controlSize="compact" disabled={disabled} onClick={onOpen}>
              打开原终端
            </Button>
          )
        }
      />
    </div>
  );
}
