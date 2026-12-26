import "./knowledge-surfaces.css";
import {
  type KnowledgeCapabilityInput,
  type KnowledgeCapabilityOutput,
  type KnowledgeReadItem,
  type KnowledgeRef,
} from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Button, ChoiceSwitch, Field, FormDialog, Select } from "@huhu/ui";
import { CalendarDateField } from "@huhu/ui/date-controls";
import { useWorkbenchTimeZone, useEngine } from "@huhu/workbench";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { memoryTypes as types } from "./KnowledgeControls.js";
import { type Result, message } from "./knowledge-memory-view-model.js";

type MemoryType = NonNullable<KnowledgeReadItem["memoryType"]>;

const utcDay = (value: string | null) => (value ? value + "T00:00:00Z" : null);

type SourceSelection = NonNullable<KnowledgeCapabilityInput<"memory.remember">["sourceSelection"]>;

export type RememberDraft = {
  text: string;
  sourcePath?: string;
  sourceRef?: KnowledgeRef;
  selection?: Omit<SourceSelection, "ref">;
};

export function RememberMemory({
  draft,
  close,
  saved,
}: {
  draft: RememberDraft;
  close(): void;
  saved(ref: KnowledgeRef): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const engine = useEngine();
  const id = useId();
  const [statement, setStatement] = useState(draft.text);
  const [type, setType] = useState<MemoryType>("decision");
  const [project, setProject] = useState("");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [core, setCore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const savedReference = useRef<KnowledgeRef | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invalidDate = !!(start && end && start >= end);
  const timeUnavailable = !zone && !!(start || end);

  const active = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    active.current = Symbol();
    return () => {
      active.current = null;
    };
  }, [engine, draft]);

  async function submit() {
    const owner = active.current;
    if (!owner) return;
    if (!open || busy || !statement.trim() || invalidDate || timeUnavailable) return;
    setBusy(true);
    setError(null);
    try {
      const sourceRefs = draft.sourceRef ? [draft.sourceRef] : [];
      if (draft.sourcePath && !sourceRefs.length) {
        const raw = await engine.call<Result>("knowledge.search", { query: draft.sourcePath, view: "raw", limit: 1 });
        if (active.current !== owner) return;
        const ref = raw.hits.find((hit) => hit.path === draft.sourcePath)?.ref;
        if (!ref) throw new Error("找不到当前来源修订，请先保存原文后再试");
        sourceRefs.push(ref);
      }
      const result = await engine.call<KnowledgeCapabilityOutput<"memory.remember">>(
        "memory.remember",
        {
          statement,
          type,
          scope: project.trim() ? { projectId: project.trim() } : {},
          sourceRefs,
          validFrom: utcDay(start),
          validTo: utcDay(end),
          core,
          ...(draft.selection && sourceRefs[0] && { sourceSelection: { ...draft.selection, ref: sourceRefs[0] } }),
        },
        { write: true },
      );
      if (active.current !== owner) return;
      if (!result.ref) throw new Error("未收到已保存的记忆引用");
      savedReference.current = result.ref;
      setOpen(false);
    } catch (failure) {
      if (active.current === owner) setError(message(failure));
    } finally {
      if (active.current === owner) setBusy(false);
    }
  }

  return (
    <FormDialog
      open={open}
      busy={busy}
      title="记住"
      testId="knowledge-remember"
      error={error}
      onClose={() => setOpen(false)}
      onClosed={() => {
        if (savedReference.current) saved(savedReference.current);
        else close();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      actions={(form) => (
        <>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" form={form} type="submit" loading={busy} disabled={invalidDate || timeUnavailable}>
            写入记忆
          </Button>
        </>
      )}
      main={
        <>
          <Field label="记忆内容" htmlFor={id + "-statement"}>
            <textarea
              id={id + "-statement"}
              className="hu-input"
              rows={5}
              required
              maxLength={8000}
              value={statement}
              onChange={(event) => setStatement(event.target.value)}
            />
          </Field>
          <div className="notes-knowledge-fields">
            <Field label="类型" htmlFor={id + "-type"}>
              <Select id={id + "-type"} value={type} onChange={(event) => setType(event.target.value as MemoryType)}>
                {Object.entries(types).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="项目" htmlFor={id + "-project"}>
              <input
                id={id + "-project"}
                className="hu-input"
                value={project}
                onChange={(event) => setProject(event.target.value)}
              />
            </Field>
          </div>
          {zone ? (
            <div className="notes-knowledge-fields">
              <CalendarDateField label="有效起" showLabel timeZone={zone} value={start} onChange={setStart} />
              <CalendarDateField label="有效至" showLabel timeZone={zone} value={end} onChange={setEnd} />
            </div>
          ) : (
            <p role="status">时间暂不可用，请在全局设置中检查时区。</p>
          )}
          {invalidDate && (
            <p role="alert" className="hu-field-error">
              结束日期须晚于起始日期。
            </p>
          )}
          <div className="notes-kn-switch-row">
            <ChoiceSwitch label="加入核心记忆" checked={core} onChange={setCore} /> 加入核心记忆
          </div>
        </>
      }
      aside={
        <section className="notes-knowledge-memory-preview" aria-label="记忆预览">
          <h3>将写入的记忆</h3>
          <dl>
            <dt>文件</dt>
            <dd>Memories / Markdown</dd>
            <dt>类型</dt>
            <dd>{types[type]}</dd>
            <dt>范围</dt>
            <dd>{project.trim() || "当前资料库"}</dd>
            <dt>来源</dt>
            <dd>{draft.sourcePath || "手动输入"}</dd>
            {draft.selection && (
              <>
                <dt>来源原句</dt>
                <dd>{draft.selection.quote}</dd>
              </>
            )}
            <dt>有效时间</dt>
            <dd>
              {start ? formatVaultInstant(utcDay(start), zone, { includeYear: true }) : "未指定"} 至{" "}
              {end ? formatVaultInstant(utcDay(end), zone, { includeYear: true }) : "未指定"}
            </dd>
          </dl>
          <p>{statement || "输入可独立阅读的事实或决定。"}</p>
        </section>
      }
    />
  );
}
