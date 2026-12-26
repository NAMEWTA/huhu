import { type DialogPresentation, Dialog, Field, Select, useRetainedValue } from "@huhu/ui";
import { StepFlow } from "@huhu/ui/step-flow";
import { Button } from "@huhu/ui/controls";
import {
  createRequestId,
  useWorkbenchTimeZone,
  WorkbenchTimeZoneStatus,
  workbenchTimeZoneOptions,
} from "@huhu/workbench";
import { useId, useRef, useState, type FormEvent } from "react";
import type { AccountsView } from "../shared/entries.js";
import {
  maxStatementBytes,
  type BillSource,
  type CsvColumns,
  type ImportPreview,
  type ImportResult,
  type SaveMappingResult,
} from "../shared/imports.js";
import { recordKinds } from "./RecordEditor.js";
import type { z } from "zod";
import { fieldValue, fileBase64, useLedgerAction } from "./primitives.js";
import { ImportReview, type Row, canSelect } from "./ImportReview.js";
import { ImportFix } from "./ImportFix.js";
const names: Record<BillSource, string> = {
  csv: "通用 CSV",
  alipay: "支付宝 CSV",
  jd: "京东 CSV",
  wechat: "微信 XLSX",
};

const typeLabels = {
  date: "日期",
  amount: "金额",
  type: "方向",
  account: "账户",
  title: "事项",
  toAccount: "转入账户",
  toAmount: "转入金额",
  currency: "币种",
  category: "分类",
  payee: "交易对方",
  memo: "备注",
  number: "外部单号",
};

async function detectStatement(file: File): Promise<BillSource> {
  if (/\.xlsx$/i.test(file.name)) return "wechat";
  const sample = await file.slice(0, 65536).arrayBuffer();
  const names = file.name + "\n" + new TextDecoder().decode(sample) + "\n" + new TextDecoder("gbk").decode(sample);
  if (/支付宝(?:交易|账单)|alipay/i.test(names)) return "alipay";
  if (/京东(?:金融|交易|账单)|京东支付|京东白条|(?:^|[_.-])jd[_.-]/im.test(names)) return "jd";
  return "csv";
}

