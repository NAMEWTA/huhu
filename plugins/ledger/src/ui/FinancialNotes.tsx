import { DialogPresence, type DialogPresentation, Button, Dialog } from "@huhu/ui";
import { ModuleReadsActive, useCapability, useEngine } from "@huhu/workbench";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { Book } from "../shared/books.js";
import type { Reference, ReferenceList, ReferenceOwner, ReferenceView } from "../shared/references.js";
import { useLedgerAction } from "./primitives.js";
import { useNotesState, type OpenResource } from "./useNotesState.js";
import {
  type ResourceKind,
  type PickedResource,
  type DirectoryUnavailable,
  kindLabels,
  resourceKinds,
  ResourcePicker,
} from "./ResourcePicker.js";
const ownerLabels = { book: "账本", budget: "预算", record: "流水" };
type DirectoryObservations = Partial<
  Record<ResourceKind, { at: number; unavailable: boolean; recoveredFrom?: number }>
>;
function observeDirectory(
  previous: DirectoryObservations,
  kind: ResourceKind,
  at: number,
  unavailable: boolean,
): DirectoryObservations {
  const old = previous[kind];
  // An explicit recovery only answers its own negative observation. A newer owner
  // observation supersedes it even if the explicit request finished later.
  const newerNegative = unavailable && old?.recoveredFrom !== undefined && at > old.recoveredFrom;
  if (!newerNegative && old && (old.at > at || (old.at === at && (old.unavailable || !unavailable)))) return previous;
  return { ...previous, [kind]: { at, unavailable } };
}

function observeReferenceDirectories(
  previous: DirectoryObservations,
  rows: readonly ReferenceView[],
  at: number,
): DirectoryObservations {
  let next = previous;
  for (const kind of resourceKinds) {
    const ofKind = rows.filter(({ resource }) => resource.kind === kind);
    if (ofKind.length)
      next = observeDirectory(
        next,
        kind,
        at,
        ofKind.some(({ status }) => status === "notes-disabled"),
      );
  }
  return next;
}

export function FinancialNotesButton({
  book,
  owner,
  title,
  readOnly,
  openResource,
}: {
  book: Book;
  owner: ReferenceOwner;
  title: string;
  readOnly: boolean;
  openResource: OpenResource;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button aria-label={owner.kind === "book" ? "财务笔记" : `${title}的财务笔记`} onClick={() => setOpen(true)}>
        财务笔记
      </Button>
      <DialogPresence>
        {(presentation) =>
          open && (
            <FinancialNotes
              presentation={presentation}
              book={book}
              owner={owner}
              title={title}
              readOnly={readOnly}
              close={() => setOpen(false)}
              openResource={openResource}
            />
          )
        }
      </DialogPresence>
    </>
  );
}

type FinancialNotesProps = {
  book: Book;
  owner: ReferenceOwner;
  title: string;
  readOnly: boolean;
  close(): void;
  openResource: OpenResource;
} & { presentation?: DialogPresentation };

export function FinancialNotes(props: FinancialNotesProps) {
  const engine = useEngine();
  const { book, owner } = props;
  const key = JSON.stringify([
    engine.connectionGeneration,
    engine.vaultId,
    book.id,
    owner.kind,
    owner.kind === "book" ? null : owner.id,
  ]);
  return <FinancialNotesSession key={key} {...props} />;
}

