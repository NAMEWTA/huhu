import { mailSize } from "./MailPresentation.js";
import {
  type DialogPresentation,
  DialogPresence,
  Banner,
  CollapsibleRow,
  controlMotion,
  Dialog,
  Select,
} from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { CapabilityResultSchema } from "@huhu/contracts";
import {
  browserSessionLifetime,
  CapabilityError,
  createRequestId,
  host,
  useEngine,
  useHasCapability,
  type ExitParticipant,
  type ExitRequest,
  type ModuleProps,
} from "@huhu/workbench";
import { ChevronDown, ChevronRight } from "lucide-react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { z } from "zod";
import {
  type DesktopDraftAttachmentHost,
  type DraftAttachmentError,
  type SelectDraftAttachmentResult,
} from "../shared/desktop-attachments.js";
import { MAX_DRAFT_ATTACHMENT_BYTES, type DraftAttachmentState } from "../shared/draft-attachment-schema.js";
import type { DraftContent } from "../engine/draft-content.js";
import { missingForwardAttachments } from "../shared/forward-context.js";
import {
  markSubmission,
  outcomeUncertain,
  recoverSubmission,
  submissionPending,
  submissionPersisted,
  type RecoveredSubmission,
} from "./outbox-recovery.js";
import { MailDraftPlans } from "./MailDraftPlans.js";
import { MailField } from "./MailAccountDialog.js";
import type { Draft, MailAccount } from "./mail-types.js";

// Freezing a Web session unmounts the composer, not the original upload receipt.
// Only its handle and draft revision survive in the matching browser draft scope.
const pendingAttachment = z.object({
  handle: z.string(),
  expectedRevision: z.string(),
  rejected: z.literal(true).optional(),
});
type PendingAttachment = z.infer<typeof pendingAttachment>;
type UploadSnapshot = { pending: PendingAttachment; receiving: boolean };
const pendingInMemory = new Map<string, UploadSnapshot | null>();
const uploadListeners = new Map<string, Set<() => void>>();

function pendingUpload(key: string): UploadSnapshot | undefined {
  if (!key) return;
  if (pendingInMemory.has(key)) return pendingInMemory.get(key) ?? undefined;
  try {
    const pending = pendingAttachment.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null")).data;
    if (pending) {
      const snapshot = { pending, receiving: false };
      pendingInMemory.set(key, snapshot);
      return snapshot;
    }
  } catch {
    // No storage access: do not infer authorization or a server-side result.
  }
}
function subscribeUpload(key: string, changed: () => void) {
  if (!key) return () => undefined;
  const listeners = uploadListeners.get(key) ?? new Set<() => void>();
  uploadListeners.set(key, listeners);
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
    if (!listeners.size) uploadListeners.delete(key);
  };
}
function showUpload(key: string, snapshot: UploadSnapshot | null) {
  pendingInMemory.set(key, snapshot);
  for (const changed of uploadListeners.get(key) ?? []) changed();
}
function blocksUpload(key: string) {
  const receipt = pendingUpload(key);
  return !!receipt && !receipt.pending.rejected;
}
function beginUpload(key: string, pending: PendingAttachment) {
  if (!key || blocksUpload(key)) return false;
  try {
    // Before the POST, even a page reload must retain the sole original handle.
    sessionStorage.setItem(key, JSON.stringify(pending));
  } catch {
    return false;
  }
  showUpload(key, { pending, receiving: true });
  return true;
}
function settleUpload(key: string, expected: PendingAttachment, outcome: "unknown" | "rejected" | "clear") {
  const current = pendingUpload(key);
  if (
    !current ||
    current.pending.handle !== expected.handle ||
    current.pending.expectedRevision !== expected.expectedRevision
  )
    return;
  const pending = outcome === "rejected" ? { ...expected, rejected: true as const } : expected;
  if (outcome === "unknown") {
    // The persisted marker already exists; the receipt can now be checked by the user.
    showUpload(key, { pending, receiving: false });
    return;
  }
  try {
    if (outcome === "clear") {
      sessionStorage.removeItem(key);
      pendingInMemory.delete(key);
      for (const changed of uploadListeners.get(key) ?? []) changed();
      return;
    }
    sessionStorage.setItem(key, JSON.stringify(pending));
  } catch {
    // The previous persisted pending marker is conservative on a full reload.
    // A proven outcome can still be observed by this tab, without replaying it.
  }
  showUpload(key, outcome === "clear" ? null : { pending, receiving: false });
}

const emailAddress = z.email();
const emptyBody: Draft["body"] = { type: "doc", content: [{ type: "paragraph" }] };
const extensions = [StarterKit.configure({ link: { openOnClick: false, autolink: false } })];
const addressFields = [
  { key: "to", label: "收件人" },
  { key: "cc", label: "抄送" },
  { key: "bcc", label: "密送" },
] as const;
const attachmentError: Record<DraftAttachmentError, string> = {
  "too-large": "单个附件不能超过 25 MiB。",
  "draft-limit": "附件总大小或数量已达上限。",
  "source-missing": "所选文件已不存在，请重新选择。",
  interrupted: "附件导入中断，请重新选择。",
  conflict: "草稿已在别处更新，请重新打开后再处理附件。",
  unavailable: "当前工作台或 Vault 无法导入附件。",
  failed: "无法导入附件，请重试。",
};
const attachmentStatus = { ready: "已保存", missing: "文件缺失", corrupt: "文件已损坏", unreadable: "无法读取" };

function draftError(err: unknown) {
  if (err instanceof CapabilityError && err.code === "VERSION_CONFLICT")
    return "草稿已在别处更新。当前编辑仍保留，可先保存正文副本。";
  if (err instanceof CapabilityError && err.message === "输入不符合要求") return "请核对收件人及正文大小后重试。";
  if (err instanceof Error && (err instanceof CapabilityError || err.message.startsWith("请检查"))) return err.message;
  return "暂时无法确认操作结果，请重试或查看记录。";
}

function newDraftId() {
  const id = createRequestId();
  if (id.includes("-")) return id;
  const variant = ((Number.parseInt(id[16]!, 16) & 3) | 8).toString(16);
  return `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-${variant}${id.slice(17, 20)}-${id.slice(20)}`;
}

function sameContent(saved: Draft, outgoing: DraftContent) {
  const { accountId, to, cc, bcc, subject, body, reply, forward } = saved;
  return JSON.stringify({ accountId, to, cc, bcc, subject, body, reply, forward }) === JSON.stringify(outgoing);
}

