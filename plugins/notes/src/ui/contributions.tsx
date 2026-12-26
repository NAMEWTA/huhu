import type { ComponentProps, ComponentType } from "react";
import { PluginManifestSchema } from "@huhu/contracts";
import {
  defineHomeWidgetContribution,
  type HomeWidgetContribution,
  type CommandContribution,
  type ModuleContribution,
  type SettingsPageContribution,
} from "@huhu/workbench";
import { NotebookPen } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { recentNotesHomeWidget } from "../shared/home-widget.js";
import { n, t } from "./i18n.js";

export function createNotesContributions(
  openNotes: (onOpen: () => void) => void,
  views: {
    NotesModule: ComponentType<ComponentProps<typeof import("./NotesModule.js").NotesModule>>;
    RecentNotesHomeWidget: HomeWidgetContribution["component"];
    DisplayIgnoreSettings: SettingsPageContribution["component"];
  },
) {
  const { NotesModule, RecentNotesHomeWidget, DisplayIgnoreSettings } = views;
  // The registry is scoped to one endpoint. Queue only after the shell accepts navigation.
  let pending = false;
  let show: (() => void) | undefined;
  const onCreateReady = (open: () => void) => {
    show = open;
    if (pending) {
      pending = false;
      open();
    }
    return () => {
      if (show === open) show = undefined;
    };
  };
  return {
    discardPending: () => {
      pending = false;
    },
    modules: [
      {
        id: "notes",
        plugin: "notes",
        title: t.title,
        group: "primary",
        order: 20,
        icon: <NotebookPen size={18} aria-hidden />,
        component: (props) => <NotesModule {...props} onCreateReady={onCreateReady} />,
      },
    ] satisfies ModuleContribution[],
    commands: [
      {
        id: "notes.new",
        plugin: "notes",
        title: n.newNote,
        run: () =>
          openNotes(() => {
            if (show) show();
            else pending = true;
          }),
      },
    ] satisfies CommandContribution[],
    homeWidgets: [defineHomeWidgetContribution(recentNotesHomeWidget, 11, RecentNotesHomeWidget)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
    settingsPages: [
      {
        id: "notes",
        plugin: "notes",
        title: t.title,
        icon: <NotebookPen size={16} aria-hidden />,
        order: 20,
        component: DisplayIgnoreSettings,
      },
    ] satisfies SettingsPageContribution[],
  };
}
