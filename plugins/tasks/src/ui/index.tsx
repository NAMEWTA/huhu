import "./tasks.css";
import { PluginManifestSchema } from "@huhu/contracts";
import { defineHomeWidgetContribution, type CommandContribution, type ModuleContribution } from "@huhu/workbench";
import { ListTodo } from "lucide-react";
import { TasksModule } from "./TasksModule.js";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { tasksHomeWidget } from "../shared/home-widget.js";
import { TasksHomeWidget, TasksHomeWidgetConfig } from "./HomeWidget.js";
import { t } from "./i18n.js";

export { bindTaskQuickDraftVault, TaskQuickDraftConnection } from "./task-drafts.js";
export { TaskRunDetails, taskRunLabel } from "./TaskDispatchPanel.js";

export function createTasksContributions(openTasks: (onOpen: () => void) => void) {
  // The command can arrive before the Tasks pane has mounted and read the Vault.
  let pending = false;
  let showEditor: (() => void) | undefined;
  const onCreateReady = (show: () => void) => {
    showEditor = show;
    if (pending) {
      pending = false;
      show();
    }
    return () => {
      if (showEditor === show) showEditor = undefined;
    };
  };
  return {
    modules: [
      {
        id: "tasks",
        plugin: "tasks",
        title: t.title,
        group: "primary",
        order: 30,
        icon: <ListTodo size={18} aria-hidden />,
        component: (props) => <TasksModule {...props} onCreateReady={onCreateReady} />,
      },
    ] satisfies ModuleContribution[],
    commands: [
      {
        id: "tasks.new",
        plugin: "tasks",
        title: t.create,
        run: () =>
          openTasks(() => {
            if (showEditor) showEditor();
            else pending = true;
          }),
      },
    ] satisfies CommandContribution[],
    homeWidgets: [defineHomeWidgetContribution(tasksHomeWidget, 10, TasksHomeWidget, TasksHomeWidgetConfig)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
  };
}

export { checkTaskDetailLeave, freezeTaskDetailDraft, type TaskDetailSnapshot } from "./detail-draft.js";
