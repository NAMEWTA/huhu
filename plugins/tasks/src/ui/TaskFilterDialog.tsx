import type { TaskFolderTree } from "@huhu/contracts";
import { Button, Dialog, Select } from "@huhu/ui";
import { useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { FolderGlyph } from "./FolderGlyph.js";
import { folderTree, NO_FILTER, type FolderNode, type TaskFilter } from "./task-lists.js";
import { t } from "./i18n.js";

type Folder = TaskFolderTree["folders"][number];

/** 选了某个父夹就包含它的整个子树，因此其后代同时显示为已覆盖且不可单独取消。 */
export function TaskFilterDialog({
  open,
  filter,
  folders,
  tags,
  onApply,
  onClose,
  onClosed,
}: {
  open: boolean;
  filter: TaskFilter;
  folders: readonly Folder[];
  tags: readonly string[];
  onApply(next: TaskFilter): void;
  onClose(): void;
  onClosed(): void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(filter.folders));
  const [type, setType] = useState(filter.type);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(filter.tags));
  const typeId = useId();
  const first = useRef<HTMLInputElement>(null);
  const tree = useMemo(() => folderTree(folders), [folders]);
  const covered = useMemo(() => {
    const result = new Set<string>();
    const walk = (node: FolderNode, inherited: boolean) => {
      if (inherited) result.add(node.folder.id);
      for (const child of node.children) walk(child, inherited || selected.has(node.folder.id));
    };
    for (const node of tree) walk(node, false);
    return result;
  }, [tree, selected]);
  const all = selected.size === 0;

  function toggleFolder(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  const line = (node: FolderNode, depth: number): ReactNode[] => [
    <label key={node.folder.id} className="tasks-check-line" style={{ "--depth": depth } as CSSProperties}>
      <input
        type="checkbox"
        name="folder"
        value={node.folder.id}
        checked={selected.has(node.folder.id) || covered.has(node.folder.id)}
        disabled={covered.has(node.folder.id)}
        onChange={(event) => toggleFolder(node.folder.id, event.currentTarget.checked)}
      />
      <FolderGlyph icon={node.folder.icon} colorSlot={node.folder.colorSlot} />
      <span className="tasks-truncate">{node.folder.name}</span>
    </label>,
    ...node.children.flatMap((child) => line(child, depth + 1)),
  ];

  return (
    <Dialog
      open={open}
      onClosed={onClosed}
      title={t.filter.title}
      testId="task-filter-dialog"
      initialFocusRef={first}
      onClose={onClose}
      actions={
        <>
          <Button onClick={() => onApply(NO_FILTER)}>{t.filter.clear}</Button>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            variant="primary"
            data-testid="task-filter-apply"
            onClick={() => onApply({ folders: [...selected], type, tags: [...picked] })}
          >
            {t.filter.apply}
          </Button>
        </>
      }
    >
      <div className="tasks-filter-form">
        <fieldset className="tasks-filter-group">
          <legend>{t.filter.folders}</legend>
          <label className="tasks-check-line">
            <input
              ref={first}
              type="checkbox"
              name="folder"
              value="@root"
              checked={all}
              onChange={() => setSelected(new Set())}
            />
            <span>{t.filter.all}</span>
          </label>
          {tree.flatMap((node) => line(node, 0))}
        </fieldset>
        <div className="hu-field">
          <label className="hu-field-label" htmlFor={typeId}>
            {t.filter.type}
          </label>
          <Select
            id={typeId}
            value={type}
            onChange={(event) => setType(event.currentTarget.value as TaskFilter["type"])}
          >
            <option value="">{t.filter.anyType}</option>
            <option value="human">{t.manual}</option>
            <option value="agent">{t.agent}</option>
          </Select>
        </div>
        {tags.length > 0 ? (
          <fieldset className="tasks-filter-group" data-testid="task-filter-tags">
            <legend>{t.filter.tags}</legend>
            {tags.map((tag) => (
              <label key={tag} className="tasks-check-line">
                <input
                  type="checkbox"
                  checked={picked.has(tag)}
                  onChange={(event) =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (event.currentTarget.checked) next.add(tag);
                      else next.delete(tag);
                      return next;
                    })
                  }
                />
                <span>{tag}</span>
              </label>
            ))}
            {picked.size > 1 ? <p className="tasks-hint">{t.tagAllMatch}</p> : null}
          </fieldset>
        ) : null}
      </div>
    </Dialog>
  );
}
