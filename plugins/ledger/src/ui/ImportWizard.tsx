import { type DialogPresentation, Dialog, Field, Select, useRetainedValue } from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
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
import { fieldValue, fileBase64, LedgerField, useLedgerAction } from "./primitives.js";

type Row = ImportPreview["rows"][number];
const names: Record<BillSource, string> = {
  csv: "通用 CSV",
  alipay: "支付宝 CSV",
  jd: "京东 CSV",
  wechat: "微信 XLSX",
};
const statuses: Record<Row["state"], string> = {
  ready: "可导入",
  duplicate: "疑似重复",
  pending: "待处理",
  invalid: "无效",
  skipped: "跳过",
  imported: "已导入",
};
const canSelect = (row: Row) => row.state === "ready" || row.state === "duplicate";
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
  const [selected, setSelected] = useState<string[]>([]);
  const [fix, setFix] = useState<Row>();
  const [fixKind, setFixKind] = useState<Row["kind"]>(null);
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
  const accounts = view.accounts.filter(({ status }) => status === "active");
  const categories = view.dictionary.filter(({ status, kind }) => status === "active" && kind === "category");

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
    setSelected((before) => {
      const choices = new Set(before);
      return next.rows
        .filter((row) =>
          preserveChoices
            ? canSelect(row) && (choices.has(row.rowId) || (fix?.rowId === row.rowId && row.state === "ready"))
            : row.state === "ready",
        )
        .map(({ rowId }) => rowId);
    });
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
      selectedRowIds: selected,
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
    setFixKind(row.kind);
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
        <Field label="账单文件">
          <div className="ledger-import-file">
            <Button ref={chooseFileButton} data-step-focus disabled={busy} onClick={() => fileInput.current?.click()}>
              选择文件
            </Button>
            <input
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
            <LedgerField label="账单来源">
              <Select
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
            </LedgerField>
            <LedgerField label="导入数据来源时区">
              <Select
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
            </LedgerField>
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
            <LedgerField label="表头所在行">
              <input name="headerLine" type="number" defaultValue={1} min={1} max={200} required />
            </LedgerField>
            <div className="hu-toolbar">
              {Object.entries(typeLabels).map(([key, label], index) => (
                <LedgerField key={key} label={label + "列"}>
                  <input
                    name={key}
                    type="number"
                    min={1}
                    max={128}
                    required={index < 5}
                    defaultValue={index < 5 ? index + 1 : undefined}
                  />
                </LedgerField>
              ))}
            </div>
            <div className="hu-toolbar">
              {Object.entries(recordKinds).map(([key, label]) => (
                <LedgerField key={key} label={label + "字段值"}>
                  <input name={key} required defaultValue={label} />
                </LedgerField>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    );
  }

  function renderFix(fix: Row) {
    return (
      <form key={`${fix.rowId}:${fixSession}`} id={stepForm("fix")} className="hu-stack" onSubmit={submit}>
        <h3 data-step-focus tabIndex={-1}>
          处理账单行
        </h3>
        <p>
          第 {fix.line} 行 · {fix.title} · {fix.diagnostic}
        </p>
        <LedgerField label="交易类型">
          <Select
            name="kind"
            value={fixKind ?? ""}
            onChange={(event) => setFixKind((event.currentTarget.value || null) as Row["kind"])}
          >
            <option value="">待选择</option>
            {Object.entries(recordKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </LedgerField>
        <LedgerField label="资金账户">
          <Select name="accountId" defaultValue={fix.accountId ?? ""}>
            <option value="">待选择</option>
            {accounts.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </LedgerField>
        {fixKind === "transfer" && (
          <>
            <LedgerField label="转入账户">
              <Select name="toAccountId" defaultValue={fix.toAccountId ?? ""}>
                <option value="">待选择</option>
                {accounts.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </Select>
            </LedgerField>
            <LedgerField label="转入实际金额">
              <input name="toAmount" defaultValue={fix.toAmount} inputMode="decimal" />
            </LedgerField>
          </>
        )}
        <LedgerField label="分类">
          <Select name="categoryId" defaultValue={fix.categoryId ?? ""}>
            <option value="">未分类</option>
            {categories.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </LedgerField>
        {fix.diagnostic?.includes("时钟重复") && (
          <LedgerField label="重复时刻">
            <Select name="disambiguation">
              <option value="">按来源时间核对</option>
              <option value="earlier">采用较早时刻</option>
              <option value="later">采用较晚时刻</option>
            </Select>
          </LedgerField>
        )}
        <label>
          <input name="remember" type="checkbox" /> 保存所选账户和分类映射
        </label>
        <label>
          <input name="skip" type="checkbox" defaultChecked={fix.state === "skipped"} /> 跳过此行
        </label>
        <Button
          disabled={busy}
          onClick={() => {
            action.clearError();
            setFix(undefined);
          }}
        >
          返回核对
        </Button>
      </form>
    );
  }

  function renderReview(preview: ImportPreview) {
    return (
      <form id={stepForm("review")} className="hu-stack" onSubmit={submit}>
        <h3 data-step-focus tabIndex={-1}>
          核对账单
        </h3>
        <p role="status">
          {preview.counts.ready} 可导入 · {preview.counts.duplicate} 疑似重复 · {preview.counts.pending} 待处理 ·{" "}
          {preview.counts.invalid} 无效 · {preview.counts.skipped} 跳过 · {preview.counts.imported} 已导入
        </p>
        {preview.proposedAccounts.length > 0 && <p>待映射账户 · {preview.proposedAccounts.join("、")}</p>}
        <DataTable
          label="账单预览"
          rows={preview.rows}
          rowKey={(row) => row.rowId}
          columns={[
            {
              id: "select",
              header: "选择",
              width: 65,
              cell: (row) => (
                <input
                  type="checkbox"
                  aria-label={`导入第 ${row.line} 行`}
                  checked={selected.includes(row.rowId)}
                  disabled={!canSelect(row)}
                  onChange={(event) =>
                    setSelected(
                      event.currentTarget.checked
                        ? [...selected, row.rowId]
                        : selected.filter((id) => id !== row.rowId),
                    )
                  }
                />
              ),
            },
            { id: "title", header: "来源行", cell: (row) => `${row.line} · ${row.title}` },
            {
              id: "when",
              header: "来源日期 / 账本业务日",
              cell: (row) => row.sourceDate + " / " + (row.businessDate ?? "—"),
            },
            { id: "amount", header: "原始金额", width: 105, cell: (row) => row.amount },
            {
              id: "state",
              header: "状态",
              cell: (row) => statuses[row.state] + (row.diagnostic ? " · " + row.diagnostic : ""),
            },
            {
              id: "actions",
              header: "操作",
              width: 100,
              cell: (row) =>
                row.state !== "imported" && (
                  <Button aria-label={`处理第 ${row.line} 行`} onClick={() => openFix(row)}>
                    处理
                  </Button>
                ),
            },
          ]}
        />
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
              disabled={busy || (choosingSource ? !file || !settings.zone : !fix && selected.length === 0)}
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
              renderReview(shownPreview)
            ) : null
          ) : step.id === "fix" ? (
            shownFix ? (
              renderFix(shownFix)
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