function FinancialNotesSession({
  presentation,
  book,
  owner,
  title,
  readOnly,
  close,
  openResource,
}: FinancialNotesProps) {
  const input = { bookId: book.id, owner };
  const notes = useNotesState();
  const references = useCapability<z.infer<typeof ReferenceList>>("ledger.references.list", input);
  const action = useLedgerAction();
  const readsActive = useContext(ModuleReadsActive);
  const readsActiveRef = useRef(readsActive);
  useLayoutEffect(() => {
    readsActiveRef.current = readsActive;
  }, [readsActive]);
  const [choice, setChoice] = useState<{ revision: string; replaceId?: string }>();
  const [notice, setNotice] = useState("");
  const done = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const locked = readOnly || book.status !== "active";
  const data = references.data;
  // Owner rows are per-kind directory observations, not evidence of a globally disabled plugin.
  // Preserve the last negative observation when unlink removes the last row of its kind.
  // This only controls the picker and copy in this dialog; actual writes still check the current server.
  const [directoryObservations, setDirectoryObservations] = useState<DirectoryObservations>({});
  const refetchFor = useRef("");
  const ownerRows = references.isError ? undefined : data?.rows;
  const ownerReadAt = references.dataUpdatedAt;
  const observations = ownerRows
    ? observeReferenceDirectories(directoryObservations, ownerRows, ownerReadAt)
    : directoryObservations;
  useEffect(() => {
    if (ownerRows)
      setDirectoryObservations((previous) => observeReferenceDirectories(previous, ownerRows, ownerReadAt));
  }, [ownerRows, ownerReadAt]);
  const unavailable: DirectoryUnavailable = {};
  for (const kind of resourceKinds) {
    const observation = observations[kind];
    if (observation?.unavailable) unavailable[kind] = observation.at;
  }
  const unavailableKinds = resourceKinds.filter((kind) => unavailable[kind] !== undefined);
  const unavailableKey = unavailableKinds.join(",");
  useEffect(() => {
    if (!readsActive) return;
    if (!unavailableKey) {
      refetchFor.current = "";
      return;
    }
    if (notes.disabled || notes.isFetching || refetchFor.current === unavailableKey) return;
    refetchFor.current = unavailableKey;
    void notes.refetch();
  }, [readsActive, unavailableKey, notes.disabled, notes.isFetching, notes.refetch]);
  const directoryRead = useCallback(
    (kind: ResourceKind, observedAt: number, at: number) => {
      if (!mounted.current) return;
      setDirectoryObservations((previous) => {
        const observation = previous[kind];
        if (!observation?.unavailable || observation.at !== observedAt || at <= observedAt) return previous;
        return { ...previous, [kind]: { at, unavailable: false, recoveredFrom: observedAt } };
      });
      // The original rows still belong to their last owner read. Obtain their current state too.
      if (readsActiveRef.current) void references.refetch({ cancelRefetch: false });
    },
    [references.refetch],
  );

  function choose(replaceId?: string) {
    if (!data) return;
    action.clearError();
    setNotice("");
    setChoice({ revision: data.revision, ...(replaceId && { replaceId }) });
  }
  async function openReference(referenceId: string) {
    setNotice("");
    const result = await action.run<ReferenceView>("ledger.references.open", { ...input, referenceId }, false);
    if (!result || !mounted.current) return;
    if (result.status === "available") {
      close();
      openResource(result.resource.path);
    } else {
      if (result.status === "notes-disabled")
        setDirectoryObservations((previous) => observeDirectory(previous, result.resource.kind, Date.now(), true));
      await references.refetch();
      if (!mounted.current) return;
      setNotice(
        result.status === "missing"
          ? "资源已缺失，请选择替换资源。"
          : `${kindLabels[result.resource.kind]}目录暂不可用，请核对当前 Notes 状态后重试。`,
      );
    }
  }
  async function save(resource: PickedResource) {
    if (!choice || locked || !notes.available) return;
    const result = await action.run<Reference>("ledger.references.link", {
      ...input,
      resource,
      expectedRevision: choice.revision,
      ...(choice.replaceId && { replaceId: choice.replaceId }),
    });
    if (result) {
      setChoice(undefined);
      setNotice(choice.replaceId ? "关联已修复。" : "资源已关联。");
      done.current?.focus();
    }
  }
  async function unlink(referenceId: string) {
    if (!data || locked) return;
    setNotice("");
    if (await action.run("ledger.references.unlink", { ...input, expectedRevision: data.revision, referenceId })) {
      setChoice(undefined);
      setNotice("关联已移除，原资源仍在知识库中。");
      done.current?.focus();
    }
  }
  const dismiss = () => {
    if (!action.working) close();
  };
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      wide
      title={`${ownerLabels[owner.kind]}财务笔记`}
      error={action.error ?? notes.error?.message ?? references.error?.message}
      onClose={dismiss}
      initialFocusRef={done}
      actions={
        <Button ref={done} disabled={action.working} onClick={dismiss}>
          完成
        </Button>
      }
    >
      <div className="hu-stack">
        <p className="muted">{title}</p>
        {notes.disabled ? (
          <p role="status">Notes 已停用。请在插件中心重新启用以打开或修复关联，账本仍可记账。</p>
        ) : notes.unavailable ? (
          <p role="status">Notes 当前不可用。请核对插件状态，账本仍可记账。</p>
        ) : null}
        {!notes.disabled &&
          unavailableKinds.map((kind) => (
            <p role="status" key={kind}>
              {kindLabels[kind]}目录暂不可用，请核对当前目录状态。
            </p>
          ))}
        {references.isPending && <p role="status">正在读取财务笔记…</p>}
        {data &&
          (data.rows.length ? (
            <ul className="ledger-reference-list">
              {data.rows.map(({ id, resource, status }) => (
                <li key={id} data-testid={`ledger-reference-${id}`}>
                  <span className="ledger-resource-path">
                    {kindLabels[resource.kind]} · {resource.path}
                  </span>
                  <div className="ledger-budget-options">
                    {status === "available" && notes.available && unavailable[resource.kind] === undefined && (
                      <Button
                        aria-label={`打开 ${resource.path}`}
                        disabled={action.working}
                        onClick={() => void openReference(id)}
                      >
                        打开
                      </Button>
                    )}
                    {status === "missing" && (
                      <>
                        <span>资源已缺失</span>
                        <Button
                          aria-label={`选择替换资源 ${resource.path}`}
                          disabled={
                            locked || action.working || !notes.available || unavailable[resource.kind] !== undefined
                          }
                          onClick={() => choose(id)}
                        >
                          选择替换资源
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      aria-label={`移除关联 ${resource.path}`}
                      disabled={locked || action.working}
                      onClick={() => void unlink(id)}
                    >
                      移除关联
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>尚无财务笔记关联。</p>
          ))}
        <div>
          <Button
            variant="primary"
            disabled={locked || action.working || !data || !notes.available}
            onClick={() => choose()}
          >
            关联已有资源
          </Button>
        </div>
        {choice && notes.available && (
          <ResourcePicker
            key={choice.replaceId ?? "new"}
            replacing={!!choice.replaceId}
            existing={data?.rows.filter(({ id }) => id !== choice.replaceId).map(({ resource }) => resource) ?? []}
            disabled={locked || action.working}
            unavailable={unavailable}
            directoryRead={directoryRead}
            save={save}
            cancel={() => {
              setChoice(undefined);
              done.current?.focus();
            }}
          />
        )}
        {notice && <p role="status">{notice}</p>}
      </div>
    </Dialog>
  );
}
