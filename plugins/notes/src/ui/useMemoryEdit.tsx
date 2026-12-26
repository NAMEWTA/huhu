import { decodeKnowledgeRef, type KnowledgeReadItem, type KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Button, Field, FormDialog } from "@huhu/ui";
import { buildDiffRows } from "@huhu/ui/diff-model";
import { type useWorkbenchTimeZone, CapabilityError, type useEngine, type useQueryClient } from "@huhu/workbench";
import { useId, useState } from "react";
import { TimeQueryField } from "./KnowledgeLifecycle.js";
import { type Details, message, type ScopeFields, scopeFields } from "./knowledge-memory-view-model.js";

export function useMemoryEdit({
  api,
  qc,
  zone,
  value,
  reference,
  writable,
  replacement,
  prior,
  select,
  notice,
  setLatest,
}: {
  api: ReturnType<typeof useEngine>;
  qc: ReturnType<typeof useQueryClient>;
  zone: ReturnType<typeof useWorkbenchTimeZone>["zone"];
  value: Details | undefined;
  reference: KnowledgeRef;
  writable: boolean;
  replacement: boolean;
  prior: Details | undefined;
  select(ref: KnowledgeRef | undefined): void;
  notice(text: string): void;
  setLatest(current: Details): void;
}) {
  const [editing, edit] = useState(false);
  const [effective, setEffective] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [coexist, setCoexist] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<KnowledgeReadItem["applicability"]["scope"]>({});
  const [conflict, setConflict] = useState(false);
  const id = useId();
  const candidate = value?.trust.status === "candidate";
  async function write(capability: string, input: object) {
    if (!value || !writable || busy) return;
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const output = await api.call<{ ref?: KnowledgeRef }>(
        capability,
        { ref: value.ref, expectedRevision: value.revision, ...input },
        { write: true },
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] }),
        qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.context.get"] }),
      ]);
      notice(
        capability === "memory.correct"
          ? "已保存更正。"
          : capability === "memory.core.remove"
            ? "已移出核心，记忆仍可检索。"
            : "action" in input && input.action === "reject"
              ? "候选已拒绝。"
              : "候选已接纳。",
      );
      select(output.ref);
    } catch (failure) {
      setError(message(failure));
      setConflict(failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT");
    } finally {
      setBusy(false);
    }
  }

  const beginEdit = () => {
    if (!value) return;
    setDraft(value.content ?? "");
    setScope(value.applicability.scope);
    edit(true);
  };
  const dismissEdit = () => {
    if (busy) return;
    edit(false);
    setConflict(false);
    setError(null);
  };
  const review = (resolution: "keep" | "replace" | undefined, modified = false) => {
    if (!value) return;
    void write("memory.review", {
      action: "accept",
      ...(resolution && { resolution }),
      ...(modified &&
        value.memoryType && {
          edit: {
            statement: draft,
            type: value.memoryType,
            scope,
            sourceRefs: value.sourceRefs,
            validFrom: value.time.validFrom,
            validTo: value.time.validTo,
          },
        }),
    });
  };
  const comparison = candidate && prior?.content && value?.content ? diff(prior.content, value.content) : undefined;
  const editDialog = (
    <DialogPresence>
      {(presentation) =>
        writable &&
        editing &&
        value && (
          <FormDialog
            {...presentation}
            title={candidate ? "修改后接纳候选" : "更正记忆"}
            onClose={dismissEdit}
            error={error}
            onSubmit={(event) => {
              event.preventDefault();
              if (!candidate && effective && !zone) return;
              if (candidate) review(replacement ? (coexist ? "keep" : "replace") : undefined, true);
              else
                void write("memory.correct", {
                  statement: draft,
                  reason: reason.trim(),
                  resolution: coexist ? "coexist" : "correct",
                  scope,
                  ...(effective && { validFrom: effective }),
                });
            }}
            actions={(form) => (
              <>
                <Button disabled={busy} onClick={dismissEdit}>
                  放弃草稿
                </Button>
                <Button
                  variant="primary"
                  form={form}
                  type="submit"
                  loading={busy}
                  disabled={conflict || !draft.trim() || (!candidate && (!reason.trim() || (!!effective && !zone)))}
                >
                  {candidate ? "接纳修改稿" : "保存更正"}
                </Button>
              </>
            )}
            main={
              <>
                <Field label={candidate ? "候选编辑稿" : "更正草稿"} htmlFor={id + "-draft"}>
                  <textarea
                    className="hu-input"
                    id={id + "-draft"}
                    rows={5}
                    required
                    maxLength={8000}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                </Field>
                {!candidate && (
                  <Field label="更正原因" htmlFor={id + "-reason"}>
                    <input
                      id={id + "-reason"}
                      className="hu-input"
                      required
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </Field>
                )}
              </>
            }
            aside={
              <>
                {!candidate && <TimeQueryField label="更正当时有效" value={effective} set={setEffective} />}
                <div className="notes-knowledge-fields">
                  {(Object.keys(scopeFields) as (keyof ScopeFields)[]).map((key) => (
                    <Field key={key} label={scopeFields[key]} htmlFor={id + key}>
                      <input
                        className="hu-input"
                        id={id + key}
                        value={scope[key] ?? ""}
                        onChange={(event) => {
                          const { [key]: _current, ...other } = scope;
                          setScope(event.target.value.trim() ? { ...other, [key]: event.target.value } : other);
                        }}
                      />
                    </Field>
                  ))}
                </div>
                {(!candidate || replacement) && (
                  <label className="notes-kn-switch-row">
                    <input type="checkbox" checked={coexist} onChange={(event) => setCoexist(event.target.checked)} />{" "}
                    {candidate ? "保留争议" : "保留原结论为并存版本"}
                  </label>
                )}
                <section className="notes-knowledge-memory-preview">
                  <h3>当前修订 {value.revision}</h3>
                  <p className="notes-knowledge-memory-text">{value.content ?? value.title}</p>
                  {effective && <p>新版本自 {formatVaultInstant(effective, zone)} 生效。</p>}
                  {prior?.content && candidate && (
                    <pre className="notes-knowledge-memory-text">{diff(prior.content, draft) || "正文一致。"}</pre>
                  )}
                  {conflict && (
                    <Button
                      onClick={() => {
                        const { id: memoryId, kind } = decodeKnowledgeRef(reference);
                        void api.call<Details>("knowledge.read", { ref: { id: memoryId, kind } }).then(
                          (current) => {
                            setLatest(current);
                            setConflict(false);
                            setError(null);
                          },
                          (failure) => setError(message(failure)),
                        );
                      }}
                    >
                      读取新版本并保留草稿
                    </Button>
                  )}
                </section>
              </>
            }
          />
        )
      }
    </DialogPresence>
  );
  return { editDialog, beginEdit, editing, comparison, busy, error, write, review };
}

function diff(from: string, to: string) {
  try {
    return buildDiffRows(from, to)
      .unified.filter((line) => line.kind !== "same")
      .map((line) => (line.kind === "add" ? "+ " : "− ") + line.text)
      .join("\n");
  } catch (error) {
    return message(error);
  }
}
