import { withViewStyles } from "@huhu/ui/view-styles";
import { styledViews } from "./styled-views";

const unavailable = "视频和 PDF 样式暂不可用。";
// Both views must share the same pending request and repair the same failed link.
const shared = withViewStyles(() => import("./media-node-styles"), unavailable);

export const mediaNodeView = styledViews(shared, unavailable);
