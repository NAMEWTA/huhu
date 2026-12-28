import { withViewStyles } from "@huhu/ui/view-styles";

const unavailable = "代码编辑器样式暂不可用。";
const shared = withViewStyles(() => import("./codemirror-styles"), unavailable);

// Vite remembers failed stylesheet URLs. Views sharing a sheet need to
// share the pending request and its retry, even when opened in succession.
export function codeMirrorViews(loadInputStyles?: () => Promise<unknown>) {
  const inputs = loadInputStyles && withViewStyles(loadInputStyles, unavailable);
  return function view<M>(load: () => Promise<M>) {
    const owner = withViewStyles(load, unavailable);
    return async () => {
      const [, , component] = await Promise.all([shared.load(), inputs?.load(), owner.load()]);
      return component;
    };
  };
}

export const codeMirrorView = codeMirrorViews();
