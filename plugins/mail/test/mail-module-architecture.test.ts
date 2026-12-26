import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const source = (name: string) => readFileSync(new URL("../src/ui/" + name, import.meta.url), "utf8");

test("Mail UI is divided into bounded feature owners and its public route remains compatible", () => {
  const files = [
    "MailModule.tsx",
    "MailModuleController.tsx",
    "MailModuleWorkspaceView.tsx",
    "MailModuleMailbox.tsx",
    "MailModuleTimeline.tsx",
    "mail-module-model.ts",
    "MailAccountSidebar.tsx",
    "MailWorkspaceDialogs.tsx",
    "MailContactList.tsx",
    "useMailAccountActions.ts",
    "useMailLocation.ts",
    "useMailPresentation.ts",
    "useMailComposeActions.tsx",
    "useMailViewModel.ts",
    "MailReader.tsx",
    "MailReaderContent.tsx",
    "MailComposer.tsx",
    "MailComposerFields.tsx",
    "MailComposerView.tsx",
    "attachment-receipt.ts",
  ];
  expect(source("MailModule.tsx")).toContain('export { Mailbox } from "./MailModuleMailbox.js"');
  for (const file of files) expect(source(file).split("\n").length - 1).toBeLessThan(950);
});

test("the actual mailbox and timeline own their respective read queries, while the controller alone owns A04 guard registration", () => {
  const controller = source("MailModuleController.tsx");
  const views = [
    "MailModuleWorkspaceView.tsx",
    "MailWorkspaceDialogs.tsx",
    "MailAccountSidebar.tsx",
    "MailContactList.tsx",
    "useMailViewModel.ts",
  ].map(source);
  const mailbox = source("MailModuleMailbox.tsx");
  const timeline = source("MailModuleTimeline.tsx");
  expect(controller).toContain("registerExitParticipant(checkLeave)");
  expect(controller).toContain("request.onNavigationCommitted?.(current");
  expect(controller).toContain('"mail.drafts.list"');
  expect(controller).toContain('"mail.outbox.list"');
  expect(controller).not.toContain('"./MailModuleWorkspaceView.js"');
  expect(mailbox).toContain('"mail.conversations.list"');
  expect(timeline).toContain('"mail.conversations.messages"');
  for (const readOwner of [mailbox, timeline]) {
    expect(readOwner).not.toContain("registerExitParticipant");
    expect(readOwner).not.toContain('"./MailModuleController.js"');
  }
  for (const view of views) {
    expect(view).not.toContain("engine.call(");
    expect(view).not.toContain("registerExitParticipant");
  }
});
