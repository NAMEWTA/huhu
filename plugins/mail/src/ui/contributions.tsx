import type { ComponentProps, ComponentType } from "react";
import type { CommandContribution, ModuleContribution } from "@huhu/workbench";
import { Mail } from "lucide-react";
import { discardInvalidMailSearch, requestMailSearch } from "./mail-search-command.js";
import { discardInvalidMailNotification } from "./mail-notification-command.js";

export function createMailContributions(
  openMail: (() => boolean | void | Promise<boolean | void>) | undefined,
  views: { MailModule: ComponentType<ComponentProps<typeof import("./MailModule.js").MailModule>> },
  capture: () => () => boolean,
) {
  const { MailModule } = views;
  return {
    discardPending: () => {
      discardInvalidMailSearch();
      discardInvalidMailNotification();
    },
    modules: [
      {
        id: "mail",
        plugin: "mail",
        title: "邮件",
        group: "primary",
        order: 60,
        icon: <Mail size={18} aria-hidden />,
        component: MailModule,
      },
    ] satisfies ModuleContribution[],
    commands: [
      { id: "mail.search", plugin: "mail", title: "搜索已缓存邮件", run: () => requestMailSearch(openMail, capture()) },
    ] satisfies CommandContribution[],
  };
}
