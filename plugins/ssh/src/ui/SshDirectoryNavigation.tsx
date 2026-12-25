import { IconButton, SlideDrawer } from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { PanelLeft } from "lucide-react";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { HostDirectory, type DirectoryReturnFocus } from "./HostDirectory.js";

type DirectoryProps = ComponentProps<typeof HostDirectory>;
type DirectoryActions = Omit<DirectoryProps, "directory" | "hosts" | "statuses" | "directoryRef" | "onOpen">;

interface DirectoryDetailProps {
  directory: { readonly data?: DirectoryProps["directory"] };
  hosts: DirectoryProps["hosts"];
  statuses: DirectoryProps["statuses"];
  directoryHost: string | undefined;
  directoryRef: RefObject<HTMLElement | null>;
  directoryReturnFocus: RefObject<DirectoryReturnFocus | null>;
  onSelectHost(id: string | undefined): void;
  actions: DirectoryActions;
  renderDetail(): ReactNode;
}

/** Keep the existing master and detail at the same React positions; the module
 * retains selection, focus refs, lifecycle and all domain actions. */
export function renderSshDirectoryDetail({
  directory,
  hosts,
  statuses,
  directoryHost,
  directoryRef,
  directoryReturnFocus,
  onSelectHost,
  actions,
  renderDetail,
}: DirectoryDetailProps): ReactNode {
  return (
    <MasterDetailPane
      breakpoint={901}
      masterWidth="min(55%, 560px)"
      masterClassName="ssh-directory-master"
      open={Boolean(directoryHost && hosts.some(({ id }) => id === directoryHost))}
      onBack={() => onSelectHost(undefined)}
      resolveReturnFocus={() => {
        const container = directoryRef.current;
        const origin = directoryReturnFocus.current;
        if (container && origin) {
          const sameGroup = new Set(
            directory.data?.hosts.filter(({ groupId }) => groupId === origin.groupId).map(({ hostId }) => hostId),
          );
          const targets = new Map<string, HTMLButtonElement>();
          for (const button of container.querySelectorAll<HTMLButtonElement>("[data-host-detail]")) {
            const id = button.dataset.hostDetail;
            if (id && sameGroup.has(id)) targets.set(id, button);
          }
          for (const id of origin.neighbours) {
            const target = targets.get(id);
            if (target) return target;
          }
          const firstInGroup = targets.values().next().value;
          if (firstInGroup) return firstInGroup;
        }
        return container?.querySelector<HTMLInputElement>('[data-testid="ssh-directory-search"]');
      }}
      backLabel="主机目录"
      testId="ssh-directory-detail"
      master={
        <HostDirectory
          directory={directory.data}
          hosts={hosts}
          statuses={statuses}
          directoryRef={directoryRef}
          onOpen={(host, returnFocus) => {
            directoryReturnFocus.current = returnFocus;
            onSelectHost(host.id);
          }}
          {...actions}
        />
      }
      detail={renderDetail()}
    />
  );
}

interface DirectoryToggleProps {
  drawerButton: RefObject<HTMLButtonElement | null>;
  narrow: boolean;
  sidebarHidden: boolean;
  drawerOpen: boolean;
  onToggle(): void;
}

export function renderSshDirectoryToggle({
  drawerButton,
  narrow,
  sidebarHidden,
  drawerOpen,
  onToggle,
}: DirectoryToggleProps): ReactNode {
  return (
    <IconButton
      ref={drawerButton}
      icon={PanelLeft}
      label={narrow ? "主机目录" : sidebarHidden ? "展开主机目录" : "收起主机目录"}
      aria-expanded={narrow ? drawerOpen : !sidebarHidden}
      aria-haspopup={narrow ? "dialog" : undefined}
      onClick={onToggle}
    />
  );
}

type SlideDrawerViewProps = ComponentProps<typeof SlideDrawer>;
interface DirectoryDrawerProps extends Pick<SlideDrawerViewProps, "open" | "onClose"> {
  onClosed: NonNullable<SlideDrawerViewProps["onClosed"]>;
  returnFocusRef: NonNullable<SlideDrawerViewProps["returnFocusRef"]>;
  content: ReactNode;
}

export function renderSshDirectoryDrawer({
  open,
  onClose,
  onClosed,
  returnFocusRef,
  content,
}: DirectoryDrawerProps): ReactNode {
  return (
    <SlideDrawer
      open={open}
      variant="navigation"
      onClose={onClose}
      onClosed={onClosed}
      title="主机目录"
      returnFocusRef={returnFocusRef}
      testId="ssh-sidebar-drawer"
      closeLabel="关闭主机目录"
      keepMounted
    >
      {content}
    </SlideDrawer>
  );
}
