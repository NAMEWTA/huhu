import { FileInput, Select, Badge, Button, Dialog } from "@huhu/ui";
import { StepFlow } from "@huhu/ui/step-flow";
import { CapabilityError, useEngine } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import type { z } from "zod";
import type { hostImportConfirmDescriptor, hostImportPreviewDescriptor } from "../engine/import/capability.js";
import { importFormats, MAX_BYTES, type HostImportFormat } from "../shared/host-import.js";
import {
  ImportIssues,
  selectedRows,
  locationLabel,
  existingEndpoint,
  formatLabels,
  type Preview,
  type Confirmation,
} from "./HostImportPreview.js";

type Source = z.output<typeof hostImportPreviewDescriptor.input>;
type Result = z.output<typeof hostImportConfirmDescriptor.output>;

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof CapabilityError ? error.message : fallback;

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("无法读取文件"));
    reader.onload = () => {
      const data = String(reader.result);
      resolve(data.slice(data.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

type Props = {
  open: boolean;
  onClose(): void;
  onResult(result: Result): Promise<void>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  resolveReturnFocus?: (() => HTMLElement | null) | undefined;
};

export function HostImportDialog({ open, onClose, onResult, returnFocusRef, resolveReturnFocus }: Props) {
  const engine = useEngine();
  const formId = useId();
  const previewRequest = useRef<AbortController | null>(null);
  const submitting = useRef(false);
  const [format, setFormat] = useState<HostImportFormat>("openssh");
  const [file, setFile] = useState<File | null>(null);
  const [encoding, setEncoding] = useState<Source["encoding"]>();
  const [preview, setPreview] = useState<{ source: Source; data: Preview } | null>(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(() => new Set<number>());
  const [renames, setRenames] = useState(() => new Map<number, string>());
  const [stale, setStale] = useState(false);
  const [retry, setRetry] = useState<{ input: Confirmation; result: Result } | null>(null);
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => previewRequest.current?.abort(), []);

  function clearPreview() {
    setStep(0);
    setPreview(null);
    setPicked(new Set());
    setRenames(new Map());
    setStale(false);
    setError(null);
  }

  function close() {
    if (submitting.current) return;
    previewRequest.current?.abort();
    previewRequest.current = null;
    setBusy(null);
    if (!retry) {
      setFile(null);
      setFormat("openssh");
      setEncoding(undefined);
      clearPreview();
    }
    onClose();
  }

  async function loadPreview() {
    if (!file || previewRequest.current || submitting.current) return;
    clearPreview();
    if (!file.size || file.size > MAX_BYTES) {
      setError(file.size ? "请选择不超过 4 MiB 的文件。" : "所选文件为空。");
      return;
    }
    const request = new AbortController();
    previewRequest.current = request;
    setBusy("preview");
    try {
      const contentBase64 = await readFile(file);
      request.signal.throwIfAborted();
      const source: Source = { format, filename: file.name, contentBase64, ...(encoding && { encoding }) };
      const data = await engine.call<Preview>("ssh.hosts.import.preview", source, { signal: request.signal });
      request.signal.throwIfAborted();
      setPreview({ source, data });
      setStep(1);
      setPicked(new Set(data.rows.filter((row) => row.state === "ready").map((row) => row.index)));
    } catch (e) {
      if (!request.signal.aborted) setError(errorMessage(e, "读取或预览文件失败，请重新选择文件后再试。"));
    } finally {
      if (previewRequest.current === request) {
        previewRequest.current = null;
        setBusy(null);
      }
    }
  }

  async function confirm(input: Confirmation) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy("confirm");
    setError(null);
    try {
      // 分组待补齐是一次有效回执。新的请求键让 Engine 再次执行同一批导入。
      const result = await engine.call<Result>("ssh.hosts.import.confirm", input, { write: true });
      await onResult(result);
      if (result.groups.state === "pending") {
        setRetry({ input, result });
        clearPreview();
        setFile(null);
      } else {
        setRetry(null);
        setFile(null);
        setFormat("openssh");
        setEncoding(undefined);
        clearPreview();
        onClose();
      }
    } catch (e) {
      if (e instanceof CapabilityError && e.code === "VERSION_CONFLICT") {
        setStale(true);
        setStep(0);
        setError(
          retry
            ? "主机目录有所变动，原请求暂时无法补齐分组。已导入的主机仍保留。"
            : "预览已过期。请重新预览并检查每一项。",
        );
      } else setError(errorMessage(e, "无法取得导入结果。请检查主机列表，再用相同选项重试。"));
    } finally {
      submitting.current = false;
      setBusy(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step !== 1 || busy || stale || !preview) return;
    let selected: Confirmation["selected"];
    try {
      selected = selectedRows(preview.data, picked, renames);
    } catch (e) {
      setError(e instanceof Error ? e.message : "请检查选择的条目。");
      return;
    }
    if (selected.length) void confirm({ source: preview.source, token: preview.data.token, selected });
  }

  const newHosts = preview?.data.rows.filter((row) => row.state === "ready").length ?? 0;
  const conflictCount = preview?.data.rows.filter((row) => row.state === "conflict").length ?? 0;
  const skipped = (preview?.data.rows.length ?? 0) - newHosts - conflictCount;
  return (
    <Dialog
      open={open}
      title={retry ? "补齐导入分组" : "导入 SSH 主机"}
      {...(!retry && { description: "选择配置文件，预览并确认要导入的主机。" })}
      compact
      layout="large-form"
      testId="ssh-import-dialog"
      {...(returnFocusRef && { returnFocusRef })}
      resolveReturnFocus={resolveReturnFocus}
      onClose={close}
      error={error}
      actions={
        <>
          <Button disabled={busy === "confirm"} onClick={close}>
            {retry ? "关闭" : "取消"}
          </Button>
          {retry ? (
            <Button variant="primary" autoFocus loading={busy === "confirm"} onClick={() => void confirm(retry.input)}>
              重试保存分组
            </Button>
          ) : (
            <>
              {step === 1 ? (
                <Button disabled={busy !== null} onClick={() => setStep(0)}>
                  返回选文件
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={!file || busy === "confirm"}
                  loading={busy === "preview"}
                  onClick={() => (preview && !stale ? setStep(1) : void loadPreview())}
                >
                  {stale ? "重新预览" : preview ? "继续核对" : "预览文件"}
                </Button>
              )}
              {step === 1 && preview && !stale ? (
                <Button
                  form={formId}
                  type="submit"
                  variant="primary"
                  loading={busy === "confirm"}
                  disabled={picked.size === 0}
                >
                  导入所选主机
                </Button>
              ) : null}
            </>
          )}
        </>
      }
    >
      {retry ? (
        <div className="hu-stack">
          <p role="status">已保存 {retry.result.imported.length} 台主机，分组待补齐。</p>
          {retry.result.groups.state === "pending" ? <p className="muted">{retry.result.groups.message}</p> : null}
        </div>
      ) : (
        <form id={formId} method="post" className="hu-form-body" onSubmit={submit}>
          <StepFlow
            ariaLabel="导入步骤"
            steps={[
              { id: "source", label: "选择文件" },
              { id: "preview", label: "核对并导入" },
            ]}
            activeStep={step}
            renderStep={({ id }) =>
              id === "source" ? (
                <div className="hu-stack">
                  <div className="hu-field-grid">
                    <label className="hu-field">
                      <span className="hu-field-label">来源格式</span>
                      <Select
                        name="format"
                        value={format}
                        disabled={busy !== null}
                        onChange={(e) => {
                          setFormat(e.target.value as HostImportFormat);
                          setEncoding(undefined);
                          clearPreview();
                        }}
                      >
                        {importFormats.map((value) => (
                          <option key={value} value={value}>
                            {formatLabels[value]}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <label className="hu-field">
                      <span className="hu-field-label">配置文件</span>
                      <FileInput
                        name="source"
                        disabled={busy !== null}
                        onChange={(e) => {
                          setFile(e.target.files?.[0] ?? null);
                          clearPreview();
                        }}
                      />
                    </label>
                  </div>
                  {format === "mobaxterm" ? (
                    <label className="hu-field">
                      <span className="hu-field-label">文件编码</span>
                      <Select
                        name="encoding"
                        value={encoding ?? ""}
                        disabled={busy !== null}
                        onChange={(e) => {
                          setEncoding(e.target.value ? "gb18030" : undefined);
                          clearPreview();
                        }}
                      >
                        <option value="">自动（UTF-8 或带 BOM 的 UTF-16）</option>
                        <option value="gb18030">GB18030</option>
                      </Select>
                    </label>
                  ) : null}
                </div>
              ) : (
                <div className="hu-stack">
                  <div role="status">
                    {preview ? (
                      <p className="ssh-import-summary">
                        <strong>
                          {formatLabels[preview.data.format]} · {preview.data.filename}
                        </strong>
                        <span>
                          {newHosts} 项可导入 · {conflictCount} 项冲突 · {skipped} 项已跳过 · 已选 {picked.size} 项
                        </span>
                      </p>
                    ) : null}
                  </div>
                  {preview ? <ImportIssues issues={preview.data.issues} showLocation /> : null}
                  {preview && preview.data.rows.length > 0 ? (
                    <div className="ssh-import-table" role="region" aria-labelledby={`${formId}-items`} tabIndex={0}>
                      <table className="hu-table">
                        <caption id={`${formId}-items`}>导入条目</caption>
                        <thead>
                          <tr>
                            <th scope="col">选择</th>
                            <th scope="col">来源与主机</th>
                            <th scope="col">状态与说明</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.data.rows.map((row) => {
                            const label = locationLabel(row.location);
                            const blocked = !row.profile || existingEndpoint(row);
                            const disabled = blocked || stale || busy !== null;
                            const nameConflict = row.conflicts?.some(({ field }) => field === "name") ?? false;
                            return (
                              <tr key={row.index} data-testid="ssh-import-row">
                                <td>
                                  <label className="ssh-import-choice">
                                    <input
                                      type="checkbox"
                                      name="selected"
                                      value={row.index}
                                      disabled={disabled}
                                      checked={picked.has(row.index)}
                                      aria-label={`导入 #${row.index} ${row.profile?.name ?? label}`}
                                      onChange={(e) => {
                                        const checked = e.target.checked;
                                        setPicked((current) => {
                                          const next = new Set(current);
                                          if (checked) next.add(row.index);
                                          else next.delete(row.index);
                                          return next;
                                        });
                                        setError(null);
                                      }}
                                    />
                                  </label>
                                </td>
                                <th scope="row">
                                  <span className="muted small">
                                    #{row.index} · {label}
                                  </span>
                                  {row.profile ? (
                                    <>
                                      <strong>{row.profile.name}</strong>
                                      <span className="mono">
                                        {row.profile.user}@{row.profile.host}:{row.profile.port}
                                      </span>
                                      {row.group?.length ? (
                                        <span className="muted">{row.group.join(" / ")}</span>
                                      ) : null}
                                    </>
                                  ) : null}
                                </th>
                                <td>
                                  {row.state === "ready" ? (
                                    <Badge tone="success">可导入</Badge>
                                  ) : row.state === "conflict" ? (
                                    <Badge tone="warning">有冲突</Badge>
                                  ) : (
                                    <Badge tone="neutral">已跳过</Badge>
                                  )}
                                  {row.conflicts?.length ? (
                                    <ul className="ssh-import-details">
                                      {row.conflicts.map((conflict) => (
                                        <li key={`${conflict.kind}-${conflict.field}`}>
                                          {conflict.field === "name" ? "名称" : "端点"}
                                          {conflict.kind === "existing"
                                            ? "与已保存主机冲突"
                                            : `与文件内条目 #${conflict.index} 冲突`}
                                          {conflict.kind === "existing" && conflict.field === "endpoint"
                                            ? "，须跳过"
                                            : ""}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : null}
                                  <ImportIssues issues={row.issues} />
                                  {nameConflict && !blocked ? (
                                    <label className="hu-field">
                                      <span className="hu-field-label">更名为</span>
                                      <input
                                        name={`rename-${row.index}`}
                                        aria-label={`更名 #${row.index} ${row.profile?.name}`}
                                        maxLength={200}
                                        disabled={disabled}
                                        value={renames.get(row.index) ?? ""}
                                        onChange={(e) => {
                                          const name = e.target.value;
                                          setRenames((current) => new Map(current).set(row.index, name));
                                          setError(null);
                                        }}
                                      />
                                    </label>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              )
            }
          />
        </form>
      )}
    </Dialog>
  );
}
