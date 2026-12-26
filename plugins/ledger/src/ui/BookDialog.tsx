import { Field, Dialog, Select, type DialogPresentation } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { useId, useRef, type FormEvent } from "react";
import type { Book, RemovalPreview } from "../shared/books.js";
import { AccountTypeField } from "./AccountEditor.js";
import { currencies } from "./primitives.js";

export type Editor = { mode: "create" } | { mode: "rename"; book: Book } | { mode: "remove"; preview: RemovalPreview };

export function BookDialog({
  presentation,
  editor,
  hasBooks,
  error,
  working,
  locked,
  submit,
  close,
  confirmedName,
  setConfirmedName,
}: {
  presentation: DialogPresentation;
  editor: Editor;
  hasBooks: boolean;
  error: string | undefined;
  working: boolean;
  locked: boolean;
  submit(event: FormEvent<HTMLFormElement>): Promise<void>;
  close(): void;
  confirmedName: string;
  setConfirmedName(name: string): void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const formId = useId();
  return (
    <Dialog
      {...presentation}
      title={editor.mode === "create" ? "新建账本" : editor.mode === "rename" ? "重命名账本" : "删除账本"}
      onClose={() => {
        if (!working) close();
      }}
      error={error}
      {...(editor.mode === "remove" && { initialFocusRef: cancel })}
      actions={
        <>
          <Button ref={cancel} disabled={working} onClick={close}>
            取消
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={editor.mode === "remove" ? "danger" : "primary"}
            disabled={locked || (editor.mode === "remove" && confirmedName !== editor.preview.book.name)}
          >
            {editor.mode === "create" ? "创建账本" : editor.mode === "rename" ? "保存名称" : "确认删除"}
          </Button>
        </>
      }
    >
      <form key={editor.mode} id={formId} className="hu-stack" onSubmit={submit}>
        {editor.mode === "remove" ? (
          <>
            <p>
              「{editor.preview.book.name}」有 {editor.preview.accounts} 个账户、{editor.preview.records} 笔流水和{" "}
              {editor.preview.attachments} 份凭证。
            </p>
            <Field htmlFor={formId + "-confirm"} label="输入完整账本名称">
              <input
                id={formId + "-confirm"}
                required
                value={confirmedName}
                onChange={(event) => setConfirmedName(event.currentTarget.value)}
              />
            </Field>
          </>
        ) : (
          <>
            <Field htmlFor={formId + "-name"} label="账本名称">
              <input
                id={formId + "-name"}
                name="name"
                maxLength={100}
                required
                defaultValue={editor.mode === "rename" ? editor.book.name : hasBooks ? "" : "个人账本"}
              />
            </Field>
            {editor.mode === "create" && (
              <>
                <Field htmlFor={formId + "-currency"} label="默认币种">
                  <Select id={formId + "-currency"} name="currency" defaultValue="CNY">
                    {currencies.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </Select>
                </Field>
                <Field htmlFor={formId + "-account"} label="首个资金账户">
                  <input
                    id={formId + "-account"}
                    name="account"
                    maxLength={100}
                    required
                    placeholder="例如工资卡、现金、微信"
                  />
                </Field>
                <AccountTypeField />
                <p className="muted">创建后，可在总览里继续添加银行卡、现金或电子钱包。</p>
              </>
            )}
          </>
        )}
      </form>
    </Dialog>
  );
}
