import type { ArchiveFieldDef, ArchiveTypeDto } from "@huhu/contracts";
import { Button, Dialog, Field, IconButton, Select, SortableControls, SortableList } from "@huhu/ui";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ARCHIVE_ICONS } from "./icons.js";
import { a } from "./i18n.js";

const iconNames: Record<keyof typeof ARCHIVE_ICONS, string> = {
  folder: "文件夹",
  users: "群组",
  contact: "联系人",
  book: "书籍",
  briefcase: "工作",
  building: "公司",
  home: "住宅",
  school: "教育",
  idea: "灵感",
  package: "物品",
  star: "星标",
  database: "数据库",
};

interface Row {
  /** 只在这个对话框里稳定识别一行（排序、删除后保持行身份）；与字段名无关。 */
  id: string;
  /** 打开对话框时的原名（新增的行为 null）；改名通过 renames 显式声明。 */
  original: string | null;
  name: string;
  type: ArchiveFieldDef["type"];
}

/** 新建类型 / 编辑字段：逐行编辑名称与类型（类型用下拉框显式选择），可排序、新增、删除，可改图标。 */
export function TypeEditorDialog({
  type,
  error,
  onClose,
  onSave,
}: {
  type: ArchiveTypeDto | null;
  error: string | null;
  onClose(): void;
  onSave(v: {
    name: string;
    icon: string;
    fields: ArchiveFieldDef[];
    renames: { from: string; to: string }[];
  }): Promise<unknown>;
}) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState(type?.name ?? "");
  const [icon, setIcon] = useState(type?.icon ?? "folder");
  const serial = useRef(0);
  const nextId = () => `field-${++serial.current}`;
  const [rows, setRows] = useState<Row[]>(() =>
    (type?.fields ?? []).map((f) => ({ id: nextId(), original: f.name, name: f.name, type: f.type })),
  );
  const [busy, setBusy] = useState(false);
  const patch = (id: string, p: Partial<Row>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)));
  // 14: drag, keyboard and the up/down buttons all end here with the same proposed order.
  const reorder = (ids: string[]) => setRows((r) => ids.flatMap((id) => r.filter((row) => row.id === id)));
  const submit = async () => {
    setBusy(true);
    try {
      const renames = rows
        .filter((r) => r.original !== null && r.original !== r.name.trim())
        .map((r) => ({ from: r.original as string, to: r.name.trim() }));
      await onSave({
        name: name.trim(),
        icon,
        fields: rows.map((r) => ({ name: r.name.trim(), type: r.type })),
        renames,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      busy={busy}
      wide
      title={type ? a.editFieldsTitle : a.newTypeTitle}
      {...(type ? { description: a.editFieldsHint } : {})}
      error={error}
      onClose={() => setOpen(false)}
      onClosed={onClose}
      testId="archive-category-dialog"
      actions={
        <>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            {a.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={busy || !name.trim() || rows.some((r) => !r.name.trim())}
            onClick={() => void submit()}
            data-testid="archive-category-save"
          >
            {a.save}
          </Button>
        </>
      }
    >
      <div className="hu-form-body">
        <Field label={a.typeName}>
          <input autoFocus aria-label={a.typeName} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset className="notes-archive-icons">
          <legend>{a.icon}</legend>
          <div>
            {(Object.keys(ARCHIVE_ICONS) as (keyof typeof ARCHIVE_ICONS)[]).map((key) => (
              <IconButton
                key={key}
                label={iconNames[key]}
                icon={ARCHIVE_ICONS[key]}
                aria-pressed={key === icon}
                active={key === icon}
                onClick={() => setIcon(key)}
              />
            ))}
          </div>
        </fieldset>
        <div className="notes-archive-field-rows" data-testid="archive-field-rows">
          <SortableList
            as="div"
            aria-label={a.fieldList}
            items={rows}
            getId={(row) => row.id}
            getLabel={(row) => row.name.trim() || a.unnamedField}
            onReorder={reorder}
            renderItem={(r, controls) => (
              <div className="notes-archive-field-row" data-testid="archive-field-row">
                <input
                  aria-label={a.fieldName}
                  placeholder={a.fieldName}
                  value={r.name}
                  onChange={(e) => patch(r.id, { name: e.target.value })}
                />
                <Select
                  aria-label={a.fieldType}
                  value={r.type}
                  onChange={(e) => patch(r.id, { type: e.target.value as Row["type"] })}
                >
                  {(["text", "date", "url", "number"] as const).map((t) => (
                    <option key={t} value={t}>
                      {a.fieldTypes[t]}
                    </option>
                  ))}
                </Select>
                <SortableControls controls={controls} label={r.name.trim() || a.unnamedField} />
                <IconButton
                  icon={Trash2}
                  label={a.removeField}
                  onClick={() => setRows((x) => x.filter((row) => row.id !== r.id))}
                />
              </div>
            )}
          />
          <Button
            icon={Plus}
            onClick={() => setRows((x) => [...x, { id: nextId(), original: null, name: "", type: "text" }])}
            data-testid="archive-field-add"
          >
            {a.addField}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
