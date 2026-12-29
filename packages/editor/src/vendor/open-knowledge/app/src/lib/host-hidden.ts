// Huhu 宿主通过显示规则隐藏文件或目录，写入结果由宿主反馈。
// 宿主在挂载树之前注册实现；未注册时树里的“隐藏”入口被禁用，不静默写 .okignore。
export interface HostHiddenPaths {
  /** 隐藏一个文件 / 目录（vault 相对路径，目录不带尾斜杠）。 */
  hide(path: string, kind: 'file' | 'folder'): void | Promise<void>
}

let impl: HostHiddenPaths | null = null

export function setHostHiddenPaths(next: HostHiddenPaths | null): void {
  impl = next
}

export function getHostHiddenPaths(): HostHiddenPaths | null {
  return impl
}
