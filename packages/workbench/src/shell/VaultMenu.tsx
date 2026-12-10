import { ContextMenu, useWorkbenchFeedback } from "@huhu/ui";
import { Check, ChevronDown, Folder, FolderOpen, LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { host, type VaultHostState } from "../settings/host.js";

/** 顶栏中部的 Vault 切换器（modules/workbench.md §2）：当前 Vault 名称 + 下拉：最近打开过的 Vault、打开其他 Vault…、关闭 Vault。选中后经 VaultSwitchDialog 处理未保存文档再切换。 */
export function VaultMenu({ vaultName, onSwitch }: { vaultName: string; onSwitch(target?: { path: string; name: string }): void }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<VaultHostState | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const afterClosed = useRef<(() => void) | null>(null);
  const feedback = useWorkbenchFeedback();
  useEffect(() => {
    if (!open) return;
    let current = true;
    void host()
      ?.vault.state()
      .then(
        (vault) => {
          if (current) setState(vault);
        },
        () => {
          if (current) setState(null);
        },
      );
    return () => {
      current = false;
    };
  }, [open]);
  const choose = (action: () => void) => {
    if (!open || afterClosed.current) return;
    afterClosed.current = action;
    setOpen(false);
  };
  const recent = (state?.recent ?? []).slice(0, 8);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="shell-vault-title-button"
        data-testid="vault-name"
        aria-label="切换资料库"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (!afterClosed.current) setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || event.nativeEvent.isComposing || afterClosed.current) return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        <Folder size={13} aria-hidden />
        <span>{vaultName}</span>
        <ChevronDown size={12} aria-hidden />
      </button>
      <ContextMenu
        anchor={trigger.current}
        open={open}
        onOpenChange={setOpen}
        onClosed={() => {
          const action = afterClosed.current;
          afterClosed.current = null;
          action?.();
        }}
        className="shell-knowledge-file-menu vault-menu"
        aria-label="资料库菜单"
        data-testid="vault-menu"
      >
        <div className="knowledge-menu-caption">最近打开的资料库</div>
        {recent.length === 0 ? <div className="knowledge-menu-caption">没有其他记录</div> : null}
        {recent.map((r) => {
          const current = r.path === state?.path;
          return (
            <button key={r.path} type="button" role="menuitem" tabIndex={-1} data-testid="vault-recent-item" title={r.path} disabled={current} onClick={() => choose(() => onSwitch({ path: r.path, name: r.name }))}>
              {current ? <Check size={14} aria-hidden /> : <Folder size={14} aria-hidden />}
              {r.name}
            </button>
          );
        })}
        <hr />
        {host()?.pickOpenPath ? (
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-testid="vault-open-other"
            onClick={() =>
              choose(() => {
                void host()
                  ?.pickOpenPath("directory")
                  .then(
                    (p) => {
                      if (p) onSwitch({ path: p, name: p.split(/[\\/]/).filter(Boolean).at(-1) ?? p });
                    },
                    (cause: unknown) => feedback(cause instanceof Error ? cause.message : "无法选择目录", "error"),
                  );
              })
            }
          >
            <FolderOpen size={14} aria-hidden />
            打开其他资料库…
          </button>
        ) : null}
        <button type="button" role="menuitem" tabIndex={-1} data-testid="vault-close" onClick={() => choose(() => onSwitch())}>
          <LogOut size={14} aria-hidden />
          关闭资料库
        </button>
      </ContextMenu>
    </>
  );
}
