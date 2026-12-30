import { withViewStyles } from "@huhu/ui/view-styles";
import { styledViews } from "./styled-views";

const unavailable = "代码编辑器样式暂不可用。";
const shared = withViewStyles(() => import("./codemirror-styles"), unavailable);

export function codeMirrorViews(loadInputStyles?: () => Promise<unknown>) {
  return styledViews(shared, unavailable, loadInputStyles);
}

export const codeMirrorView = codeMirrorViews();
