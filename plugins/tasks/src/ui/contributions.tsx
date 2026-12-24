import type { ComponentProps, ComponentType } from "react";
import { PluginManifestSchema } from "@huhu/contracts";
import { defineHomeWidgetContribution, type CommandContribution, type ModuleContribution } from "@huhu/workbench";
import { ListTodo } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { tasksHomeWidget } from "../shared/home-widget.js";
import { t } from "./i18n.js";

export function createTasksContributions(
  openTasks: (onOpen: () => void) => void,
  views: {
    TasksModule: ComponentType<ComponentProps<typeof import("./TasksModule.js").TasksModule>>;
    TasksHomeWidget: ComponentType<ComponentProps<typeof import("./HomeWidget.js").TasksHomeWidget>>;
    TasksHomeWidgetConfig: ComponentType<ComponentProps<typeof import("./HomeWidget.js").TasksHomeWidgetConfig>>;
  },
) {
  const { TasksModule, TasksHomeWidget, TasksHomeWidgetConfig } = views;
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
    discardPending: () => {
      pending = false;
    },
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
