import { Button, IconButton, Popover, identityColor } from "@huhu/ui";
import { ChevronRight, Ellipsis, Eye, Folder, FolderOpen, FolderTree, Monitor, PanelLeftClose, Pencil, Server, Trash2 } from "lucide-react";
import { useRef, useState, type CSSProperties, type MouseEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Space } from "../shared/space.js";
import type { WorkbenchAgent } from "../shared/workbench-agents.js";
import type { Worktree } from "../engine/project-worktrees.js";
import { HcUpdateControl } from "./HcUpdateControl.js";
import type { MachineStatus } from "../shared/machines.js";

export function SpaceMark({ slot, open = false }: { slot: number; open?: boolean }) {
  const [name, light, dark] = identityColor(slot);
  const Icon = open ? FolderOpen : Folder;
  return (
    <span className="homecli-space-mark" data-color-slot={slot} title={name} style={{ "--space-light": light, "--space-dark": dark } as CSSProperties}>
      <Icon aria-hidden size={16} />
    </span>
  );
}

export type SpaceActions = {
  select(space: Space): void;
  edit(space: Space, invoker: HTMLElement | null): void;
  visibility(space: Space, hidden: boolean): void;
  closeAllViews(space: Space, from: HTMLElement | null): void;
  remove(space: Space, invoker: HTMLElement | null): void;
  manage(machine: string, invoker: HTMLElement | null): void;
  worktree(space: Space): void;
  checkout(space: Space, worktree: Worktree): void;
  session(space: Space, agent: WorkbenchAgent): void;
};

type Bindings = {
  onContextMenu(event: MouseEvent<HTMLButtonElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void;
};

export function SpaceActionsMenu({
  space,
  remote,
  machine,
  localHcVersion,
  writable,
  canMaintain,
  branch,
  closeable,
  actions,
  row,
}: {
  space: Space;
  remote: boolean;
  machine?: MachineStatus | undefined;
  localHcVersion?: string | null | undefined;
  writable: boolean;
  canMaintain?: boolean;
  branch?: string | undefined;
  closeable?: boolean | undefined;
  actions: SpaceActions;
  row?(bindings: Bindings): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [portal, setPortal] = useState<HTMLElement>();
  const [anchor, setAnchor] = useState<{ x: number; y: number }>();
  const invoker = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const afterClose = useRef<(() => void) | null>(null);
  const label = `${space.name} 的 Space 操作`;
  const targetMachine = remote && machine?.id === space.machineId ? machine : undefined;
  const online = !remote || targetMachine?.state === "connected";
  const reason = !writable ? "当前 Vault 为只读" : !online ? (targetMachine?.why ?? "目标机未连接") : undefined;
  const actionable = !reason;
  const buttons = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')];
  function show(element: HTMLButtonElement, point?: { x: number; y: number }) {
    invoker.current = element;
    setPortal(element.closest("dialog") ?? undefined);
    element.focus({ preventScroll: true });
    setAnchor(point);
    setOpen(true);
  }
  function run(action: () => void) {
    afterClose.current = action;
    setOpen(false);
  }
  function context(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    show(event.currentTarget, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined);
  }
  function keyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10") && !(event.currentTarget === trigger.current && event.key === "ArrowDown")) return;
    event.preventDefault();
    show(event.currentTarget);
  }
  const Device = remote ? Server : Monitor;
  const machineId = remote ? space.machineId : "local";
  const machineName = remote ? (targetMachine?.name ?? "目标机器待绑定") : "本机";
  const version = remote ? targetMachine?.version : localHcVersion;
  const machineDetail = `机器管理 · ${version ? `HC ${version}` : "HC 版本待核对"}`;
  const menuTarget = (status: ReactNode) => (
    <Button role="menuitem" tabIndex={-1} icon={Device} variant="ghost" className="homecli-space-menu-machine" aria-label={`管理机器 ${machineName}`} onClick={() => run(() => actions.manage(machineId, invoker.current))}>
      <span>
        <strong>{machineName}</strong>
        {status}
      </span>
      <ChevronRight aria-hidden size={11} />
    </Button>
  );
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          invoker.current = trigger.current;
          setPortal(trigger.current?.closest("dialog") ?? undefined);
          setAnchor(undefined);
        }
        setOpen(next);
      }}
    >
      {row?.({ onContextMenu: context, onKeyDown: keyboard })}
      <Popover.Trigger asChild>
        <IconButton ref={trigger} icon={Ellipsis} label={label} aria-haspopup="menu" className="homecli-chrome-button" onContextMenu={context} onKeyDown={keyboard} />
      </Popover.Trigger>
      {anchor && <Popover.Anchor aria-hidden style={{ position: "fixed", left: anchor.x, top: anchor.y, width: 0, height: 0, pointerEvents: "none" }} />}
      <Popover.Portal {...(portal && { container: portal })}>
        <Popover.Content
          role="menu"
          aria-label={label}
          className="homecli-action-popover homecli-space-actions"
          sideOffset={4}
          align={anchor ? "start" : "end"}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            const menu = event.target;
            if (menu instanceof HTMLElement) {
              event.preventDefault();
              buttons(menu)[0]?.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const action = afterClose.current;
            afterClose.current = null;
            if (invoker.current?.isConnected) invoker.current.focus({ preventScroll: true });
            action?.();
          }}
          onInteractOutside={(event) => {
            if (event.target === invoker.current && event.target !== trigger.current) event.preventDefault();
            else if (event.target !== trigger.current) invoker.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              setOpen(false);
              return;
            }
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const items = buttons(event.currentTarget);
            const at = items.findIndex((item) => item === document.activeElement);
            const step = event.key === "ArrowUp" ? -1 : 1;
            const index = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (at + step + items.length) % items.length;
            items[index]?.focus({ preventScroll: true });
          }}
        >
          <div className="homecli-space-menu-title" role="presentation">
            <SpaceMark slot={space.colorSlot} open />
            <div>
              <strong>{space.name}</strong>
              <code title={space.root}>{space.root || "目录待绑定"}</code>
            </div>
          </div>
          <Button role="menuitem" tabIndex={-1} icon={Pencil} variant="ghost" data-testid="space-edit" disabled={!actionable} title={reason} onClick={() => run(() => actions.edit(space, invoker.current))}>
            编辑名称与目录…
          </Button>
          {branch && (
            <Button role="menuitem" tabIndex={-1} icon={FolderTree} variant="ghost" disabled={!actionable} title={reason} onClick={() => run(() => actions.worktree(space))}>
              新建 Git 工作树…
            </Button>
          )}
          <Button role="menuitem" tabIndex={-1} icon={PanelLeftClose} variant="ghost" disabled={!actionable || closeable === false} title={reason} onClick={() => run(() => actions.closeAllViews(space, invoker.current))}>
            收起全部视图…
          </Button>
          <Button role="menuitem" tabIndex={-1} icon={Eye} variant="ghost" disabled={!writable} title={writable ? undefined : reason} onClick={() => run(() => actions.visibility(space, true))}>
            从侧栏隐藏
          </Button>
          <hr />
          <div className="homecli-space-menu-scope">
            {canMaintain && (!remote || targetMachine) ? <HcUpdateControl machine={targetMachine} menuTarget={menuTarget} fallback={machineDetail} /> : menuTarget(<small>{machineDetail}</small>)}
          </div>
          <hr />
          <Button role="menuitem" tabIndex={-1} icon={Trash2} variant="ghost" className="homecli-space-menu-delete" disabled={!actionable} title={reason} onClick={() => run(() => actions.remove(space, invoker.current))}>
            删除 Space 配置…
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
