import { SshStartup } from "@huhu/plugin-ssh/ui-runtime";
import { deferredUi } from "@huhu/ui/deferred";
import { WorkbenchApp, type DesktopViews, type WorkbenchAppProps } from "./workbench.js";

const desktopViews: DesktopViews = {
  Startup: SshStartup,
  TerminalWindow: deferredUi("SSH 终端", () =>
    import("@huhu/plugin-ssh/ui-desktop-windows").then(({ SshTerminalWindow }) => SshTerminalWindow),
  ).component,
  ToolWindow: deferredUi("SSH 工具", () =>
    import("@huhu/plugin-ssh/ui-desktop-windows").then(({ SshToolWindow }) => SshToolWindow),
  ).component,
  WorkspaceWindow: deferredUi("SSH 工作区", () =>
    import("@huhu/plugin-ssh/ui-desktop-windows").then(({ SshWorkspaceWindow }) => SshWorkspaceWindow),
  ).component,
};

/** Only the desktop entry can add native window renderers. The Web import graph has no such edge. */
export function DesktopWorkbenchApp(props: Omit<WorkbenchAppProps, "browser" | "desktopViews">) {
  return <WorkbenchApp {...props} desktopViews={desktopViews} />;
}
