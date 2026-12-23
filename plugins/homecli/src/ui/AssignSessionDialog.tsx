import { type DialogPresentation, Select, Button, Dialog, Field } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { useId, useRef, useState, type RefObject } from "react";
import type { Space } from "../shared/space.js";
import type { WorkbenchAgent } from "../shared/workbench-agents.js";

export function AssignSessionDialog({
  presentation,
  agent,
  spaces,
  trigger,
  onClose,
  onAssigned,
}: {
  agent: WorkbenchAgent;
  spaces: Space[];
  trigger: RefObject<HTMLElement | null>;
  onClose(): void;
  onAssigned(space: Space): void;
} & { presentation?: DialogPresentation }) {
  const engine = useEngine();
  const destinationId = useId();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const cancel = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const target = spaces.find(({ id }) => id === selected);

  async function submit() {
    if (!target || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const space = await engine.call<Space>(
        "homecli.sessions.assignSpace",
        { agentId: agent.id, spaceId: target.id, spaceRevision: target.revision },
        { write: true },
      );
      onAssigned(space);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      title="归入 Space"
      initialFocusRef={cancel}
      returnFocusRef={trigger}
      onClose={onClose}
      busy={busy}
      error={error}
      actions={
        <>
          <Button ref={cancel} disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" disabled={!target || busy} onClick={() => void submit()}>
            继续
          </Button>
        </>
      }
    >
      <p>
        {agent.title} · <code>{agent.address}</code>
      </p>
      <Field label="这台机器上的 Space" htmlFor={destinationId}>
        <Select
          id={destinationId}
          value={selected}
          disabled={busy}
          onChange={(event) => setSelected(event.currentTarget.value)}
        >
          <option value="">选择 Space</option>
          {spaces.map(({ id, name, root }) => (
            <option key={id} value={id}>
              {name} · {root}
            </option>
          ))}
        </Select>
      </Field>
      {!spaces.length && <p>这台机器还没有可用的 Space。</p>}
    </Dialog>
  );
}
