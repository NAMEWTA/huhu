import { expect, type Page } from "@playwright/test";
import { call } from "../knowledge/session-slow-bridge.js";

export type PendingCapture = { id: string; version: string; title: string; body: string };

export async function convertCaptureToFolder(page: Page, capture: PendingCapture, folderId: string) {
  // The Inbox dialog has no folder picker. Use its real conversion capability with the target folder.
  const saved = await call<{ id: string; status: string; result: { kind: string; id: string } | null }>(page, "inbox.convert", {
    id: capture.id,
    expectedVersion: capture.version,
    target: "task",
    fields: { title: capture.title, body: capture.body, folderId },
  });
  expect(saved).toMatchObject({ id: capture.id, status: "processed", result: { kind: "task", id: expect.any(String) } });
  return saved.result!.id;
}
