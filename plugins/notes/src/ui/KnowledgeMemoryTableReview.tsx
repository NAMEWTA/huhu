import { type KnowledgeReadItem } from "@huhu/contracts";
import { type DialogPresentation, Button, Dialog } from "@huhu/ui";
import { useEngine, useQueryClient } from "@huhu/workbench";
import { useRef, useState } from "react";
import { type Details, message } from "./knowledge-memory-view-model.js";

function needsIndividualReview(row: KnowledgeReadItem) {
  return row.trust.epistemic === "disputed" || row.evidenceStatus !== "verified";
}

export function BatchReview({
  presentation,
  action,
  rows,
  close,
  completed,
}: { action: "accept" | "reject"; rows: KnowledgeReadItem[]; close(): void; completed(count: number): void } & {
  presentation?: DialogPresentation;
}) {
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
        if (current.trust.status !== "candidate" || needsIndividualReview(current))
          throw new Error("当前修订需要逐条审核");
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
      compact
      {...(presentation ?? { open: true })}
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
