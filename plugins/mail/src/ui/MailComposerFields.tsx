import { mailSize } from "./MailPresentation.js";
import { Banner, CollapsibleRow, Select } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { ChevronDown, ChevronRight } from "lucide-react";
import { EditorContent } from "@tiptap/react";
import { MailField } from "./MailAccountDialog.js";
import type { MailComposerModel } from "./MailComposer.js";

const attachmentStatus = { ready: "已保存", missing: "文件缺失", corrupt: "文件已损坏", unreadable: "无法读取" };

export function renderComposerFields(model: MailComposerModel) {
  const {
    readOnly,
    onSenderChange,
    recipientsId,
    addressId,
    copiesId,
    attachmentsId,
    senderControl,
    recipientControl,
    attachmentsGroup,
    attachmentInput,
    setDeparting,
    reply,
    unverified,
    attachments,
    accountId,
    setAccountId,
    addresses,
    setAddresses,
    subject,
    setSubject,
    editedFields,
    editorError,
    attachmentNotice,
    recovery,
    busy,
    fieldError,
    link,
    setLink,
    copiesOpen,
    setCopiesOpen,
    copiesLocked,
    copiesVisible,
    addressesOpen,
    setAddressesOpen,
    compactAddresses,
    addressesVisible,
    setEdited,
    editor,
    picker,
    attachmentEnabled,
    addAttachment,
    removeAttachment,
    sender,
    shownAttachments,
    originalAttachments,
    senderOptions,
    senderInList,
    omitSourceAttachment,
    applyLink,
    addressFields,
  } = model;
  function addressField({ key, label }: (typeof addressFields)[number]) {
    return (
      <MailField
        key={key}
        label={label}
        {...(fieldError?.name === key && { error: fieldError.message, errorId: `${recipientsId}-error` })}
        control={(id) => (
          <input
            id={id}
            ref={key === "to" ? recipientControl : undefined}
            name={key}
            inputMode="email"
            aria-invalid={fieldError?.name === key || undefined}
            aria-describedby={fieldError?.name === key ? `${recipientsId} ${recipientsId}-error` : recipientsId}
            autoCapitalize="none"
            spellCheck={false}
            value={addresses[key]}
            onChange={(e) => {
              const next = { ...editedFields.current.addresses, [key]: e.target.value };
              editedFields.current.addresses = next;
              setAddresses(next);
              setEdited();
            }}
          />
        )}
      />
    );
  }

  const [primaryAddress, ...copyAddresses] = addressFields;
  return (
    <div className="hu-mail-compose-content">
      <fieldset className="hu-mail-fields" disabled={readOnly || !!recovery || busy !== null}>
        <legend className="hu-mail-visually-hidden">邮件内容</legend>
        {compactAddresses && (
          <div className="hu-mail-row">
            <Button
              variant="ghost"
              icon={addressesVisible ? ChevronDown : ChevronRight}
              aria-expanded={addressesVisible}
              aria-controls={addressId}
              onClick={() => setAddressesOpen(!addressesOpen)}
            >
              发件人、收件人和主题
            </Button>
            {!addressesVisible && (
              <span className="hu-mail-help">
                {sender?.definition.settings.email || "未选发件人"} → {addresses.to || "未填收件人"} ·{" "}
                {subject || "未填写主题"}
              </span>
            )}
          </div>
        )}
        <div id={addressId} hidden={!addressesVisible}>
          <div className="hu-mail-address-fields">
            <MailField
              label="发件人"
              control={(id) => (
                <Select
                  id={id}
                  ref={senderControl}
                  name="accountId"
                  disabled={!!reply}
                  value={accountId}
                  onChange={(e) => {
                    editedFields.current.accountId = e.target.value;
                    setAccountId(e.target.value);
                    onSenderChange(e.target.value || null);
                    setEdited();
                  }}
                >
                  {!reply && <option value="">稍后选择发件人</option>}
                  {accountId && !senderInList && (
                    <option value={accountId} disabled>
                      {sender?.definition.settings.email ?? "原邮箱不可用"}
                    </option>
                  )}
                  {senderOptions.map(({ accountId, definition: { settings } }) => (
                    <option key={accountId} value={accountId}>
                      {settings.label ? `${settings.label} · ` : ""}
                      {settings.email}
                    </option>
                  ))}
                </Select>
              )}
            />
            <p id={recipientsId} className="hu-mail-help">
              多个邮箱地址用逗号分隔。
            </p>
            {addressField(primaryAddress)}
            <span className="hu-mail-copies-toggle">
              <Button
                variant="ghost"
                icon={copiesVisible ? ChevronDown : ChevronRight}
                aria-expanded={copiesVisible}
                aria-controls={copiesId}
                disabled={copiesLocked}
                onClick={() => setCopiesOpen(!copiesOpen)}
              >
                抄送 / 密送
              </Button>
            </span>
            <div id={copiesId} className="hu-mail-addresses" hidden={!copiesVisible}>
              {copiesVisible && copyAddresses.map(addressField)}
            </div>
            <MailField
              label="主题"
              {...(fieldError?.name === "subject" && {
                error: fieldError.message,
                errorId: `${recipientsId}-error`,
              })}
              control={(id) => (
                <input
                  id={id}
                  name="subject"
                  aria-invalid={fieldError?.name === "subject" || undefined}
                  aria-describedby={fieldError?.name === "subject" ? `${recipientsId}-error` : undefined}
                  value={subject}
                  maxLength={8192}
                  onChange={(e) => {
                    editedFields.current.subject = e.target.value;
                    setSubject(e.target.value);
                    setEdited();
                  }}
                />
              )}
            />
          </div>
        </div>
        <div className="hu-mail-row" aria-label="正文格式" role="group">
          <Button disabled={editorError || !editor} onClick={() => editor?.chain().focus().toggleBold().run()}>
            粗体
          </Button>
          <Button
            disabled={editorError || !editor}
            onClick={() => setLink(link === null ? "" : null)}
            aria-expanded={link !== null}
          >
            添加链接
          </Button>
        </div>
        {link !== null && (
          <div className="hu-mail-row">
            <MailField
              label="链接地址"
              control={(id) => <input id={id} name="link" value={link} onChange={(e) => setLink(e.target.value)} />}
            />
            <Button onClick={applyLink}>插入链接</Button>
          </div>
        )}
        {editorError && <Banner>此草稿的正文格式无法在当前编辑器中修改，原正文仍保留。</Banner>}
        <EditorContent className="hu-mail-editor" editor={editor} />
        {(attachments.length > 0 || originalAttachments.length > 0 || !readOnly) && (
          <section className="hu-mail-attachments" aria-labelledby={attachmentsId} tabIndex={-1} ref={attachmentsGroup}>
            <div className="hu-mail-row">
              <h3 id={attachmentsId}>附件</h3>
              {attachmentEnabled && (
                <Button
                  type="button"
                  disabled={!!unverified}
                  loading={busy === "prepare-attachment" || busy === "attach"}
                  onClick={() => (picker ? void addAttachment() : attachmentInput.current?.click())}
                >
                  添加附件
                </Button>
              )}
              {attachmentEnabled && !picker && (
                <input
                  ref={attachmentInput}
                  type="file"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) void addAttachment(file);
                  }}
                />
              )}
              <span className="hu-mail-help" role="status">
                {attachmentNotice}
              </span>
            </div>
            {!readOnly && !attachmentEnabled && <p className="hu-mail-help">当前连接未提供附件选择或上传。</p>}
            {shownAttachments.length > 0 && (
              <ul aria-label="已有附件" role="list">
                {shownAttachments.map(({ digest, name, size, state }) => (
                  <CollapsibleRow
                    as="li"
                    key={digest}
                    className="hu-mail-row"
                    collapsing={!attachments.some((row) => row.digest === digest)}
                    onCollapsed={() => setDeparting((rows) => rows.filter(({ row }) => row.digest !== digest))}
                  >
                    <span>
                      {name} · {mailSize(size)} · {attachmentStatus[state]}
                    </span>
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`移除附件 ${name}`}
                        disabled={busy !== null}
                        onClick={() => void removeAttachment(digest)}
                      >
                        移除
                      </Button>
                    )}
                  </CollapsibleRow>
                ))}
              </ul>
            )}
            {originalAttachments.length > 0 && (
              <ul aria-label="原邮件附件" role="list">
                {originalAttachments.map(({ name, available, index }) => (
                  <li className="hu-mail-row" key={index}>
                    <span>
                      {name} · {available ? "保存后携带" : "仅显示文件名，暂未下载"}
                    </span>
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={`不转发 ${name}`}
                        onClick={() => omitSourceAttachment(index)}
                      >
                        不转发
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </fieldset>
    </div>
  );
}
