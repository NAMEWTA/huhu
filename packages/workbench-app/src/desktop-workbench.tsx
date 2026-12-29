import type { PluginStatus } from "@huhu/contracts";
import { deferredUi } from "@huhu/ui/deferred";
import { useCapability, type EngineClient } from "@huhu/workbench";
import * as vaultSwitch from "@huhu/workbench/desktop-vault-switch";
import { useCallback, useRef, useSyncExternalStore } from "react";
import type { BuiltinUiRegistry } from "./builtin-ui-registry.js";
import { withFeatureSkin } from "./feature-skin.js";
import { WorkbenchApp, type WorkbenchAppProps } from "./workbench.js";

const SshStartup = deferredUi(
  "SSH 会话恢复",
  () => import("@huhu/plugin-ssh/ui-runtime").then((module) => module.SshStartup),
  null,
).component;

function DesktopStartup({ registry }: { registry: BuiltinUiRegistry }) {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const generation = useSyncExternalStore(registry.subscribe, () => registry.intentGeneration("ssh"));
  const capture = useCallback((current: () => boolean) => registry.captureIntent("ssh", current), [registry]);
  // Keep the once-per-client marker across stops, including an import that finishes after a stop.
  const started = useRef<EngineClient>(undefined);
  if (
    generation === undefined ||
    !plugins.data?.some(({ id, runtimeState }) => id === "ssh" && runtimeState === "active")
  )
    return null;
  return <SshStartup key={generation} started={started} capture={capture} />;
}

const desktopViews = {
  vaultSwitch,
  Startup: DesktopStartup,
  TerminalWindow: deferredUi("SSH 终端", () =>
    withFeatureSkin("ssh", import("@huhu/plugin-ssh/ui-desktop-windows")).then(
      ({ SshTerminalWindow }) => SshTerminalWindow,
    ),
  ).component,
  ToolWindow: deferredUi("SSH 工具", () =>
    withFeatureSkin("ssh", import("@huhu/plugin-ssh/ui-desktop-windows")).then(({ SshToolWindow }) => SshToolWindow),
  ).component,
  WorkspaceWindow: deferredUi("SSH 工作区", () =>
    withFeatureSkin("sshWorkspace", import("@huhu/plugin-ssh/ui-desktop-windows")).then(
      ({ SshWorkspaceWindow }) => SshWorkspaceWindow,
    ),
  ).component,
};

export type DesktopViews = typeof desktopViews;

/** Only the desktop entry can add native window renderers. The Web import graph has no such edge. */
export function DesktopWorkbenchApp(props: Omit<WorkbenchAppProps, "browser" | "desktopViews">) {
  return <WorkbenchApp {...props} desktopViews={desktopViews} />;
}
