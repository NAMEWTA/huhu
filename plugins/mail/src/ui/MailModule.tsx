import { ModuleReadsActive, useEngine, type ModuleProps } from "@huhu/workbench";
import { useContext } from "react";
import { useMailDocumentVisible } from "./mail-observation.js";
import { useMailModuleController } from "./MailModuleController.js";
import { MailModuleWorkspaceView } from "./MailModuleWorkspaceView.js";

export function MailModule({
  registerLeaveGuard,
  registerProtection,
  onNavigate,
}: Pick<ModuleProps, "registerLeaveGuard" | "registerProtection" | "onNavigate">) {
  const engine = useEngine();
  const active = useContext(ModuleReadsActive);
  const visible = useMailDocumentVisible();
  return (
    <ModuleReadsActive.Provider value={active && visible}>
      <MailWorkspace
        key={engine.vaultId}
        {...(registerLeaveGuard && { registerLeaveGuard })}
        {...(registerProtection && { registerProtection })}
        {...(onNavigate && { onNavigate })}
      />
    </ModuleReadsActive.Provider>
  );
}

function MailWorkspace(props: Pick<ModuleProps, "registerLeaveGuard" | "registerProtection" | "onNavigate">) {
  const model = useMailModuleController(props);
  return <MailModuleWorkspaceView model={model} />;
}

export { Mailbox } from "./MailModuleMailbox.js";
