import { Button } from "@huhu/ui";
import { useEngine, useModuleIcons, writeAutomationPlanLink, type ModuleProps } from "@huhu/workbench";
import { leaveTaskDetail } from "./detail-draft.js";

/** The plan link changes browser history, so guard the entire action, including the URL. */
export function TaskPlanLink({
  planId,
  onNavigate,
  label,
}: {
  planId: string;
  onNavigate: ModuleProps["onNavigate"];
  label: string;
}) {
  const engine = useEngine();
  const modules = useModuleIcons();
  if (!onNavigate || !modules.automations) return null;
  return (
    <Button
      onClick={() =>
        leaveTaskDetail(engine, () => {
          writeAutomationPlanLink(engine.vaultId, planId);
          onNavigate("automations");
        })
      }
    >
      {label}
    </Button>
  );
}
