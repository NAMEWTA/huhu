import type { ReactElement } from "react";
import type { HostRoutes } from "./rich";

export interface CommentsPanelHostProps {
  docName: string;
  commentScope?: string;
  routes: HostRoutes;
  openExternal?(url: string): Promise<void>;
  locale?: string | null;
  readOnly?: boolean;
  /** 只读时显示在面板底部的原因 */
  readOnlyReason?: string;
}
export function CommentsPanelHost(props: CommentsPanelHostProps): ReactElement;
