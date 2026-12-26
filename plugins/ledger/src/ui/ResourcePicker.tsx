import type { ArchiveDto } from "@huhu/contracts";
import { Field, Button, Select } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import type { Reference, SetReference } from "../shared/references.js";
export type ResourceKind = Reference["resource"]["kind"];
export type PickedResource = z.infer<typeof SetReference>["resource"];
type Resource = Reference["resource"] & { title: string };
type NoteEntry = { id: string | null; title: string; path: string };

export const kindLabels = { note: "笔记", archive: "档案" };

const resourceKey = ({ kind, documentId, path }: Reference["resource"]) =>
  JSON.stringify([kind, documentId, documentId === null ? path : null]);

export type DirectoryUnavailable = Partial<Record<ResourceKind, number>>;
export const resourceKinds = ["note", "archive"] as const;

function canShowDirectory(
  query: { data: unknown; isPending: boolean; isError: boolean },
  unavailableSince: number | undefined,
) {
  return query.data !== undefined && !query.isPending && !query.isError && unavailableSince === undefined;
}

export function ResourcePicker({
  replacing,
  existing,
  disabled,
  unavailable,
  directoryRead,
  save,
  cancel,
}: {
  replacing: boolean;
  existing: Reference["resource"][];
  disabled: boolean;
  unavailable: DirectoryUnavailable;
  directoryRead(kind: ResourceKind, observedAt: number, at: number): void;
  save(resource: PickedResource): Promise<void>;
  cancel(): void;
}) {
  const notes = useCapability<NoteEntry[]>("notes.list", { filter: "all" });
  const archives = useCapability<ArchiveDto[]>("archives.list", {});
  const heading = useId();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<ResourceKind | "">("");
  const [selected, setSelected] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    searchField.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);
  const notesAvailable = canShowDirectory(notes, unavailable.note);
  const archivesAvailable = canShowDirectory(archives, unavailable.archive);
  async function refreshDirectory(resourceKind: ResourceKind) {
    const query = resourceKind === "note" ? notes : archives;
    if (disabled || query.isFetching) return;
    const observedAt = unavailable[resourceKind];
    // A timestamp on a late cache result does not prove that the read began after the
    // owner observation. A recovery must be an explicit new request from an idle query.
    const result = await query.refetch();
    if (
      mounted.current &&
      observedAt !== undefined &&
      result.isSuccess &&
      result.data !== undefined &&
      result.dataUpdatedAt > observedAt
    )
      directoryRead(resourceKind, observedAt, result.dataUpdatedAt);
  }
  const resources: Resource[] = [
    ...(notesAvailable ? (notes.data ?? []) : [])
      .filter(({ path }) => path.split("/")[0]?.toLowerCase() !== "archives")
      .map(({ path, id, title }): Resource => ({ kind: "note", path, documentId: id, title })),
    ...(archivesAvailable ? (archives.data ?? []) : []).map(({ path, noteId, name }): Resource => ({
      kind: "archive",
      path,
      documentId: noteId,
      title: name,
    })),
  ];
  const known = new Set(existing.map(resourceKey));
  const query = search.trim().toLocaleLowerCase();
  const visible = resources.filter(
    (resource) =>
      (!kind || kind === resource.kind) &&
      !known.has(resourceKey(resource)) &&
      `${resource.title} ${resource.path}`.toLocaleLowerCase().includes(query),
  );
  const selectedResource = visible.find((resource) => resourceKey(resource) === selected);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedResource && !disabled) void save({ kind: selectedResource.kind, path: selectedResource.path });
  }
  return (
    <form aria-labelledby={heading} className="hu-card ledger-budget-card" onSubmit={submit}>
      <h3 id={heading}>{replacing ? "选择替换资源" : "选择已有资源"}</h3>
      <div className="ledger-budget-fields-grid">
        <Field htmlFor={heading + "-filter"} label="筛选资源">
          <input
            id={heading + "-filter"}
            ref={searchField}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </Field>
        <Field htmlFor={heading + "-resourceType"} label="资源类型">
          <Select
            id={heading + "-resourceType"}
            value={kind}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setKind(value === "note" || value === "archive" ? value : "");
            }}
          >
            <option value="">全部资源</option>
            <option value="note">笔记</option>
            <option value="archive">档案</option>
          </Select>
        </Field>
      </div>
      <fieldset className="ledger-budget-fields" disabled={disabled}>
        <legend>在当前 Vault 选择</legend>
        {resourceKinds.map((resourceKind) => {
          const query = resourceKind === "note" ? notes : archives;
          const ready = resourceKind === "note" ? notesAvailable : archivesAvailable;
          if (ready || (!query.error && unavailable[resourceKind] === undefined)) return null;
          return (
            <div key={resourceKind}>
              {query.error && <p role="alert">{query.error.message}</p>}
              {!ready && (query.isError || unavailable[resourceKind] !== undefined) && (
                <Button
                  type="button"
                  disabled={disabled || query.isFetching}
                  onClick={() => void refreshDirectory(resourceKind)}
                >
                  重新读取{kindLabels[resourceKind]}目录
                </Button>
              )}
            </div>
          );
        })}
        {(notes.isPending || archives.isPending) && <p role="status">正在读取资源…</p>}
        {visible.length ? (
          <div className="ledger-resource-choices">
            {visible.map((resource) => {
              const key = resourceKey(resource);
              return (
                <label key={key}>
                  <input type="radio" name={heading} checked={selected === key} onChange={() => setSelected(key)} />
                  <span className="ledger-resource-path">
                    {resource.title}{" "}
                    <small className="muted">
                      {kindLabels[resource.kind]} · {resource.path}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
        ) : !notes.isPending && !archives.isPending ? (
          <p>没有可关联的匹配资源。</p>
        ) : null}
      </fieldset>
      <div className="ledger-budget-options">
        <Button disabled={disabled} onClick={cancel}>
          取消选择
        </Button>
        <Button type="submit" variant="primary" disabled={disabled || !selectedResource}>
          {replacing ? "保存修复" : "确认关联"}
        </Button>
      </div>
    </form>
  );
}
