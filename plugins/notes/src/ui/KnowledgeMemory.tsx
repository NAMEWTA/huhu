import { decodeKnowledgeRef, type KnowledgeCapabilityInput, type KnowledgeCapabilityOutput, type KnowledgeReadItem, type KnowledgeRef } from "@huhu/contracts";
import { Button, CalendarDateField, DataTable, Dialog, EmptyState, Field, Segmented, Select, buildDiffRows, type DataTableColumn } from "@huhu/ui";
import { CapabilityError, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { Brain, Plus } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ForgetMemory, ForgottenMemory, MemoryTimeline, TimeQueryField } from "./KnowledgeLifecycle.js";
import { KnowledgeSkillsPanel, ProposeSkill } from "./KnowledgeSkills.js";
import { KnowledgeCore, KnowledgeSearch } from "./KnowledgeSearch.js";
import { KnowledgeSources } from "./KnowledgeSources.js";

type Result = KnowledgeCapabilityOutput<"knowledge.search">;
type Details = KnowledgeCapabilityOutput<"knowledge.read">;
type MemoryType = NonNullable<KnowledgeReadItem["memoryType"]>;
const types: Record<MemoryType, string> = { fact: "事实", decision: "决定", preference: "偏好", experience: "经验", reference: "参考" };
const states = { active: "已接纳", candidate: "待审核", deleted: "已遗忘", retracted: "已撤回", superseded: "已更正" };
const date = (value: string | null) => value?.slice(0, 10) ?? "—";
const utcDay = (value: string | null) => (value ? value + "T00:00:00Z" : null);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
type SourceSelection = NonNullable<KnowledgeCapabilityInput<"memory.remember">["sourceSelection"]>;
export type RememberDraft = { text: string; sourcePath?: string; sourceRef?: KnowledgeRef; selection?: Omit<SourceSelection, "ref"> };

