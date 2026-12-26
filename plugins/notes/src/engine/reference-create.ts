import { randomUUID } from "node:crypto";
import {
  errors,
  isWorkbenchCaller,
  type NoteReferenceCreateInput,
  type NoteReferenceCreateResult,
} from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import path from "node:path/posix";
import type { NotesService } from "./service.js";

const TTL_MS = 5 * 60_000;
const MAX_PENDING = 128;
interface Confirmation {
  actor: string;
  path: string;
  parentIdentity: string;
  expires: number;
}

// A real write-scope, nonexposable Notes capability. Preparing is only a
// synchronous metadata check; a confirmation is never a new grant.
export class NoteReferenceCreation {
  private readonly pending = new Map<string, Confirmation>();
  constructor(private readonly notes: NotesService) {}

  private authorize(c: CapabilityContext, relative: string) {
    c.signal.throwIfAborted();
    if (
      !isWorkbenchCaller(c.caller) ||
      !c.subject ||
      (c.caller === "desktop" && c.subject !== "desktop") ||
      c.delegatedBy ||
      c.session ||
      !c.assertCapabilityCurrent ||
      !c.currentKnowledge
    )
      throw errors.permissionDenied("任务引用笔记新建");
    c.assertCapabilityCurrent();
    const live = c.currentKnowledge();
    const folder = path.dirname(relative);
    const allowed = (guard: NonNullable<CapabilityContext["knowledge"]>) =>
      guard.allowPath(relative) && (folder !== "." ? guard.allowPath(folder) : c.caller === "desktop" || !guard.active);
    if ((c.knowledge && !allowed(c.knowledge)) || !allowed(live)) throw errors.permissionDenied("任务引用笔记新建");
  }

  async run(
    c: CapabilityContext,
    input: NoteReferenceCreateInput,
    onCreated: (id: string) => void,
  ): Promise<NoteReferenceCreateResult> {
    const authorize = () => this.authorize(c, input.path);
    authorize();
    const actor = JSON.stringify([c.caller, c.subject]);
    const now = performance.now();
    for (const [key, value] of this.pending) if (value.expires <= now) this.pending.delete(key);
    if (input.action === "prepare") {
      // Only the latest explicit confirmation attempt for the same actor/path
      // remains usable; cancel and repeated clicks cannot retain hidden intent.
      for (const [key, value] of this.pending)
        if (value.actor === actor && value.path === input.path) this.pending.delete(key);
      const location = this.notes.inspectReferenceCreation(input.path);
      if (!location || this.pending.size >= MAX_PENDING) return { state: "unavailable" };
      authorize();
      const confirmation = randomUUID();
      this.pending.set(confirmation, {
        actor,
        path: location.path,
        parentIdentity: location.parentIdentity,
        expires: now + TTL_MS,
      });
      return {
        state: "ready",
        path: location.path,
        confirmation,
        expiresAt: new Date(Date.now() + TTL_MS).toISOString(),
      };
    }
    const record = this.pending.get(input.confirmation);
    if (!record || record.actor !== actor || record.path !== input.path)
      return { state: input.action === "cancel" ? "cancelled" : "unavailable" };
    this.pending.delete(input.confirmation);
    if (input.action === "cancel") return { state: "cancelled" };
    authorize();
    const created = await this.notes.createReferenceNote(record.path, record.parentIdentity, authorize);
    if (!created) return { state: "unavailable" };
    onCreated(created.id);
    return { state: "created", path: created.path };
  }
}