export interface MailComposerLeave {
  check: ExitParticipant;
  canLeave(reason?: ExitRequest["reason"]): boolean;
  canClear(): boolean;
  version(): number;
}

export function MailComposer({
  presentation,
  draft,
  seed,
  inline = false,
  accounts,
  initialAccountId,
  readOnly,
  previousDelivery,
  priorDeliveryPending = false,
  onNavigate,
  registerLeaveGuard,
  onChanged,
  onSenderChange,
  onClose,
  onSent,
}: {
  presentation?: DialogPresentation;
  draft: Draft | null;
  seed?: DraftContent;
  inline?: boolean;
  accounts: MailAccount[];
  initialAccountId: string | null;
  readOnly: boolean;
  previousDelivery: boolean;
  priorDeliveryPending?: boolean;
  onNavigate?: ModuleProps["onNavigate"];
  registerLeaveGuard(guard: MailComposerLeave): () => void;
  onChanged(message: string): void;
  onSenderChange(accountId: string | null): void;
  onClose(): void;
  onSent(operationId: string): void;
}) {
  const engine = useEngine();
  const titleId = useId();
  const recipientsId = useId();
  const addressId = useId();
  const copiesId = useId();
  const form = useRef<HTMLFormElement>(null);
  const attachmentsId = useId();
  const senderControl = useRef<HTMLSelectElement>(null);
  const recipientControl = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const attachmentsGroup = useRef<HTMLElement>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const restoreAttachmentFocus = useRef(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const confirmedSendGeneration = useRef<number | null>(null);
  const cancelSend = useRef<HTMLButtonElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  /** 刚被服务端确认移除的附件：行高收起之后才真正离开列表，不弹确认（07 只管不可恢复的删除，未发送草稿的附件随时可重新添加）。 */
  const [departing, setDeparting] = useState<
    { row: NonNullable<DraftAttachmentState["attachments"]>[number]; index: number }[]
  >([]);
  const selection = useRef<AbortController | null>(null);
  const initial = draft ?? seed;
  const reply = initial?.reply;
  const [forward, setForward] = useState(initial?.forward);
  const forwarding = !!forward;
  const newTopic = !!seed && !reply && !forwarding;
  const [draftId] = useState(() => draft?.draftId ?? newDraftId());
  const uploadKey =
    engine.endpoint.host.kind === "browser"
      ? "huhu.mail.attachment." + JSON.stringify([engine.vaultId, engine.endpoint.host.draftScopeId, draftId])
      : "";
  const subscribeReceipt = useCallback((changed: () => void) => subscribeUpload(uploadKey, changed), [uploadKey]);
  const readReceipt = useCallback(() => pendingUpload(uploadKey), [uploadKey]);
  const uploadReceipt = useSyncExternalStore(subscribeReceipt, readReceipt, () => undefined);
  const unverified = uploadReceipt && !uploadReceipt.pending.rejected ? uploadReceipt : undefined;
  const [revision, setRevision] = useState(draft?.revision ?? null);
  const revisionRef = useRef(revision);
  const [attachments, setAttachments] = useState(draft?.attachments ?? []);
  const [accountId, setAccountId] = useState((initial ? initial.accountId : initialAccountId) ?? "");
  const [addresses, setAddresses] = useState({
    to: initial?.to.join(", ") ?? "",
    cc: initial?.cc.join(", ") ?? "",
    bcc: initial?.bcc.join(", ") ?? "",
  });
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [dirty, setDirty] = useState(!!seed);
  const dirtyRef = useRef(!!seed);
  const editGeneration = useRef(0);
  const retiredRef = useRef(false);
  const [retiredDraft, setRetiredDraft] = useState(false);
  // Controlled inputs update these fields in their actual event handlers. A guard
  // awaiting React's next render must never save an older render closure as a newer edit.
  const editedFields = useRef({ accountId, addresses, subject, forward });
  // React Activity can release Tiptap's effect-owned instance while retaining
  // this component. The current accepted editor snapshot is authoritative on
  // reactivation, not the initially opened revision.
  const body = useRef(initial?.body ?? emptyBody);
  const [editorError, setEditorError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachmentNotice, setAttachmentNotice] = useState("");
  const submission = useRef<AbortController | null>(null);
  const [recovery, setRecovery] = useState<RecoveredSubmission | undefined>(() =>
    draft && submissionPending(engine.vaultId, draftId, draft.revision)
      ? { state: "unknown", revision: draft.revision }
      : undefined,
  );
  const [busy, setBusy] = useState<
    "lookup" | "save" | "send" | "discard" | "prepare-attachment" | "attach" | "remove" | null
  >(null);
  const busyRef = useRef(false);
  const confirmedAction = useRef<"save" | "discard" | null>(null);
  const [discard, setDiscard] = useState<"discard" | "close" | null>(null);
  const [fieldError, setFieldError] = useState<{ name: "to" | "cc" | "bcc" | "subject"; message: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  // 抄送/密送默认收起，把首屏留给正文；已有内容时保持展开且不可收起，避免隐藏仍会发送的收件人。
  const [copiesOpen, setCopiesOpen] = useState(false);
  const copiesLocked = Boolean(addresses.cc || addresses.bcc);
  const copiesVisible = copiesOpen || copiesLocked;
  const [addressesOpen, setAddressesOpen] = useState(!reply || copiesLocked);
  const compactAddresses = inline && !readOnly && !copiesLocked;
  const addressesVisible = !compactAddresses || addressesOpen;
  useLayoutEffect(() => {
    if (!fieldError || busy) return;
    const field = form.current?.elements.namedItem(fieldError.name);
    if (field instanceof HTMLInputElement) field.focus();
  }, [fieldError, busy]);
  const setEdited = () => {
    editGeneration.current++;
    dirtyRef.current = true;
    setDirty(true);
    setError(null);
    setFieldError(null);
  };
  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: body.current as JSONContent,
    editable: !readOnly,
    enableContentCheck: true,
    onContentError: ({ editor: currentEditor }) => {
      currentEditor.setEditable(false, false);
      setEditorError(true);
    },
    onUpdate: ({ editor: currentEditor }) => {
      body.current = currentEditor.getJSON() as Draft["body"];
      setEdited();
    },
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "正文" } },
  });
  useEffect(() => {
    editor?.setEditable(!readOnly && !busy && !recovery && !editorError, false);
  }, [editor, readOnly, busy, recovery, editorError]);
  useLayoutEffect(() => {
    if (!inline) return;
    if (readOnly) title.current?.focus();
    else if (forwarding || newTopic) recipientControl.current?.focus();
    else if (!reply) senderControl.current?.focus();
  }, [inline, readOnly, reply, forwarding, newTopic]);
  useEffect(() => {
    if (reply && !readOnly) editor?.commands.focus("start");
  }, [editor, readOnly, reply]);
  useLayoutEffect(
    () => () => {
      const controller = selection.current;
      selection.current = null;
      controller?.abort();
    },
    [],
  );
  useLayoutEffect(() => {
    if (busy !== null || !restoreAttachmentFocus.current) return;
    restoreAttachmentFocus.current = false;
    if (document.activeElement !== document.body) return;
    const group = attachmentsGroup.current;
    (group?.querySelector<HTMLButtonElement>("button:not([disabled])") ?? group ?? recipientControl.current)?.focus();
  }, [busy, forward]);

  const picker = (host() as { mailDraftAttachments?: DesktopDraftAttachmentHost } | undefined)?.mailDraftAttachments;
  const canUpload = useHasCapability("mail.drafts.beginAttachmentUpload");
  const browserUpload = engine.endpoint.host.kind === "browser" && canUpload;
  const attachmentEnabled = !readOnly && !retiredDraft && (!!picker || browserUpload);
  function acceptDraftState(saved: DraftAttachmentState) {
    revisionRef.current = saved.revision;
    setRevision(saved.revision);
    setAttachments(saved.attachments ?? []);
  }

  function composingInput() {
    return !!editor && !editor.isDestroyed && editor.view.composing;
  }

  async function persist(signal?: AbortSignal) {
    if (!dirtyRef.current && revisionRef.current) return revisionRef.current;
    const generation = editGeneration.current;
    const { accountId, addresses, subject, forward } = editedFields.current;
    const seen = new Set<string>();
    const destination = (key: keyof typeof addresses) =>
      addresses[key]
        .split(/[,，;；\s]+/)
        .filter(Boolean)
        .map((address) => address.toLowerCase())
        .filter((address) => {
          if (seen.has(address)) return false;
          if (!emailAddress.safeParse(address).success) {
            const message = `请检查${addressFields.find((field) => field.key === key)?.label ?? ""}的邮箱地址。`;
            setAddressesOpen(true);
            setFieldError({ name: key, message });
            throw new Error(message);
          }
          seen.add(address);
          return true;
        });
    const outgoing = {
      accountId: accountId || null,
      to: destination("to"),
      cc: destination("cc"),
      bcc: destination("bcc"),
      subject,
      body: body.current,
      reply,
      forward,
    };
    let saved: Draft;
    try {
      saved = await engine.call<Draft>(
        "mail.drafts.save",
        { draftId, expectedRevision: revisionRef.current, draft: outgoing },
        { write: true, ...(signal && { signal }) },
      );
    } catch (error) {
      signal?.throwIfAborted();
      const current = await engine
        .call<{ draft: Draft | null }>("mail.drafts.get", { draftId }, signal ? { signal } : undefined)
        .catch(() => null);
      if (!current?.draft || current.draft.draftId !== draftId || !sameContent(current.draft, outgoing)) throw error;
      saved = current.draft;
    }
    signal?.throwIfAborted();
    if (saved.draftId !== draftId || !saved.revision) throw new Error("未收到原草稿保存回执。");
    acceptDraftState(saved);
    if (editGeneration.current === generation) {
      dirtyRef.current = false;
      setDirty(false);
    }
    return saved.revision;
  }

  async function addAttachment(file?: File) {
    if (
      blocksUpload(uploadKey) ||
      browserSessionLifetime(engine.endpoint)?.signal.aborted ||
      !attachmentEnabled ||
      retiredRef.current ||
      busyRef.current ||
      composingInput() ||
      (!picker && !file)
    )
      return;
    if (file && file.size > MAX_DRAFT_ATTACHMENT_BYTES) {
      setError(attachmentError["too-large"]);
      return;
    }
    const operationId = createRequestId();
    const controller = new AbortController();
    const { signal } = controller;
    const cancel = () => void picker?.cancel(operationId).catch(() => undefined);
    selection.current = controller;
    busyRef.current = true;
    setBusy("prepare-attachment");
    setError(null);
    setAttachmentNotice("");
    try {
      const expectedRevision = await persist(signal);
      signal.throwIfAborted();
      onChanged("");
      if (dirtyRef.current || composingInput()) {
        setError("保存期间有新编辑，请先保存最新草稿再添加附件。");
        return;
      }
      setBusy("attach");
      signal.addEventListener("abort", cancel, { once: true });
      const result = picker
        ? await picker.selectAndAdd({ operationId, vaultId: engine.vaultId, draftId, expectedRevision })
        : await uploadAttachment(file!, expectedRevision, signal);
      if (signal.aborted || result.status === "cancelled" || result.status === "unknown") return;
      if (result.status === "failed") setError(attachmentError[result.reason]);
      else if (result.draft.draftId !== draftId) setError(attachmentError.failed);
      else {
        acceptDraftState(result.draft);
        setAttachmentNotice(result.deduped ? "此附件已存在。" : "附件已保存。");
        onChanged("");
      }
    } catch (err) {
      if (!signal.aborted) setError(draftError(err));
    } finally {
      signal.removeEventListener("abort", cancel);
      if (selection.current === controller) {
        selection.current = null;
        if (signal.aborted)
          setAttachmentNotice(blocksUpload(uploadKey) ? "附件传输已中断，请核对原草稿。" : "附件上传已取消。");
        busyRef.current = false;
        restoreAttachmentFocus.current = true;
        setBusy(null);
      }
    }
  }

  async function uploadAttachment(
    file: File,
    expectedRevision: string,
    signal: AbortSignal,
  ): Promise<SelectDraftAttachmentResult | { status: "unknown" }> {
    const endpoint = engine.endpoint;
    const lifetime = browserSessionLifetime(endpoint);
    const { handle } = await engine.call<{ handle: string }>(
      "mail.drafts.beginAttachmentUpload",
      { draftId, expectedRevision, name: file.name, size: file.size },
      { write: true },
    );
    const pending = { handle, expectedRevision };
    let posted = false;
    let marked = false;
    const transfer = new AbortController();
    const interrupt = () => transfer.abort(signal.reason);
    const revoke = () => transfer.abort(lifetime?.signal.reason);
    const unknown = () => {
      settleUpload(uploadKey, pending, "unknown");
      return { status: "unknown" as const };
    };
    try {
      signal.throwIfAborted();
      lifetime?.signal.throwIfAborted();
      if (!beginUpload(uploadKey, pending))
        throw new CapabilityError("INTERNAL", "无法保留附件上传状态，或已有待核对的附件，请检查后重试。");
      marked = true;
      signal.addEventListener("abort", interrupt, { once: true });
      lifetime?.signal.addEventListener("abort", revoke, { once: true });
      signal.throwIfAborted();
      lifetime?.signal.throwIfAborted();
      let response: Response;
      try {
        posted = true;
        response = await fetch(new URL(`/api/v1/mail/attachments/${encodeURIComponent(handle)}`, endpoint.baseUrl), {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          redirect: "error",
          credentials: "same-origin",
          body: file,
          signal: transfer.signal,
        });
      } catch {
        // After POST even a local abort or unmount cannot prove the server did not commit.
        return unknown();
      }
      if (response.status === 401) {
        // Freeze before reading the body, but detach this response's original transfer.
        signal.removeEventListener("abort", interrupt);
        lifetime?.signal.removeEventListener("abort", revoke);
        lifetime?.abort();
      }
      const result = CapabilityResultSchema.safeParse(await response.json().catch(() => null));
      if (!result.success) return unknown();
      if (!result.data.ok) {
        const { code, message, details } = result.data.error;
        if (details?.["handle"] !== handle || details["outcome"] !== "rejected") return unknown();
        // Retain the definite rejection for the matching draft when the editor is gone.
        const inactive = signal.aborted || lifetime?.signal.aborted;
        settleUpload(uploadKey, pending, inactive ? "rejected" : "clear");
        if (response.status === 401)
          throw new CapabilityError("UNAUTHENTICATED", "浏览器会话已失效，本次附件上传未提交。", details);
        throw new CapabilityError(code, message, details);
      }
      const saved = result.data.data as SelectDraftAttachmentResult | null;
      if (!response.ok || saved?.status !== "attached" || saved.draft?.draftId !== draftId || !saved.draft.revision)
        return unknown();
      // A revoked/detached editor cannot accept a late draft version. Let the next
      // authenticated composer check the original receipt against its current draft.
      if (signal.aborted || lifetime?.signal.aborted) return unknown();
      settleUpload(uploadKey, pending, "clear");
      return saved;
    } finally {
      signal.removeEventListener("abort", interrupt);
      lifetime?.signal.removeEventListener("abort", revoke);
      // Cancel only an unused registration while this exact session is still active.
      // Never ask the revoked session, or cancel an upload whose POST outcome is unknown.
      if (!posted && marked) settleUpload(uploadKey, pending, "clear");
      if (!posted && !lifetime?.signal.aborted)
        await engine
          .call("mail.drafts.cancelAttachmentUpload", { handle }, { write: true, signal: AbortSignal.timeout(5_000) })
          .catch(() => undefined);
    }
  }

  async function removeAttachment(digest: string) {
    if (readOnly || retiredRef.current || busyRef.current || !revisionRef.current) return;
    busyRef.current = true;
    setBusy("remove");
    setError(null);
    setAttachmentNotice("");
    try {
      const index = attachments.findIndex((row) => row.digest === digest);
      const saved = await engine.call<Draft>(
        "mail.drafts.removeAttachment",
        { draftId, digest, expectedRevision: revisionRef.current },
        { write: true },
      );
      acceptDraftState(saved);
      if (index >= 0) setDeparting((rows) => [...rows, { row: attachments[index]!, index }]);
      setAttachmentNotice("附件已移除。");
      onChanged("");
    } catch (err) {
      setError(draftError(err));
    } finally {
      busyRef.current = false;
      restoreAttachmentFocus.current = true;
      setBusy(null);
    }
  }

  async function lookup(revision: string, signal: AbortSignal) {
    setBusy("lookup");
    const result = await recoverSubmission(engine, draftId, revision, signal);
    if (signal.aborted) return;
    if (result.state !== "unknown") markSubmission(engine.vaultId, draftId, revision, false);
    setRecovery(result);
    if (result.state === "committed" && !dirtyRef.current && !composingInput()) onSent(result.operationId);
    else onChanged("");
  }

  async function recheck() {
    const signal = submission.current?.signal;
    if (!signal || signal.aborted || busyRef.current || !recovery) return;
    busyRef.current = true;
    try {
      await lookup(recovery.revision, signal);
    } finally {
      if (!signal.aborted) {
        busyRef.current = false;
        setBusy(null);
      }
    }
  }

  const resumeLookup = useEffectEvent(() => {
    if (recovery?.state === "unknown") void recheck();
  });
  useLayoutEffect(() => {
    const controller = new AbortController();
    submission.current = controller;
    resumeLookup();
    return () => {
      controller.abort();
      submission.current = null;
      busyRef.current = false;
    };
  }, [engine, draftId]);

  async function run(action: "save" | "send" | "discard", close = false) {
    const signal = submission.current?.signal;
    if (retiredRef.current) {
      // Only another explicit discard of the retained late input may close the
      // editor. The original server draft is retired: never retry its ID.
      if (action === "discard" && !busyRef.current && !composingInput()) {
        onClose();
        return true;
      }
      return false;
    }
    if (
      !signal ||
      signal.aborted ||
      busyRef.current ||
      readOnly ||
      composingInput() ||
      (revisionRef.current && submissionPending(engine.vaultId, draftId, revisionRef.current)) ||
      browserSessionLifetime(engine.endpoint)?.signal.aborted ||
      (action === "send" && (blocksUpload(uploadKey) || previousDelivery || priorDeliveryPending)) ||
      (action === "discard" && blocksUpload(uploadKey)) ||
      (recovery && (recovery.state === "unknown" || action !== "save"))
    )
      return false;
    busyRef.current = true;
    setBusy(action);
    setError(null);
    try {
      if (action === "discard") {
        const generation = editGeneration.current;
        if (revisionRef.current) {
          const receipt = await engine.call<{ draftId: string; discarded: boolean }>(
            "mail.drafts.discard",
            { draftId, expectedRevision: revisionRef.current },
            { write: true, signal },
          );
          if (receipt.draftId !== draftId || !receipt.discarded) throw new Error("未收到原草稿丢弃回执。");
        }
        if (signal.aborted) return false;
        onChanged("草稿已丢弃");
        if (editGeneration.current !== generation || composingInput()) {
          // The user's confirmed discard concerns the earlier snapshot. Keep
          // newer input visible, without retrying the now retired server ID.
          retiredRef.current = true;
          setRetiredDraft(true);
          return false;
        }
        onClose();
        return true;
      }
      const expectedRevision = await persist(signal);
      if (signal.aborted) return false;
      if (dirtyRef.current || composingInput()) {
        // The receipt is real, but only for the earlier snapshot. Keep the latest
        // edit and original draft ID/revision for an explicit next save.
        onChanged("");
        setError("保存期间有新编辑，请再次保存最新草稿。");
        return false;
      }
      if (action === "send") {
        if (blocksUpload(uploadKey) || browserSessionLifetime(engine.endpoint)?.signal.aborted) return false;
        markSubmission(engine.vaultId, draftId, expectedRevision, true);
        if (!submissionPersisted(engine.vaultId, draftId, expectedRevision)) {
          // Do not dispatch a request whose original identity cannot survive
          // loss of the current renderer. No server operation was sent.
          markSubmission(engine.vaultId, draftId, expectedRevision, false);
          setError("无法保留原投递标识，本次邮件未提交。");
          onChanged("");
          return false;
        }
        let receipt: { operationId: string };
        try {
          receipt = await engine.call<{ operationId: string }>(
            "mail.outbox.submit",
            { draftId, expectedRevision },
            { write: true, signal },
          );
          if (signal.aborted) return false;
          if (!receipt?.operationId) throw new Error("未收到投递记录标识。");
        } catch (error) {
          if (signal.aborted) return false;
          if (!outcomeUncertain(error)) {
            markSubmission(engine.vaultId, draftId, expectedRevision, false);
            throw error;
          }
          setRecovery({ state: "unknown", revision: expectedRevision });
          await lookup(expectedRevision, signal);
          return false;
        }
        markSubmission(engine.vaultId, draftId, expectedRevision, false);
        if (dirtyRef.current || composingInput()) {
          // The original submission already has its receipt. Never replay it or
          // close over the newer edit; retain the original delivery identity.
          setRecovery({ state: "committed", revision: expectedRevision, operationId: receipt.operationId });
          onChanged("");
          return false;
        }
        onSent(receipt.operationId);
      } else {
        onChanged("草稿已保存");
        if (close) onClose();
      }
      return true;
    } catch (err) {
      if (signal.aborted) return false;
      if (action === "send") onChanged("");
      setError(draftError(err));
      return false;
    } finally {
      if (!signal.aborted) {
        busyRef.current = false;
        setBusy(null);
      }
    }
  }

  function unknownReceipt() {
    const revision = revisionRef.current;
    return {
      upload: blocksUpload(uploadKey),
      receivingUpload: pendingUpload(uploadKey)?.receiving === true,
      submission: revision ? submissionPending(engine.vaultId, draftId, revision) : false,
    };
  }

  function canLeave(reason?: ExitRequest["reason"]) {
    if (dirtyRef.current || retiredRef.current || busyRef.current || composingInput()) return false;
    const unknown = unknownReceipt();
    if (unknown.receivingUpload) return false;
    if (!unknown.upload && !unknown.submission) return true;
    // A durable draft and its original operation marker are recoverable after
    // Activity parking/eviction. A window exit cannot rely on memory-only receipts.
    const revision = revisionRef.current;
    if (!revision) return false;
    if (reason === "window") {
      if (unknown.submission && !submissionPersisted(engine.vaultId, draftId, revision)) return false;
      // Browser attachment journals are deliberately scoped to the same tab.
      // They cannot promise recovery across a closed window or new process.
      if (unknown.upload) return false;
    }
    return true;
  }

  useLayoutEffect(() => {
    const check: ExitParticipant = async (request) => {
      if (request.signal.aborted || composingInput()) return false;
      if (busy === "attach") selection.current?.abort();
      if (busyRef.current) return false;
      if (!dirtyRef.current) return canLeave(request.reason);
      return run("save");
    };
    return registerLeaveGuard({
      check,
      canLeave,
      canClear: () => {
        const unknown = unknownReceipt();
        return canLeave() && !unknown.upload && !unknown.submission;
      },
      version: () => editGeneration.current,
    });
  });

  function close() {
    if (busy === "attach") selection.current?.abort();
    if (busyRef.current || composingInput()) return;
    if (dirtyRef.current) {
      if (!readOnly) void run("save", true);
      else setError("当前 Vault 为只读，尚未保存的编辑仍保留。");
    } else if (canLeave()) onClose();
  }

  const sender = accounts.find((account) => account.accountId === accountId);
  const canSend = sender?.definition.settings.smtpEnabled && sender.authState["account-password"] === "configured";
  const shownAttachments = departing.reduce(
    (rows, { row, index }) => (rows.some(({ digest }) => digest === row.digest) ? rows : rows.toSpliced(index, 0, row)),
    attachments,
  );
  const attachmentIssue = attachments.some(({ state }) => state !== "ready");
  const missingSource = missingForwardAttachments(
    forward,
    attachments.filter(({ state }) => state === "ready"),
  );
  const originalAttachments = (forward?.sourceAttachments ?? []).flatMap((item, index) => {
    if (forward?.omitted.includes(index)) return [];
    if (item.available ? revision !== null : !missingSource.includes(item)) return [];
    return [{ ...item, index }];
  });
  const senderOptions = accounts.filter((account) =>
    reply ? account.accountId === accountId : account.definition.settings.smtpEnabled,
  );
  const senderInList = senderOptions.some((account) => account.accountId === accountId);
  const blocked =
    !!unverified ||
    !!recovery ||
    retiredDraft ||
    priorDeliveryPending ||
    editorError ||
    !canSend ||
    previousDelivery ||
    attachmentIssue ||
    missingSource.length > 0;

  function send() {
    if (
      blocked ||
      blocksUpload(uploadKey) ||
      retiredRef.current ||
      busyRef.current ||
      readOnly ||
      composingInput() ||
      browserSessionLifetime(engine.endpoint)?.signal.aborted ||
      (revisionRef.current && submissionPending(engine.vaultId, draftId, revisionRef.current))
    )
      return;
    const invalidAddress = addressFields.find(({ key }) =>
      addresses[key].split(/[,，;；\s]+/).some((address) => address && !emailAddress.safeParse(address).success),
    );
    const problem = invalidAddress
      ? ({ name: invalidAddress.key, message: `请检查${invalidAddress.label}的邮箱地址。` } as const)
      : !Object.values(addresses).some((value) => /[^,，;；\s]/.test(value))
        ? ({ name: "to", message: "请填写收件人。" } as const)
        : !subject.trim()
          ? ({ name: "subject", message: "请填写主题。" } as const)
          : null;
    if (problem) {
      setAddressesOpen(true);
      setFieldError(problem);
      return;
    }
    confirmedSendGeneration.current = editGeneration.current;
    setConfirmSend(true);
  }

  function requestClose() {
    if (busy === "attach") close();
    else if (busyRef.current || composingInput()) return;
    else if (dirtyRef.current) {
      if (!readOnly && recovery?.state !== "unknown") setDiscard("close");
      else setError("尚未保存的编辑仍保留，请先恢复写入或原投递状态。");
    } else if (canLeave()) onClose();
  }

  function omitSourceAttachment(index: number) {
    if (!forward || readOnly || busyRef.current) return;
    restoreAttachmentFocus.current = true;
    const next = { ...forward, omitted: [...forward.omitted, index] };
    editedFields.current.forward = next;
    setForward(next);
    setEdited();
  }

  function applyLink() {
    try {
      const url = new URL(link?.trim() ?? "");
      if (!["https:", "http:", "mailto:"].includes(url.protocol)) throw new Error();
      editor?.chain().focus().setLink({ href: url.href }).run();
      setLink(null);
    } catch {
      setError("请输入有效的 HTTPS、HTTP 或 mailto 链接。");
    }
  }

  function addressField({ key, label }: (typeof addressFields)[number]) {
    return (
      <MailField
        key={key}
        label={label}
        {...(fieldError?.name === key && { error: fieldError.message, errorId: `${recipientsId}-error` })}
        control={(id) => (
          <input
            id={id}
            ref={key === "to" ? recipientControl : undefined}
            name={key}
            inputMode="email"
            aria-invalid={fieldError?.name === key || undefined}
            aria-describedby={fieldError?.name === key ? `${recipientsId} ${recipientsId}-error` : recipientsId}
            autoCapitalize="none"
            spellCheck={false}
            value={addresses[key]}
            onChange={(e) => {
              const next = { ...editedFields.current.addresses, [key]: e.target.value };
              editedFields.current.addresses = next;
              setAddresses(next);
              setEdited();
            }}
          />
        )}
      />
    );
  }

  const [primaryAddress, ...copyAddresses] = addressFields;
  const composerTitle = reply
    ? reply.mode === "reply-all"
      ? "回复全部"
      : "回复邮件"
    : forward
      ? "转发邮件"
      : newTopic
        ? "新话题"
        : "写信";
  const formContent = (
    <>
      <form
        ref={form}
        className={inline ? "hu-mail-form" : "hu-mail-form hu-mail-compose-window"}
        aria-labelledby={titleId}
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        onKeyDownCapture={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (
            event.key === "Enter" &&
            (event.metaKey || event.ctrlKey) &&
            event.target instanceof Element &&
            event.target.closest("[contenteditable]")
          ) {
            event.preventDefault();
            event.stopPropagation();
            send();
          }
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") {
            event.preventDefault();
          } else if (inline && event.key === "Escape" && !discard) {
            event.preventDefault();
            requestClose();
          }
        }}
      >
        <header className="hu-mail-row hu-mail-spread">
          <h2 id={titleId} ref={title} tabIndex={-1} className={inline ? undefined : "hu-mail-visually-hidden"}>
            {composerTitle}
          </h2>
          <Button variant="ghost" disabled={busy !== null && busy !== "attach"} onClick={requestClose}>
            关闭写信
          </Button>
        </header>
        {reply && <p className="hu-mail-help">回复原邮件「{reply.subject || "无主题"}」，发件人沿用来源邮箱。</p>}
        {forward && <p className="hu-mail-help">转发原邮件「{forward.subject || "无主题"}」</p>}
        {readOnly && <Banner>当前 Vault 为只读，草稿可查看。</Banner>}
        {recovery?.state === "unknown" && (
          <Banner
            action={
              <Button type="button" disabled={!!busy} loading={busy === "lookup"} onClick={() => void recheck()}>
                回查投递状态
              </Button>
            }
          >
            <span role="status">发信结果待核实，草稿已保留。请联网回查，避免重复发送。</span>
          </Banner>
        )}
        {recovery?.state === "committed" && (
          <Banner
            action={
              <Button type="button" disabled={dirty || !!busy} onClick={() => onSent(recovery.operationId)}>
                查看投递记录
              </Button>
            }
          >
            原邮件已提交；后续编辑没有随该次投递发送，请先保存草稿的新内容。
          </Banner>
        )}
        {recovery && "failed" in recovery && (
          <Banner
            action={
              <Button type="button" disabled={dirty || !!busy} onClick={() => onSent(recovery.operationId)}>
                {recovery.retryable && !readOnly ? "前往发件箱重试未投递地址" : "查看投递记录"}
              </Button>
            }
          >
            <span role="status">
              {recovery.state === "partial" ? "部分收件人未投递" : "已确认未投递"}。{recovery.failed.join("、")}
            </span>
          </Banner>
        )}
        {retiredDraft && (
          <Banner tone="danger">原稿已丢弃；后到编辑仍保留，请复制需要的内容并另建草稿，勿再次保存原稿。</Banner>
        )}
        {priorDeliveryPending && <Banner>正在核对原草稿的投递记录，请稍候。</Banner>}
        {!recovery && previousDelivery && (
          <Banner>这份草稿已有投递记录。请在发件箱核对或重试明确未投递的收件人。</Banner>
        )}
        {sender && !canSend && (
          <Banner>
            {sender.definition.settings.smtpEnabled
              ? "发件邮箱需要重新配置凭据。"
              : sender.definition.oauth?.route === "graph" && sender.definition.oauth.graphSend === false
                ? "Microsoft Graph 未授予当前凭据 Mail.Send 权限。"
                : reply
                  ? "原邮箱只接收邮件，回复可以保存为草稿。"
                  : "该账号只接收邮件。请选择可发送的发件人。"}
          </Banner>
        )}
        {reply && !sender && <Banner>此回复的来源邮箱当前不可用。</Banner>}
        {unverified && (
          <Banner
            action={
              <Button
                type="button"
                disabled={!!busy || unverified.receiving || browserSessionLifetime(engine.endpoint)?.signal.aborted}
                onClick={() => {
                  if (!unverified.receiving && !browserSessionLifetime(engine.endpoint)?.signal.aborted)
                    settleUpload(uploadKey, unverified.pending, "clear");
                }}
              >
                已核对附件
              </Button>
            }
          >
            <span role="alert">附件上传结果未知。请先刷新并核对原草稿的附件状态，勿盲目重传。</span>
          </Banner>
        )}
        {uploadReceipt?.pending.rejected && (
          <Banner
            action={
              <Button
                type="button"
                onClick={() => {
                  if (!browserSessionLifetime(engine.endpoint)?.signal.aborted)
                    settleUpload(uploadKey, uploadReceipt.pending, "clear");
                }}
              >
                知道了
              </Button>
            }
          >
            <span role="status">本次附件上传未提交。请核对原草稿后再选择附件。</span>
          </Banner>
        )}
        {error && <Banner tone="danger">{error}</Banner>}
        <div className="hu-mail-compose-content">
          <fieldset className="hu-mail-fields" disabled={readOnly || !!recovery || busy !== null}>
            <legend className="hu-mail-visually-hidden">邮件内容</legend>
            {compactAddresses && (
              <div className="hu-mail-row">
                <Button
                  variant="ghost"
                  icon={addressesVisible ? ChevronDown : ChevronRight}
                  aria-expanded={addressesVisible}
                  aria-controls={addressId}
                  onClick={() => setAddressesOpen(!addressesOpen)}
                >
                  发件人、收件人和主题
                </Button>
                {!addressesVisible && (
                  <span className="hu-mail-help">
                    {sender?.definition.settings.email || "未选发件人"} → {addresses.to || "未填收件人"} ·{" "}
                    {subject || "未填写主题"}
                  </span>
                )}
              </div>
            )}
            <div id={addressId} hidden={!addressesVisible}>
              <div className="hu-mail-address-fields">
                <MailField
                  label="发件人"
                  control={(id) => (
                    <Select
                      id={id}
                      ref={senderControl}
                      name="accountId"
                      disabled={!!reply}
                      value={accountId}
                      onChange={(e) => {
                        editedFields.current.accountId = e.target.value;
                        setAccountId(e.target.value);
                        onSenderChange(e.target.value || null);
                        setEdited();
                      }}
                    >
                      {!reply && <option value="">稍后选择发件人</option>}
                      {accountId && !senderInList && (
                        <option value={accountId} disabled>
                          {sender?.definition.settings.email ?? "原邮箱不可用"}
                        </option>
                      )}
                      {senderOptions.map(({ accountId, definition: { settings } }) => (
                        <option key={accountId} value={accountId}>
                          {settings.label ? `${settings.label} · ` : ""}
                          {settings.email}
                        </option>
                      ))}
                    </Select>
                  )}
                />
                <p id={recipientsId} className="hu-mail-help">
                  多个邮箱地址用逗号分隔。
                </p>
                {addressField(primaryAddress)}
                <span className="hu-mail-copies-toggle">
                  <Button
                    variant="ghost"
                    icon={copiesVisible ? ChevronDown : ChevronRight}
                    aria-expanded={copiesVisible}
                    aria-controls={copiesId}
                    disabled={copiesLocked}
                    onClick={() => setCopiesOpen(!copiesOpen)}
                  >
                    抄送 / 密送
                  </Button>
                </span>
                <div id={copiesId} className="hu-mail-addresses" hidden={!copiesVisible}>
                  {copiesVisible && copyAddresses.map(addressField)}
                </div>
                <MailField
                  label="主题"
                  {...(fieldError?.name === "subject" && {
                    error: fieldError.message,
                    errorId: `${recipientsId}-error`,
                  })}
                  control={(id) => (
                    <input
                      id={id}
                      name="subject"
                      aria-invalid={fieldError?.name === "subject" || undefined}
                      aria-describedby={fieldError?.name === "subject" ? `${recipientsId}-error` : undefined}
                      value={subject}
                      maxLength={8192}
                      onChange={(e) => {
                        editedFields.current.subject = e.target.value;
                        setSubject(e.target.value);
                        setEdited();
                      }}
                    />
                  )}
                />
              </div>
            </div>
            <div className="hu-mail-row" aria-label="正文格式" role="group">
              <Button disabled={editorError || !editor} onClick={() => editor?.chain().focus().toggleBold().run()}>
                粗体
              </Button>
              <Button
                disabled={editorError || !editor}
                onClick={() => setLink(link === null ? "" : null)}
                aria-expanded={link !== null}
              >
                添加链接
              </Button>
            </div>
            {link !== null && (
              <div className="hu-mail-row">
                <MailField
                  label="链接地址"
                  control={(id) => <input id={id} name="link" value={link} onChange={(e) => setLink(e.target.value)} />}
                />
                <Button onClick={applyLink}>插入链接</Button>
              </div>
            )}
            {editorError && <Banner>此草稿的正文格式无法在当前编辑器中修改，原正文仍保留。</Banner>}
            <EditorContent className="hu-mail-editor" editor={editor} />
            {(attachments.length > 0 || originalAttachments.length > 0 || !readOnly) && (
              <section
                className="hu-mail-attachments"
                aria-labelledby={attachmentsId}
                tabIndex={-1}
                ref={attachmentsGroup}
              >
                <div className="hu-mail-row">
                  <h3 id={attachmentsId}>附件</h3>
                  {attachmentEnabled && (
                    <Button
                      type="button"
                      disabled={!!unverified}
                      loading={busy === "prepare-attachment" || busy === "attach"}
                      onClick={() => (picker ? void addAttachment() : attachmentInput.current?.click())}
                    >
                      添加附件
                    </Button>
                  )}
                  {attachmentEnabled && !picker && (
                    <input
                      ref={attachmentInput}
                      type="file"
                      hidden
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void addAttachment(file);
                      }}
                    />
                  )}
                  <span className="hu-mail-help" role="status">
                    {attachmentNotice}
                  </span>
                </div>
                {!readOnly && !attachmentEnabled && <p className="hu-mail-help">当前连接未提供附件选择或上传。</p>}
                {shownAttachments.length > 0 && (
                  <ul aria-label="已有附件" role="list">
                    {shownAttachments.map(({ digest, name, size, state }) => (
                      <CollapsibleRow
                        as="li"
                        key={digest}
                        className="hu-mail-row"
                        collapsing={!attachments.some((row) => row.digest === digest)}
                        onCollapsed={() => setDeparting((rows) => rows.filter(({ row }) => row.digest !== digest))}
                      >
                        <span>
                          {name} · {mailSize(size)} · {attachmentStatus[state]}
                        </span>
                        {!readOnly && (
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label={`移除附件 ${name}`}
                            disabled={busy !== null}
                            onClick={() => void removeAttachment(digest)}
                          >
                            移除
                          </Button>
                        )}
                      </CollapsibleRow>
                    ))}
                  </ul>
                )}
                {originalAttachments.length > 0 && (
                  <ul aria-label="原邮件附件" role="list">
                    {originalAttachments.map(({ name, available, index }) => (
                      <li className="hu-mail-row" key={index}>
                        <span>
                          {name} · {available ? "保存后携带" : "仅显示文件名，暂未下载"}
                        </span>
                        {!readOnly && (
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label={`不转发 ${name}`}
                            onClick={() => omitSourceAttachment(index)}
                          >
                            不转发
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </fieldset>
        </div>
        {/* Outside the busy fieldset, which would otherwise disable it during the upload it cancels. */}
        {!picker && busy === "attach" && (
          <Button type="button" onClick={() => selection.current?.abort()}>
            取消上传
          </Button>
        )}
        {attachmentIssue && <Banner>请先处理无法读取的附件。</Banner>}
        {missingSource.length > 0 && <Banner>请补选同名文件，或选择不转发未下载的附件。</Banner>}
        <footer className="hu-mail-row hu-mail-compose-actions">
          <Button
            disabled={
              readOnly ||
              retiredDraft ||
              busy !== null ||
              recovery?.state === "unknown" ||
              (!dirty && revision !== null)
            }
            loading={busy === "save"}
            onClick={() => void run("save")}
          >
            保存草稿
          </Button>
          <Button
            variant="danger"
            disabled={readOnly || !!recovery || !!unverified || busy !== null}
            onClick={() => setDiscard("discard")}
          >
            丢弃
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={readOnly || busy !== null || !!blocked}
            loading={busy === "send"}
          >
            发送邮件
          </Button>
        </footer>
      </form>
      <MailDraftPlans
        key={draftId}
        draftId={draftId}
        revision={dirty ? null : revision}
        writable={
          !readOnly && !busy && !recovery && !retiredDraft && !priorDeliveryPending && !previousDelivery && !unverified
        }
        onNavigate={onNavigate}
      />
    </>
  );
  return (
    <>
      {inline ? (
        <section className={`hu-mail-compose ${controlMotion.fadeIn}`} aria-labelledby={titleId}>
          {formContent}
        </section>
      ) : (
        <Dialog
          {...(presentation ?? { open: true })}
          title={composerTitle}
          wide
          compact
          testId="mail-composer-dialog"
          onClose={requestClose}
          {...(readOnly
            ? { initialFocusRef: title }
            : forwarding || newTopic
              ? { initialFocusRef: recipientControl }
              : {})}
        >
          {formContent}
        </Dialog>
      )}
      <DialogPresence>
        {(confirmation) =>
          confirmSend && (
            <Dialog
              {...confirmation}
              title="发送这封邮件？"
              initialFocusRef={cancelSend}
              onClose={() => setConfirmSend(false)}
              actions={
                <>
                  <Button ref={cancelSend} onClick={() => setConfirmSend(false)}>
                    取消发送
                  </Button>
                  <Button
                    variant="primary"
                    disabled={readOnly || busy !== null || !!blocked}
                    onClick={() => {
                      if (blocked || busyRef.current || readOnly) return;
                      setConfirmSend(false);
                      if (confirmedSendGeneration.current !== editGeneration.current || composingInput()) {
                        setError("确认发送后又有新编辑，请核对后重新确认。");
                        return;
                      }
                      void run("send");
                    }}
                  >
                    确认发送
                  </Button>
                </>
              }
            >
              <dl className="hu-mail-summary">
                <dt>发件人</dt>
                <dd>{sender?.definition.settings.email ?? "原邮箱不可用"}</dd>
                {addressFields.map(({ key, label }) =>
                  addresses[key].trim() ? (
                    <Fragment key={key}>
                      <dt>{label}</dt>
                      <dd>{addresses[key]}</dd>
                    </Fragment>
                  ) : null,
                )}
                <dt>主题</dt>
                <dd>{subject}</dd>
                <dt>附件</dt>
                <dd>{attachments.length + originalAttachments.length} 个</dd>
              </dl>
              {blocked && <Banner>当前无法发送，请返回写信页核对邮箱和草稿状态。</Banner>}
            </Dialog>
          )
        }
      </DialogPresence>
      <DialogPresence
        afterClose={() => {
          const action = confirmedAction.current;
          confirmedAction.current = null;
          if (action === "save") close();
          if (action === "discard") void run("discard");
        }}
      >
        {(presentation) =>
          discard && (
            <Dialog
              {...presentation}
              title="丢弃草稿？"
              description="本机的草稿将被丢弃。"
              initialFocusRef={keepEditing}
              onClose={() => setDiscard(null)}
              actions={
                <>
                  <Button ref={keepEditing} onClick={() => setDiscard(null)}>
                    继续编辑
                  </Button>
                  {discard === "close" && (
                    <Button
                      disabled={retiredDraft || recovery?.state === "unknown"}
                      onClick={() => {
                        confirmedAction.current = "save";
                        setDiscard(null);
                      }}
                    >
                      保存草稿并关闭
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    onClick={() => {
                      confirmedAction.current = "discard";
                      setDiscard(null);
                    }}
                  >
                    丢弃草稿
                  </Button>
                </>
              }
            >
              已提交的投递记录仍可在发件箱查看。
            </Dialog>
          )
        }
      </DialogPresence>
    </>
  );
}
