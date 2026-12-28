// Test-only component browser entry. No vault, host, real directory or external services.
import "@huhu/ui/styles.css";
import { Button, MotionProvider } from "@huhu/ui";
import { DirectoryFileTree, type LoadFileTreePage } from "@huhu/ui/file-tree";
import { SwipeCategoryBar } from "@huhu/ui/swipe-categories";
import { createRoot } from "react-dom/client";
import { useState } from "react";

let finishPage: (() => void) | undefined;
const loadPage: LoadFileTreePage = async (_directory, cursor, signal) => {
  signal.throwIfAborted();
  if (!cursor) return { entries: [{ path: "first.md", kind: "file" }], nextCursor: "next" };
  await new Promise<void>((resolve, reject) => {
    finishPage = () => {
      signal.removeEventListener("abort", abort);
      resolve();
    };
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  signal.throwIfAborted();
  return {
    entries: Array.from({ length: 40 }, (_, i) => ({
      path: `page-${String(i).padStart(2, "0")}.md`,
      kind: "file" as const,
    })),
  };
};
function Fixture() {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  return (
    <MotionProvider preference="reduced">
      <Button layout="preview" disabled aria-pressed="true" active>
        原生禁用预览
      </Button>
      <Button layout="choice" aria-disabled="true" aria-pressed="true" active>
        ARIA 禁用选项
      </Button>
      <SwipeCategoryBar
        label="普通分页状态"
        categories={[
          { value: "selected", label: "已选且禁用", count: 2, disabled: true },
          { value: "other", label: "其他", count: 3 },
        ]}
        value="selected"
        onChange={() => undefined}
      />
      <DirectoryFileTree label="夹具目录" expanded={expanded} onExpanded={setExpanded} loadPage={loadPage} />
      <Button onClick={() => finishPage?.()}>结束测试分页</Button>
      <a href="#ordinary">普通链接</a>
      <div className="markdown">
        <a href="#markdown">Markdown 链接</a>
      </div>
      <div className="hu-banner hu-banner-blue">信息提示</div>
    </MotionProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
