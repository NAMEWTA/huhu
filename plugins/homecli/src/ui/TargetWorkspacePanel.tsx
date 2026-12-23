import { Button } from "@huhu/ui";
import { useCapability, useEngine } from "@huhu/workbench";
import { useState, type FormEvent } from "react";
import type { MachineStatus } from "../shared/machines.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";

export function TargetWorkspacePanel({
  machine,
  registeredMachines,
  onSpace,
}: {
  machine: MachineStatus;
  registeredMachines: readonly MachineStatus[];
  onSpace?(space: Space): void;
}) {
  const engine = useEngine();
  const spaces = useCapability<Space[]>("homecli.workspaces.list", {});
  const entries = (spaces.data ?? []).filter(
    (space) => space.machineId === machine.id || !registeredMachines.some(({ id }) => id === space.machineId),
  );
  const [editing, setEditing] = useState<Space>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const saved = await engine.call<Space>(
        "homecli.workspaces.save",
        {
          machineId: machine.id,
          ...(editing && { id: editing.id, revision: editing.revision }),
          name: data.get("name"),
          directory: data.get("directory"),
        },
        { write: true },
      );
      setEditing(undefined);
      await spaces.refetch();
      onSpace?.(saved);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={`${machine.name} 工作区`}>
      <h3>{machine.name} 的 Space</h3>
      {error || spaces.isError ? <p role="alert">{error ?? spaces.error?.message}</p> : null}
      <ul className="homecli-tools-tree">
        {entries.map((space) => (
          <li className="row" key={space.id}>
            <strong className="hu-flex-fill" title={space.root}>
              {space.name}
            </strong>
            {onSpace && space.machineId === machine.id && !space.hidden && spaceCanLaunch(space) ? (
              <Button variant="ghost" onClick={() => onSpace(space)}>
                打开 Space
              </Button>
            ) : null}
            <Button variant="ghost" disabled={busy || machine.state !== "connected"} onClick={() => setEditing(space)}>
              编辑绑定
            </Button>
          </li>
        ))}
      </ul>
      <form key={editing?.id ?? "new"} className="homecli-hc-machine-form" onSubmit={(event) => void save(event)}>
        <label className="hu-field">
          工作区名称
          <input className="hu-input" name="name" required defaultValue={editing?.name ?? ""} />
        </label>
        <label className="hu-field">
          目标绝对目录
          <input className="hu-input" name="directory" required defaultValue={editing?.root ?? ""} />
        </label>
        <div className="row">
          {editing ? <Button onClick={() => setEditing(undefined)}>取消</Button> : null}
          <Button type="submit" disabled={busy || machine.state !== "connected"}>
            {editing ? "保存绑定" : "新建工作区"}
          </Button>
        </div>
      </form>
    </section>
  );
}
