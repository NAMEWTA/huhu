import { ActionMenu, useWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { Check, ChevronDown, Folder, FolderOpen, LogOut, Save } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { host, type VaultHostState } from "../settings/host.js";

import type { VaultDestination } from "./save-demo.js";

/** The title bar opens the current vault's recent entries and host actions. */
export function VaultMenu({
  vaultName,
  demoPath,
  onSwitch,
}: {
  vaultName: string;
  demoPath?: string | null;
  onSwitch(target?: VaultDestination): void;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<VaultHostState | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const picking = useRef(false);
  const menuId = useId();
  const feedback = useWorkbenchFeedback();
  const desktop = host();

  useEffect(() => {
    if (!open || !desktop) return;
    let current = true;
    void desktop.vault.state().then(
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
  }, [desktop, open, vaultName]);

  const demo = state ? (state.demo?.current ? state.path : null) : demoPath;
  const resolveNextFocus = () =>
    trigger.current?.ownerDocument.querySelector<HTMLElement>("dialog[open] :focus") ?? trigger.current;
  async function pickOther(demoSource?: string) {
    if (!desktop?.pickOpenPath || picking.current) return;
    picking.current = true;
    try {
      const path = await desktop.pickOpenPath("directory");
      if (path)
        onSwitch({
          path,
          ...(demoSource ? { demoSource } : {}),
          name: path.split(/[\\/]/).filter(Boolean).at(-1) ?? path,
        });
    } catch (cause) {
      feedback(cause instanceof Error ? cause.message : "无法选择目录", "error");
    } finally {
      picking.current = false;
    }
  }

  function changeOpen(next: boolean) {
    if (next && (open || picking.current)) return;
    setState(null);
    setOpen(next);
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        controlSize="compact"
        data-vault-switch-trigger=""
        data-testid="vault-name"
        aria-label="切换资料库"
        title={demo ? "示例模式 · " + demo : vaultName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => changeOpen(!open)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          changeOpen(true);
        }}
      >
        <Folder size={14} aria-hidden />
        <span>{demo ? "示例模式 · " + vaultName : vaultName}</span>
        <ChevronDown size={14} aria-hidden />
      </Button>
      <ActionMenu
        anchor={trigger.current}
        open={open}
        onOpenChange={changeOpen}
        align="start"
        label="资料库菜单"
        id={menuId}
        data-testid="vault-menu"
        items={[
          ...(demo
            ? [
                {
                  id: "show-demo",
                  label: "显示受管路径",
                  description: demo,
                  icon: Folder,
                  testId: "vault-demo-reveal",
                  run: () => void desktop?.revealVault(),
                },
                {
                  id: "save-demo",
                  label: "另存为正式资料库…",
                  icon: Save,
                  disabled: state?.readOnly === true,
                  testId: "vault-demo-save",
                  resolveNextFocus,
                  run: () => void pickOther(demo),
                },
              ]
            : []),
          {
            id: "recent",
            label: "最近打开的资料库",
            emptyMessage: "没有其他记录",
            items: (state?.recent ?? []).slice(0, 8).map(({ path, name }) => ({
              id: path,
              label: name,
              description: path,
              testId: "vault-recent-item",
              resolveNextFocus,
              icon: path === state?.path ? Check : Folder,
              disabled: path === state?.path,
              run: () => onSwitch({ path, name }),
            })),
          },
          ...(desktop?.pickOpenPath
            ? [
                {
                  id: "open-other",
                  label: "打开其他资料库…",
                  icon: FolderOpen,
                  testId: "vault-open-other",
                  resolveNextFocus,
                  run: () => void pickOther(),
                },
              ]
            : []),
          {
            id: "close",
            label: "关闭资料库",
            icon: LogOut,
            testId: "vault-close",
            resolveNextFocus,
            run: () => onSwitch(),
          },
        ]}
      />
    </>
  );
}
