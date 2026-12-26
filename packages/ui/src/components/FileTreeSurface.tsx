import { FileTree as PierreTree, type FileTreeProps as PierreTreeProps } from "@pierre/trees/react";
import { fileTreeStyle } from "./file-tree-presentation.js";

/** 编辑器通过同一挂载入口使用 Pierre，继续提供自己的模型、菜单与拖放。 */
export function FileTreeSurface({ style, ...props }: PierreTreeProps) {
  return <PierreTree {...props} style={{ ...fileTreeStyle, ...style }} />;
}
