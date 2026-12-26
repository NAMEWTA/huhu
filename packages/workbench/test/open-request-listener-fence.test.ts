import { expect, test, vi } from "vitest";
import {
  bindOpenRequestSource,
  captureOpenRequestSource,
  discardPendingOpenRequests,
  onOpenAgentSessionRequest,
  onOpenMailDeliveryRequest,
  onOpenRequest,
  onOpenTaskRequest,
  recentlyVisitedNotes,
  rememberNoteVisit,
  requestKnowledgeTag,
  requestOpenAgentSession,
  requestOpenMailDelivery,
  requestOpenPath,
  requestOpenTask,
  takeOpenRequest,
} from "../src/state/open-request.js";

const owner = () => ({});
function receivers() {
  const note = vi.fn(() => takeOpenRequest());
  const task = vi.fn();
  const mail = vi.fn();
  const agent = vi.fn();
  const stop = [
    onOpenRequest(note),
    onOpenTaskRequest(task),
    onOpenMailDeliveryRequest(mail),
    onOpenAgentSessionRequest(agent),
  ];
  return { note, task, mail, agent, stop: () => stop.forEach((fn) => fn()) };
}
function queue(vaultId: string) {
  requestOpenPath("ordinary.md", true);
  requestOpenTask("fixture-task");
  requestOpenMailDelivery({ vaultId, operationId: "fixture-delivery" });
  requestOpenAgentSession({ vaultId, spaceId: "fixture-space", sessionId: "fixture-session" });
}
function expectNoDelivery(r: ReturnType<typeof receivers>) {
  for (const receive of [r.note, r.task, r.mail, r.agent]) expect(receive).not.toHaveBeenCalled();
}

test("a new source queues past stale receivers; a same-source policy change fences old intents, not the mounted receiver", () => {
  const firstOwner = owner();
  const secondOwner = owner();
  const stopFirst = bindOpenRequestSource(firstOwner, () => true);
  const first = receivers();
  const stopSecond = bindOpenRequestSource(secondOwner, () => true);
  stopFirst();
  try {
    queue("current-vault");
    expectNoDelivery(first);
    expect(takeOpenRequest()).toEqual({ kind: "path", path: "ordinary.md", folder: false });
    const second = receivers();
    try {
      expect(second.task).toHaveBeenCalledExactlyOnceWith("fixture-task", undefined);
      expect(second.mail).toHaveBeenCalledExactlyOnceWith({
        vaultId: "current-vault",
        operationId: "fixture-delivery",
      });
      expect(second.agent).toHaveBeenCalledExactlyOnceWith({
        vaultId: "current-vault",
        spaceId: "fixture-space",
        sessionId: "fixture-session",
      });
      const oldIntents = (["notes", "tasks", "mail", "homecli"] as const).map((target) =>
        captureOpenRequestSource(secondOwner, target),
      );
      expect(oldIntents.every((current) => current())).toBe(true);
      discardPendingOpenRequests(secondOwner);
      expect(oldIntents.every((current) => !current())).toBe(true);
      for (const receive of [second.note, second.task, second.mail, second.agent]) receive.mockClear();
      queue("current-vault");
      expectNoDelivery(first);
      expect(second.note).toHaveBeenCalledExactlyOnceWith({ kind: "path", path: "ordinary.md", folder: false });
      expect(second.note.mock.results[0]?.value).toEqual({ kind: "path", path: "ordinary.md", folder: false });
      expect(second.task).toHaveBeenCalledExactlyOnceWith("fixture-task", undefined);
      expect(second.mail).toHaveBeenCalledExactlyOnceWith({
        vaultId: "current-vault",
        operationId: "fixture-delivery",
      });
      expect(second.agent).toHaveBeenCalledExactlyOnceWith({
        vaultId: "current-vault",
        spaceId: "fixture-space",
        sessionId: "fixture-session",
      });
      expect(takeOpenRequest()).toBeNull();
      expect(oldIntents.every((current) => !current())).toBe(true);
    } finally {
      second.stop();
    }
  } finally {
    first.stop();
    stopSecond();
  }
});

test("target-only disabled/active delivery retains same-source receiver for new approved requests", () => {
  const source = owner();
  let mailAllowed = true;
  const stop = bindOpenRequestSource(source, (destination) => destination !== "mail" || mailAllowed);
  const r = receivers();
  try {
    mailAllowed = false;
    discardPendingOpenRequests(source, "mail");
    requestOpenMailDelivery({ vaultId: "fixture", operationId: "blocked" });
    expect(r.mail).not.toHaveBeenCalled();
    mailAllowed = true;
    requestOpenMailDelivery({ vaultId: "fixture", operationId: "approved" });
    expect(r.mail).toHaveBeenCalledExactlyOnceWith({ vaultId: "fixture", operationId: "approved" });
    requestOpenTask("unrelated");
    expect(r.task).toHaveBeenCalledExactlyOnceWith("unrelated", undefined);
  } finally {
    r.stop();
    stop();
  }
});

test("命令面板只保留本次登录的最近笔记，标签请求换库或撤权后不能交付", () => {
  const a = owner(),
    b = owner();
  const release = bindOpenRequestSource(a, () => true);
  try {
    for (const path of ["one.md", "two.md", "one.md"]) rememberNoteVisit(a, path);
    expect(recentlyVisitedNotes(a)).toEqual(["one.md", "two.md"]);
    expect(recentlyVisitedNotes(b)).toEqual([]);
    requestKnowledgeTag("vault", "可见");
    expect(takeOpenRequest()).toEqual({ kind: "knowledge-tag", vaultId: "vault", tag: "可见" });
    requestKnowledgeTag("vault", "待交付");
    discardPendingOpenRequests(a, "notes");
    expect(recentlyVisitedNotes(a)).toEqual([]);
    expect(takeOpenRequest()).toBeNull();
    rememberNoteVisit(a, "private.md");
    requestKnowledgeTag("vault", "甲");
    const stop = bindOpenRequestSource(b, () => true);
    try {
      expect(recentlyVisitedNotes(b)).toEqual([]);
      expect(takeOpenRequest()).toBeNull();
    } finally {
      stop();
    }
  } finally {
    release();
  }
});
