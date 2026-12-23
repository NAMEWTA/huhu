import { type DialogPresentation, Dialog } from "@huhu/ui";
import type { FileSession } from "../shared/files.js";
import { SudoFiles } from "./SudoFiles.js";

/** 文件后端与权限弹层：浏览与队列传输走原 SFTP，提权文件会话在此按需开启。 */
export function FileBackendDialog({
  presentation,
  session,
  onClose,
}: { session: FileSession; onClose(): void } & { presentation?: DialogPresentation }) {
  return (
    <Dialog {...(presentation ?? { open: true })} wide title="文件后端与权限" onClose={onClose}>
      <p>浏览、编辑和队列传输需要原 SSH 连接提供 SFTP。文件操作沿用当前 SSH 账户权限。</p>
      <SudoFiles session={session} />
    </Dialog>
  );
}
