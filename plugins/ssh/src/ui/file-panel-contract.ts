export type Pending =
  | { kind: "overwrite"; what: string; retry: () => Promise<void> }
  | { kind: "delete"; name: string; path: string }
  | { kind: "download"; name: string; remote: string }
  | { kind: "rename"; name: string; from: string };

export interface HostBridge {
  pickOpenPath?(kind: "file"): Promise<string | null>;
  pickSavePath?(name: string): Promise<string | null>;
}
export const bridge = (): HostBridge => (globalThis as { huhuHost?: HostBridge }).huhuHost ?? {};

export const join = (dir: string, name: string) => (dir.endsWith("/") ? `${dir}${name}` : `${dir}/${name}`);

export const followStatus = {
  unsupported: "此 Shell 没有可用的目录集成",
  busy: "Shell 正忙或输入状态不明确",
  fullscreen: "Shell 处于全屏应用",
  ready: "Shell 已确认空闲",
  ended: "原 Shell 已关闭",
};