export function ImportWizard({
  presentation,
  view,
  onClose,
}: { view: AccountsView; onClose(): void } & { presentation?: DialogPresentation }) {
  const action = useLedgerAction();
  const settings = useWorkbenchTimeZone();
  const [sourceZone, setSourceZone] = useState<string | null>(null);
  const [source, setSource] = useState<BillSource>("csv");
  const [file, setFile] = useState<File>();
  const [custom, setCustom] = useState(false);
  const [editingSource, setEditingSource] = useState(false);
  const [preview, setPreview] = useState<ImportPreview>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [fix, setFix] = useState<Row>();
  const [fixSession, setFixSession] = useState(0);
  const [result, setResult] = useState<ImportResult>();
  const [reading, setReading] = useState(false);
  const chooseFileButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileScan = useRef(0);
  const confirmKey = useRef<{ body: string; key: string }>(null);
  const formId = useId();
  const busy = reading || action.working;
  const { book } = view;

  async function chooseFile(next: File | undefined) {
    const attempt = ++fileScan.current;
    setFile(next);
    setCustom(false);
    setSourceZone(null);
    action.clearError();
    if (!next) {
      setReading(false);
      return;
    }
    if (!next.size || next.size > maxStatementBytes) {
      setFile(undefined);
      setReading(false);
      action.setError("请选择不超过 4 MiB 的账单");
      return;
    }
    setReading(true);
    try {
      const detected = await detectStatement(next);
      if (fileScan.current === attempt) setSource(detected);
    } catch {
      if (fileScan.current === attempt) {
        setFile(undefined);
        action.setError("无法读取账单文件");
      }
    } finally {
      if (fileScan.current === attempt) setReading(false);
    }
  }

  function updatePreview(next: ImportPreview, preserveChoices: boolean) {
    setSelected(
      (before) =>
        new Set(
          next.rows
            .filter((row) =>
              preserveChoices
                ? canSelect(row) && (before.has(row.rowId) || (fix?.rowId === row.rowId && row.state === "ready"))
                : row.state === "ready",
            )
            .map(({ rowId }) => rowId),
        ),
    );
    setPreview(next);
    setFix(undefined);
  }

  async function cancelPreview() {
    if (!preview || result) return true;
    const receipt = await action.run<{ cancelled: true }>(
      "ledger.imports.cancel",
      { bookId: book.id, previewId: preview.previewId },
      false,
    );
    return receipt?.cancelled === true;
  }

  async function close() {
    if (!busy && (await cancelPreview())) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    if (!preview || editingSource) {
      if (!settings.zone) return;
      if (!file || file.size === 0 || file.size > maxStatementBytes) {
        action.setError("请选择不超过 4 MiB 的账单");
        return;
      }
      setReading(true);
      try {
        const columns =
          source === "csv" && custom
            ? ({
                ...Object.fromEntries(
                  Object.keys(typeLabels).flatMap((key) =>
                    fieldValue(values, key) ? [[key, Number(fieldValue(values, key))]] : [],
                  ),
                ),
                headerLine: Number(values.get("headerLine")),
                typeValues: {
                  income: fieldValue(values, "income"),
                  expense: fieldValue(values, "expense"),
                  transfer: fieldValue(values, "transfer"),
                },
              } as CsvColumns)
            : undefined;
        const input = {
          fileName: file.name,
          base64: await fileBase64(file),
          source,
          sourceTimeZone: fieldValue(values, "zone"),
          ...(columns && { columns }),
        };
        const next = await action.run<ImportPreview>("ledger.imports.preview", { bookId: book.id, ...input }, false);
        if (!next) return;
        // 旧预览清理失败时由引擎过期回收，新预览仍可继续核对。
        if (!(await cancelPreview())) action.clearError();
        setEditingSource(false);
        updatePreview(next, false);
      } catch (error) {
        action.setError(error instanceof Error ? error.message : "无法读取账单");
      } finally {
        setReading(false);
      }
      return;
    }
    if (fix) {
      const accountId = fieldValue(values, "accountId");
      const toAccountId = fieldValue(values, "toAccountId");
      const category = fieldValue(values, "categoryId");
      const kind = fieldValue(values, "kind");
      const disambiguation = fieldValue(values, "disambiguation");
      const resolution = {
        previewId: preview.previewId,
        rows: [
          {
            rowId: fix.rowId,
            skip: Boolean(values.get("skip")),
            ...(kind && { kind }),
            ...(accountId && { accountId }),
            ...(toAccountId && { toAccountId }),
            categoryId: category || null,
            toAmount: fieldValue(values, "toAmount"),
            ...(disambiguation && { disambiguation }),
          },
        ],
      };
      const rules = values.get("remember")
        ? [
            { kind: "account", original: fix.sourceAccount, targetId: accountId },
            { kind: "account", original: fix.sourceDestination, targetId: toAccountId },
            { kind: "category", original: fix.sourceCategory, targetId: category },
          ]
            .filter(({ original, targetId }) => original && targetId)
            .map((rule) => ({ ...rule, source: preview.source }))
        : [];
      const next = rules.length
        ? (
            await action.run<z.infer<typeof SaveMappingResult>>("ledger.mappings.save", {
              bookId: book.id,
              expectedRevision: preview.expectedRevision,
              rules,
              resolution,
            })
          )?.preview
        : await action.run<ImportPreview>("ledger.imports.resolve", { bookId: book.id, ...resolution }, false);
      if (next) updatePreview(next, true);
      return;
    }
    const input = {
      bookId: book.id,
      previewId: preview.previewId,
      expectedRevision: preview.expectedRevision,
      inputDigest: preview.inputDigest,
      mappingRevision: preview.mappingRevision,
      selectedRowIds: [...selected],
    };
    const body = JSON.stringify(input);
    if (confirmKey.current?.body !== body) confirmKey.current = { body, key: createRequestId() };
    const intentKey = confirmKey.current.key;
    const outcome = await action.run<ImportResult>("ledger.imports.confirm", { ...input, intentKey }, true, intentKey);
    if (outcome) setResult(outcome);
  }

  const steps = [
    { id: "source", label: "选择账单" },
    { id: "review", label: "核对账单" },
    { id: "fix", label: "处理账单行" },
    { id: "result", label: "导入结果" },
  ] as const;
  // 四步同时挂载：回到上一步时已核对的行、已勾选的行和已选文件都还在。
  const choosingSource = editingSource || !preview;
  const activeStep = result ? 3 : choosingSource ? 0 : fix ? 2 : 1;
  const shownPreview = useRetainedValue(preview);
  const shownFix = useRetainedValue(fix);
  const stepForm = (id: (typeof steps)[number]["id"]) => `${formId}-${id}`;

  function openFix(row: Row) {
    setFixSession((value) => value + 1);
    setFix(row);
  }

  function renderSource() {
    return (
      <form
        id={stepForm("source")}
        className="ledger-import-source"
        onSubmit={submit}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) event.preventDefault();
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          if (!busy) void chooseFile(event.dataTransfer.files[0]);
        }}
      >
        <Field htmlFor={formId + "-file"} label="账单文件">
          <div className="ledger-import-file">
            <Button ref={chooseFileButton} data-step-focus disabled={busy} onClick={() => fileInput.current?.click()}>
              选择文件
            </Button>
            <input
              id={formId + "-file"}
              ref={fileInput}
              hidden
              type="file"
              accept=".xlsx,.csv,text/csv"
              disabled={busy}
              onChange={(event) => {
                const next = event.currentTarget.files?.[0];
                if (next) void chooseFile(next);
              }}
            />
            {file ? (
              <span className="ledger-import-file-name">{file.name}</span>
            ) : (
              <span className="muted">也可把账单拖到此处。</span>
            )}
          </div>
        </Field>
        {file && (
          <>
            <Field htmlFor={formId + "-billSource"} label="账单来源">
              <Select
                id={formId + "-billSource"}
                value={source}
                disabled={busy}
                onChange={(event) => setSource(event.currentTarget.value as BillSource)}
              >
                {Object.entries(names).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field htmlFor={formId + "-zone"} label="导入数据来源时区">
              <Select
                id={formId + "-zone"}
                name="zone"
                required
                value={sourceZone ?? settings.zone ?? ""}
                onChange={(event) => setSourceZone(event.currentTarget.value)}
                disabled={busy || !settings.zone}
              >
                {!settings.zone && <option value="" />}
                {workbenchTimeZoneOptions(settings.zone).map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="ledger-import-zone-hint">
              <small className="muted">仅用于解释账单中未标时区的时间。账本业务日按资料库时区确定。</small>
              {sourceZone !== null && (
                <Button type="button" variant="ghost" onClick={() => setSourceZone(null)}>
                  跟随全局
                </Button>
              )}
            </div>
          </>
        )}
        <WorkbenchTimeZoneStatus status={settings} />
        {file && source === "csv" && (
          <label>
            <input type="checkbox" checked={custom} onChange={(event) => setCustom(event.currentTarget.checked)} />{" "}
            手工映射列和类型
          </label>
        )}
        {file && source === "csv" && custom && (
          <fieldset className="hu-stack">
            <legend>通用 CSV 列号（从 1 开始）</legend>
            <Field htmlFor={formId + "-headerLine"} label="表头所在行">
              <input
                id={formId + "-headerLine"}
                name="headerLine"
                type="number"
                defaultValue={1}
                min={1}
                max={200}
                required
              />
            </Field>
            <div className="hu-toolbar">
              {Object.entries(typeLabels).map(([key, label], index) => (
                <Field htmlFor={formId + "-column-" + key} key={key} label={label + "列"}>
                  <input
                    id={formId + "-column-" + key}
                    name={key}
                    type="number"
                    min={1}
                    max={128}
                    required={index < 5}
                    defaultValue={index < 5 ? index + 1 : undefined}
                  />
                </Field>
              ))}
            </div>
            <div className="hu-toolbar">
              {Object.entries(recordKinds).map(([key, label]) => (
                <Field htmlFor={formId + "-value-" + key} key={key} label={label + "字段值"}>
                  <input id={formId + "-value-" + key} name={key} required defaultValue={label} />
                </Field>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    );
  }

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      compact
      wide={!choosingSource && !result}
      title="导入账单"
      description={"目标账本「" + view.book.name + "」 · " + view.book.defaultCurrency}
      initialFocusRef={chooseFileButton}
      busy={busy}
      error={action.error}
      onClose={() => void close()}
      actions={
        <>
          {preview && !fix && !result && (
            <Button
              disabled={busy}
              onClick={() => {
                action.clearError();
                setEditingSource(!editingSource);
              }}
            >
              {editingSource ? "返回核对" : "返回修改文件来源"}
            </Button>
          )}
          <Button disabled={busy} onClick={() => void close()}>
            {result ? "完成" : "取消导入"}
          </Button>
          {!result && (
            <Button
              type="submit"
              form={stepForm(steps[activeStep]!.id)}
              variant="primary"
              disabled={busy || (choosingSource ? !file || !settings.zone : !fix && selected.size === 0)}
            >
              {choosingSource ? (preview ? "更换来源并预览" : "预览账单") : fix ? "应用处理" : "确认导入"}
            </Button>
          )}
        </>
      }
    >
      <StepFlow
        compact
        steps={steps}
        activeStep={activeStep}
        ariaLabel="导入步骤"
        renderStep={(step) =>
          step.id === "source" ? (
            renderSource()
          ) : step.id === "review" ? (
            shownPreview ? (
              <ImportReview
                preview={shownPreview}
                formId={stepForm("review")}
                submit={submit}
                selected={selected}
                setSelected={setSelected}
                openFix={openFix}
              />
            ) : null
          ) : step.id === "fix" ? (
            shownFix ? (
              <ImportFix
                key={fixSession}
                fix={shownFix}
                formId={stepForm("fix")}
                view={view}
                busy={busy}
                submit={submit}
                back={() => {
                  action.clearError();
                  setFix(undefined);
                }}
              />
            ) : null
          ) : result ? (
            <div className="hu-stack">
              <h3 data-step-focus tabIndex={-1}>
                导入结果
              </h3>
              <p role="status">已导入 {result.imported} 笔流水。</p>
            </div>
          ) : null
        }
      />
    </Dialog>
  );
}