export function RememberMemory({ draft, close, saved }: { draft: RememberDraft; close(): void; saved(ref: KnowledgeRef): void }) {
  const engine = useEngine();
  const id = useId();
  const [statement, setStatement] = useState(draft.text);
  const [type, setType] = useState<MemoryType>("decision");
  const [project, setProject] = useState("");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [core, setCore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalidDate = !!(start && end && start >= end);

  async function submit() {
    if (busy || !statement.trim() || invalidDate) return;
    setBusy(true);
    setError(null);
    try {
      const sourceRefs = draft.sourceRef ? [draft.sourceRef] : [];
      if (draft.sourcePath && !sourceRefs.length) {
        const raw = await engine.call<Result>("knowledge.search", { query: draft.sourcePath, view: "raw", limit: 1 });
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
      if (!result.ref) throw new Error("未收到已保存的记忆引用");
      saved(result.ref);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      title="记住"
      wide
      testId="knowledge-remember"
      error={error}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button onClick={close} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" form={id} type="submit" loading={busy} disabled={!statement.trim() || invalidDate}>
            写入记忆
          </Button>
        </>
      }
    >
      <div className="notes-knowledge-remember-layout">
        <form
          id={id}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field label="记忆内容" htmlFor={id + "-statement"}>
            <textarea id={id + "-statement"} className="hu-input" rows={5} required maxLength={8000} value={statement} onChange={(event) => setStatement(event.target.value)} />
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
              <input id={id + "-project"} className="hu-input" value={project} onChange={(event) => setProject(event.target.value)} />
            </Field>
          </div>
          <div className="notes-knowledge-fields">
            <CalendarDateField label="有效起" showLabel value={start} onChange={setStart} />
            <CalendarDateField label="有效至" showLabel value={end} onChange={setEnd} />
          </div>
          {invalidDate && (
            <p role="alert" className="hu-field-error">
              结束日期须晚于起始日期。
            </p>
          )}
          <details>
            <summary>高级</summary>
            <label>
              <input type="checkbox" checked={core} onChange={(event) => setCore(event.target.checked)} /> 加入核心（L0）
            </label>
          </details>
        </form>
        <section className="notes-knowledge-memory-preview" aria-label="记忆预览">
          <h3>将写入的记忆</h3>
          <dl>
            <dt>文件</dt>
            <dd>Memories / Markdown</dd>
            <dt>类型</dt>
            <dd>{types[type]}</dd>
            <dt>范围</dt>
            <dd>{project.trim() || "当前 Vault"}</dd>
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
              {start ?? "未指定"} 至 {end ?? "未指定"}
            </dd>
          </dl>
          <p>{statement || "输入可独立阅读的事实或决定。"}</p>
        </section>
      </div>
    </Dialog>
  );
}

const columns: DataTableColumn<KnowledgeReadItem>[] = [
  { id: "title", header: "内容", cell: (row) => <span title={row.title}>{row.title}</span> },
  { id: "type", header: "类型", width: 76, cell: (row) => (row.memoryType ? types[row.memoryType] : "—") },
  { id: "scope", header: "范围", width: 122, cell: (row) => row.applicability.scope.projectId ?? "Vault" },
  { id: "state", header: "状态", width: 88, cell: (row) => states[row.trust.status] },
  { id: "date", header: "有效起", width: 104, cell: (row) => date(row.time.validFrom) },
];

export function KnowledgeMemoryPanel({
  writable,
  selection,
  searchRequest,
  select,
  remember,
  open,
  openGateway,
}: {
  writable: boolean;
  selection: KnowledgeRef | undefined;
  searchRequest?: { query: string; sequence: number } | undefined;
  select(ref: KnowledgeRef | undefined): void;
  remember(): void;
  open(path: string): void;
  openGateway?(): void;
}) {
  const id = useId();
  const [page, setPage] = useState<"list" | "review" | "search" | "sources" | "agent" | "core" | "skills" | "forgotten">(searchRequest ? "search" : "list");
  useEffect(() => {
    if (searchRequest) setPage("search");
  }, [searchRequest]);
  useEffect(() => {
    if (selection) setPage((current) => (current === "review" ? current : "list"));
  }, [selection]);
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const [user, setUser] = useState("");
  const [agent, setAgent] = useState("");
  const [team, setTeam] = useState("");
  const [notice, setNotice] = useState("");
  const [reviewSelection, setReviewSelection] = useState<ReadonlySet<string>>(new Set());
  const [batch, setBatch] = useState<{ action: "accept" | "reject"; rows: KnowledgeReadItem[] }>();
  const [skillId, setSkillId] = useState<string>();
  const [cleanupId, setCleanupId] = useState<string>();
  const [validAt, setValidAt] = useState<string | null>(null);
  const [knownAt, setKnownAt] = useState<string | null>(null);
  const scope = { ...(project.trim() && { projectId: project.trim() }), ...(user.trim() && { userId: user.trim() }), ...(agent.trim() && { agentId: agent.trim() }), ...(team.trim() && { teamId: team.trim() }) };
  const input = { view: "memory", query: query.trim() || "*", ...(validAt && { validAt }), ...(knownAt && { knownAt }), scope };
  const results = useCapability<Result>("knowledge.search", input, { enabled: page === "list" || page === "review" });
  const rows = results.data?.hits ?? [];
  const pending = rows.filter((row) => row.trust.status === "candidate");
  const shown = (page === "review" ? pending : rows.filter((row) => row.trust.status === "active" || ((validAt || knownAt) && row.trust.status === "superseded"))).filter((row) => !kind || row.memoryType === kind);
  const checked = shown.filter(({ ref }) => reviewSelection.has(ref));
  return (
    <section className="notes-knowledge-memory" aria-label="记忆" data-testid="knowledge-memory">
      <div className="notes-knowledge-memory-bar">
        <Segmented<"list" | "review" | "search" | "sources" | "agent" | "core" | "skills" | "forgotten">
          label="记忆功能"
          value={page}
          options={[
            { value: "list", label: "记忆" },
            { value: "review", label: pending.length ? `审核队列 (${pending.length})` : "审核队列" },
            { value: "search", label: "知识检索" },
            { value: "sources", label: "来源" },
            { value: "core", label: "核心 L0" },
            { value: "skills", label: "技能" },
            { value: "agent", label: "Agent 接入" },
            ...(writable ? [{ value: "forgotten" as const, label: "遗忘记录" }] : []),
          ]}
          onChange={(value) => {
            setPage(value);
            select(undefined);
            setReviewSelection(new Set());
          }}
        />
        {writable && (
          <Button icon={Plus} onClick={remember}>
            记住
          </Button>
        )}
      </div>
      {page === "sources" ? (
        <KnowledgeSources writable={writable} />
      ) : page === "search" || page === "agent" ? (
        <KnowledgeSearch key={page === "search" ? (searchRequest?.sequence ?? "search") : "agent"} agent={page === "agent"} initialQuery={page === "search" ? searchRequest?.query : undefined} {...(openGateway && { openGateway })} />
      ) : page === "core" ? (
        <KnowledgeCore writable={writable} />
      ) : page === "skills" ? (
        <KnowledgeSkillsPanel writable={writable} selected={skillId} select={setSkillId} />
      ) : page === "forgotten" ? (
        <ForgottenMemory selected={cleanupId} select={setCleanupId} />
      ) : (
        <div className="notes-knowledge-memory-grid">
          <div>
            <div className="notes-knowledge-filters">
              <Field label="搜索记忆" htmlFor={id + "-query"}>
                <input id={id + "-query"} className="hu-input" value={query} onChange={(e) => setQuery(e.target.value)} />
              </Field>
              <Field label="类型" htmlFor={id + "-kind"}>
                <Select id={id + "-kind"} value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="">全部类型</option>
                  {Object.entries(types).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="项目" htmlFor={id + "-scope"}>
                <input id={id + "-scope"} className="hu-input" value={project} onChange={(e) => setProject(e.target.value)} />
              </Field>
            </div>
            <details>
              <summary>细分范围</summary>
              <div className="notes-knowledge-fields">
                <Field label="用户" htmlFor={id + "-user"}>
                  <input id={id + "-user"} className="hu-input" value={user} onChange={(e) => setUser(e.target.value)} />
                </Field>
                <Field label="Agent" htmlFor={id + "-agent"}>
                  <input id={id + "-agent"} className="hu-input" value={agent} onChange={(e) => setAgent(e.target.value)} />
                </Field>
                <Field label="团队" htmlFor={id + "-team"}>
                  <input id={id + "-team"} className="hu-input" value={team} onChange={(e) => setTeam(e.target.value)} />
                </Field>
              </div>
            </details>
            {page === "list" && (
              <details>
                <summary>历史时点</summary>
                <div className="notes-knowledge-fields">
                  <TimeQueryField label="生效时点" value={validAt} set={setValidAt} />
                  <TimeQueryField label="获知时点" value={knownAt} set={setKnownAt} />
                </div>
              </details>
            )}
            {results.error && (
              <p role="alert" className="hu-field-error">
                {message(results.error)}
              </p>
            )}
            <DataTable
              label={page === "review" ? "待审核记忆" : "记忆列表"}
              rows={shown}
              columns={columns}
              rowKey={(row) => row.ref}
              selectedKey={selection ?? null}
              onOpen={(row) => select(row.ref)}
              onSelect={(row) => select(row.ref)}
              {...(page === "review" &&
                writable &&
                !results.error && {
                  selection: {
                    keys: new Set(checked.map(({ ref }) => ref)),
                    onChange: setReviewSelection,
                    actions: (
                      <div className="notes-knowledge-memory-actions">
                        <Button onClick={() => setBatch({ action: "accept", rows: checked })}>批量接纳…</Button>
                        <Button onClick={() => setBatch({ action: "reject", rows: checked })}>批量拒绝…</Button>
                      </div>
                    ),
                  },
                })}
              loading={results.isLoading}
              empty={<EmptyState icon={Brain} title={page === "review" ? "没有待审核记忆" : "没有匹配的记忆"} />}
            />
            {results.data?.budget.budgetExceeded && <p role="status">已达到当前读取预算，请缩小搜索范围。</p>}
          </div>
          {selection && (
            <MemoryDetails
              key={selection}
              reference={selection}
              writable={writable}
              select={select}
              open={open}
              notice={setNotice}
              skill={(id) => {
                setSkillId(id);
                select(undefined);
                setPage("skills");
              }}
              forgotten={(id) => {
                setCleanupId(id);
                select(undefined);
                setPage("forgotten");
              }}
            />
          )}
        </div>
      )}
      {notice && (
        <p className="notes-knowledge-memory-notice" role="status">
          {notice}
        </p>
      )}
      {batch && writable && (
        <BatchReview
          action={batch.action}
          rows={batch.rows}
          close={() => setBatch(undefined)}
          completed={(count) => {
            setReviewSelection(new Set());
            select(undefined);
            setNotice(count + (batch.action === "accept" ? " 条候选已接纳。" : " 条候选已拒绝。"));
          }}
        />
      )}
    </section>
  );
}

function needsIndividualReview(row: KnowledgeReadItem) {
  return row.trust.epistemic === "disputed" || row.evidenceStatus !== "verified";
}

function BatchReview({ action, rows, close, completed }: { action: "accept" | "reject"; rows: KnowledgeReadItem[]; close(): void; completed(count: number): void }) {
  const api = useEngine();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>();
  const cancel = useRef<HTMLButtonElement>(null);
  const eligible = rows.filter((row) => !needsIndividualReview(row));
  const excluded = rows.filter(needsIndividualReview);
  const label = action === "accept" ? "接纳" : "拒绝";

  async function apply() {
    if (busy || errors || eligible.length === 0) return;
    setBusy(true);
    const failures: string[] = [];
    for (const row of eligible) {
      try {
        const current = await api.call<Details>("knowledge.read", { ref: row.ref });
        if (current.trust.status !== "candidate" || needsIndividualReview(current)) throw new Error("当前修订需要逐条审核");
        await api.call(
          "memory.review",
          {
            ref: row.ref,
            expectedRevision: row.revision,
            action,
            ...(action === "accept" && { resolution: "keep" }),
          },
          { write: true },
        );
      } catch (failure) {
        failures.push(row.title + " · " + message(failure));
      }
    }
    await cache.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
    completed(eligible.length - failures.length);
    setBusy(false);
    if (failures.length) setErrors(failures);
    else close();
  }

  return (
    <Dialog
      open
      title={"批量" + label + "候选"}
      initialFocusRef={cancel}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={close}>
            {errors ? "关闭" : "取消"}
          </Button>
          {!errors && (
            <Button variant="primary" disabled={!eligible.length} loading={busy} onClick={() => void apply()}>
              确认{label}
            </Button>
          )}
        </>
      }
    >
      {!errors && (
        <p>
          本次将{label} {eligible.length} 条候选。
        </p>
      )}
      {excluded.length > 0 && (
        <>
          <p>有争议或证据待核对的候选需要逐条审核。</p>
          <ul>
            {excluded.map((row) => (
              <li key={row.ref}>{row.title}</li>
            ))}
          </ul>
        </>
      )}
      {errors && (
        <div role="alert">
          <p>{errors.length} 条候选未处理。</p>
          <ul>
            {errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function MemoryDetails({
  reference,
  writable,
  select,
  open,
  notice,
  skill,
  forgotten,
}: {
  reference: KnowledgeRef;
  writable: boolean;
  select(ref: KnowledgeRef | undefined): void;
  open(path: string): void;
  notice(text: string): void;
  skill(id: string): void;
  forgotten(id: string): void;
}) {
  const api = useEngine();
  const qc = useQueryClient();
  const details = useCapability<Details>("knowledge.read", { ref: reference });
  const [editing, edit] = useState(false);
  const [proposingSkill, setProposingSkill] = useState(false);
  const [forget, setForget] = useState(false);
  const [effective, setEffective] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [coexist, setCoexist] = useState(false);
  const [draft, setDraft] = useState("");
  const [suppress, setSuppress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<Details | null>(null);
  const [prior, setPrior] = useState<Details | null>(null);
  const [latest, setLatest] = useState<Details>();
  const [conflict, setConflict] = useState(false);
  const id = useId();
  const value = latest ?? details.data;
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") select(undefined);
  });
  const comparison = useMemo(() => {
    if (!prior?.content || !value?.content) return;
    try {
      return buildDiffRows(prior.content, editing ? draft : value.content)
        .unified.filter((line) => line.kind !== "same")
        .map((line) => (line.kind === "add" ? "+ " : "− ") + line.text)
        .join("\n");
    } catch (failure) {
      return message(failure);
    }
  }, [prior?.content, value?.content, editing, draft]);

  async function write(capability: string, input: object) {
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    setConflict(false);
    try {
      const output = await api.call<{ ref?: KnowledgeRef }>(capability, { ref: value.ref, expectedRevision: value.revision, ...input }, { write: true });
      await qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
      notice(capability === "memory.correct" ? "已保存更正。" : "action" in input && input.action === "reject" ? "候选已拒绝。" : "候选已接纳。");
      select(output.ref);
    } catch (failure) {
      setError(message(failure));
      setConflict(failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT");
    } finally {
      setBusy(false);
    }
  }

  if (!value)
    return (
      <aside aria-label="记忆详情">
        <p role={details.error ? "alert" : "status"}>{details.error ? message(details.error) : "加载记忆…"}</p>
      </aside>
    );
  const candidate = value.trust.status === "candidate";
  const replacement = value.evidence.find(({ relation, ref }) => relation === "contradicts" && decodeKnowledgeRef(ref).kind === "memory");
  const review = (resolution?: "keep" | "replace") =>
    void write("memory.review", {
      action: "accept",
      ...(resolution && { resolution }),
      ...(editing && value.memoryType && { edit: { statement: draft, type: value.memoryType, scope: value.applicability.scope, sourceRefs: value.sourceRefs, validFrom: value.time.validFrom, validTo: value.time.validTo } }),
    });
  return (
    <aside className="notes-knowledge-memory-detail" aria-label="记忆详情">
      <header>
        <h3>{value.title}</h3>
        <Button variant="ghost" onClick={() => select(undefined)}>
          关闭
        </Button>
      </header>
      <p>
        {states[value.trust.status]} · {value.revision} · {value.rootEvidenceIds.length} 条独立证据
      </p>
      <MemoryTimeline reference={value.ref} select={select} />
      <h4>来源原文</h4>
      {value.sourceRefs.length ? (
        value.sourceRefs.map((ref, index) => (
          <Button key={ref} onClick={() => void api.call<Details>("knowledge.read", { ref }).then(setSource, (failure) => setError(message(failure)))}>
            打开证据 {index + 1}
          </Button>
        ))
      ) : (
        <p>没有附加来源引用。</p>
      )}
      {source && (
        <div>
          <p className="notes-knowledge-memory-text">{source.content ?? "原文超出当前读取预算。"}</p>
          {source.path && <Button onClick={() => open(source.path!)}>在知识库中打开</Button>}
        </div>
      )}
      <h4>{candidate ? "候选内容" : "记忆正文"}</h4>
      {editing && !candidate ? (
        <form
          id={id + "-correction"}
          className="notes-knowledge-notes-section"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim() || !reason.trim()) return;
            void write("memory.correct", { statement: draft, reason: reason.trim(), resolution: coexist ? "coexist" : "correct", ...(effective && { validFrom: effective }) });
          }}
        >
          <Field label="更正草稿" htmlFor={id + "-draft"}>
            <textarea className="hu-input" id={id + "-draft"} rows={5} required maxLength={8000} value={draft} onChange={(event) => setDraft(event.target.value)} />
          </Field>
          <Field label="更正原因" htmlFor={id + "-reason"}>
            <input id={id + "-reason"} className="hu-input" required value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <TimeQueryField label="更正生效时点" value={effective} set={setEffective} />
          <label>
            <input type="checkbox" checked={coexist} onChange={(event) => setCoexist(event.target.checked)} /> 保留原结论为并存版本
          </label>
          {latest?.content && (
            <details open>
              <summary>当前修订 {latest.revision}</summary>
              <p className="notes-knowledge-memory-text">{latest.content}</p>
            </details>
          )}
        </form>
      ) : editing ? (
        <Field label="候选编辑稿" htmlFor={id + "-draft"}>
          <textarea className="hu-input" id={id + "-draft"} rows={5} value={draft} onChange={(event) => setDraft(event.target.value)} />
        </Field>
      ) : (
        <p className="notes-knowledge-memory-text">{value.content ?? "正文超出当前读取预算。"}</p>
      )}
      {value.trust.epistemic === "disputed" && <p>这条记忆存在争议。</p>}
      {replacement && (
        <div>
          <h4>拟替换的记忆</h4>
          <Button onClick={() => void api.call<Details>("knowledge.read", { ref: replacement.ref }).then(setPrior, (failure) => setError(message(failure)))}>查看现有记忆</Button>
          {prior && <p className="notes-knowledge-memory-text">{prior.content}</p>}
          {comparison !== undefined && (
            <pre className="notes-knowledge-memory-text" aria-label="候选与既有内容的差异">
              {comparison || "正文一致。"}
            </pre>
          )}
        </div>
      )}
      {error && (
        <p className="hu-field-error" role="alert">
          {error}
        </p>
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
      {writable && (
        <div className="notes-knowledge-memory-actions">
          {candidate ? (
            <>
              <Button variant="primary" loading={busy} onClick={() => review(replacement ? "replace" : undefined)}>
                {replacement ? "接纳并更正" : "接纳"}
              </Button>
              {replacement && (
                <Button disabled={busy} onClick={() => review("keep")}>
                  接纳并保留争议
                </Button>
              )}
              {!editing && (
                <Button
                  onClick={() => {
                    setDraft(value.content ?? "");
                    edit(true);
                  }}
                >
                  修改后接纳
                </Button>
              )}
              <Button disabled={busy} onClick={() => void write("memory.review", { action: "reject", suppressRepeat: suppress })}>
                拒绝
              </Button>
              <label>
                <input type="checkbox" checked={suppress} onChange={(e) => setSuppress(e.target.checked)} /> 阻止重复提案
              </label>
            </>
          ) : editing ? (
            <>
              <Button variant="primary" form={id + "-correction"} type="submit" loading={busy}>
                保存更正
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  edit(false);
                  setConflict(false);
                  setError(null);
                }}
              >
                放弃草稿
              </Button>
            </>
          ) : (
            value.trust.status === "active" && (
              <Button
                onClick={() => {
                  setDraft(value.content ?? "");
                  edit(true);
                }}
              >
                更正
              </Button>
            )
          )}
          {value.trust.status === "active" && value.memoryType === "experience" && value.sourceRefs.length > 0 && <Button onClick={() => setProposingSkill(true)}>新建技能草案…</Button>}
          {(value.trust.status === "active" || candidate) && <Button onClick={() => setForget(true)}>遗忘…</Button>}
        </div>
      )}
      {proposingSkill && <ProposeSkill reference={value.ref} close={() => setProposingSkill(false)} saved={skill} />}
      {forget && (
        <ForgetMemory
          item={value}
          close={() => setForget(false)}
          forgotten={(id) => {
            void qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
            void qc.invalidateQueries({ queryKey: [api.vaultId, "memory.cleanup.list"] });
            forgotten(id);
          }}
        />
      )}
    </aside>
  );
}
