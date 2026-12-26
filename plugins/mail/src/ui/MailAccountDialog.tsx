import { AnchoredPopover, type DialogPresentation, CopyFeedbackButton, Dialog, Field, Select } from "@huhu/ui";
import { StepFlow } from "@huhu/ui/step-flow";
import { Button, Disclosure } from "@huhu/ui/controls";
import { CapabilityError, host, useEngine } from "@huhu/workbench";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import type { MailAccountSettings } from "../engine/account-definition.js";
import type { MailFolder } from "../shared/mail-folder-visibility.js";
import { mailPreset, mailProviderSchema, type MailEndpoint, type MailProvider } from "../shared/presets.js";
import type { MailAccount } from "./mail-types.js";
import { MailOAuthControls } from "./MailOAuthControls.js";

type Connection = { setupId: string; folders: (MailFolder & { selectable: boolean; selected: boolean })[] };
type EndpointFields = Omit<MailEndpoint, "port"> & { port: string };
type AccountForm = Omit<MailAccountSettings, "imap" | "smtp"> & { imap: EndpointFields; smtp: EndpointFields };

const providersByDomain: Readonly<Record<string, MailProvider>> = {
  "gmail.com": "gmail",
  "googlemail.com": "gmail",
  "outlook.com": "outlook",
  "hotmail.com": "outlook",
  "live.com": "outlook",
  "qq.com": "qq",
  "foxmail.com": "qq",
  "163.com": "163",
  "icloud.com": "icloud",
  "me.com": "icloud",
  "mac.com": "icloud",
  "yahoo.com": "yahoo",
  "aliyun.com": "aliyun",
  "189.cn": "189",
  "sohu.com": "sohu",
  "sina.com": "sina",
  "139.com": "139",
  "21cn.com": "21cn",
  "88.com": "perfect",
  "111.com": "perfect",
  "email.cn": "perfect",
  "aol.com": "aol",
  "yandex.com": "yandex",
  "mail.ru": "mailru",
};

function defaults(provider: MailProvider, email = "", label = ""): AccountForm {
  const preset = mailPreset(provider, email);
  return fromSettings({ ...preset, email, label, auth: preset.credentials[0]!.method });
}

function fromSettings(settings: MailAccountSettings): AccountForm {
  const { provider, email, label, auth, imap, smtpEnabled, smtp } = settings;
  return {
    provider,
    email,
    label,
    auth,
    imap: { ...imap, port: String(imap.port) },
    smtpEnabled,
    smtp: { ...smtp, port: String(smtp.port) },
  };
}

export function MailField({
  label,
  control,
  error,
  errorId,
}: {
  label: string;
  control(id: string): ReactElement;
  error?: string;
  errorId?: string;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      {control(id)}
      {error && (
        <span id={errorId} className="hu-field-error" role="alert">
          {error}
        </span>
      )}
    </Field>
  );
}

function ServerFields({
  label,
  endpoint,
  onChange,
  disabled,
}: {
  label: string;
  endpoint: EndpointFields;
  onChange(value: EndpointFields): void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="hu-mail-group" disabled={disabled} hidden={disabled}>
      <legend>{label}</legend>
      <div className="hu-mail-server">
        <MailField
          label={`${label} 主机`}
          control={(id) => (
            <input
              id={id}
              name={`${label}-host`}
              value={endpoint.host}
              required={!disabled}
              spellCheck={false}
              autoCapitalize="none"
              onChange={(e) => onChange({ ...endpoint, host: e.target.value })}
            />
          )}
        />
        <MailField
          label={`${label} 端口`}
          control={(id) => (
            <input
              id={id}
              name={`${label}-port`}
              type="number"
              min={1}
              max={65535}
              value={endpoint.port}
              required={!disabled}
              onChange={(e) => onChange({ ...endpoint, port: e.target.value })}
            />
          )}
        />
        <MailField
          label={`${label} 安全模式`}
          control={(id) => (
            <Select
              id={id}
              name={`${label}-security`}
              value={endpoint.security}
              onChange={(e) => onChange({ ...endpoint, security: e.target.value as MailEndpoint["security"] })}
            >
              <option value="tls">TLS</option>
              <option value="starttls">STARTTLS</option>
              <option value="none">无加密</option>
            </Select>
          )}
        />
      </div>
    </fieldset>
  );
}

export function MailAccountDialog({
  presentation,
  repair,
  onClose,
  onSaved,
}: { repair?: MailAccount; onClose(): void; onSaved(accountId: string): void } & {
  presentation?: DialogPresentation;
}) {
  const engine = useEngine();
  const formId = useId();
  const authErrorId = useId();
  const credentialInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const infoPanel = useRef<HTMLDivElement>(null);
  const guideId = useId();
  const [guideAnchor, setGuideAnchor] = useState<HTMLButtonElement | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const testing = useRef<AbortController | null>(null);
  const providerChosen = useRef(false);
  const session = useRef<string | null>(null);
  const saving = useRef<AbortController | null>(null);
  const [form, setForm] = useState(() => (repair ? fromSettings(repair.definition.settings) : defaults("custom_imap")));
  const [step, setStep] = useState(0);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [busy, setBusy] = useState<"test" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  function cancelActivity() {
    const controller = testing.current;
    testing.current = null;
    controller?.abort();
    saving.current?.abort();
    saving.current = null;
    const setupId = session.current;
    session.current = null;
    if (setupId) void engine.call("mail.accounts.cancelSetup", { setupId }, { write: true }).catch(() => undefined);
  }
  useEffect(() => cancelActivity, [engine]);

  /** Any change to connection inputs drops the earlier verification. A response that arrives later is discarded. */
  function invalidate() {
    testing.current?.abort();
    testing.current = null;
    setConnection(null);
    setAuthError(null);
    setBusy(null);
    setError(null);
    // The folder step only exists for a verified connection.
    setStep((current) => (current === 2 ? 1 : current));
    const setupId = session.current;
    session.current = null;
    if (setupId) void engine.call("mail.accounts.cancelSetup", { setupId }, { write: true }).catch(() => undefined);
  }

  function change(update: AccountForm) {
    invalidate();
    setForm(update);
  }

  function changeEmail(email: string) {
    const domain = email
      .trim()
      .toLowerCase()
      .match(/^[^@\s]+@([^@\s]+\.[^@\s]+)$/)?.[1];
    if (!repair && !providerChosen.current && domain) {
      const provider = Object.hasOwn(providersByDomain, domain) ? providersByDomain[domain]! : "custom_imap";
      if (provider !== form.provider) {
        change(defaults(provider, email, form.label));
        return;
      }
    }
    const before = mailPreset(form.provider, form.email);
    const next = mailPreset(form.provider, email);
    const imap = form.imap.host === before.imap.host ? { ...form.imap, host: next.imap.host } : form.imap;
    const smtp = form.smtp.host === before.smtp.host ? { ...form.smtp, host: next.smtp.host } : form.smtp;
    change({ ...form, email, imap, smtp });
  }

  /** Step 1 holds every connection input. An invalid one keeps the user here and receives focus. */
  function validateInfo(): boolean {
    const controls = infoPanel.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select") ?? [];
    for (const control of controls) {
      if (control.checkValidity()) continue;
      if (!control.closest("[hidden]")) {
        control.focus();
        control.reportValidity();
      }
      return false;
    }
    return true;
  }

  async function testConnection() {
    if (form.auth === "oauth2" || !formRef.current || testing.current || saving.current) return;
    if (repair) {
      if (!formRef.current.reportValidity()) return;
    } else if (!validateInfo()) {
      setStep(0);
      return;
    }
    const password = String(new FormData(formRef.current).get("password") ?? "");
    const settings = {
      ...form,
      imap: { ...form.imap, port: Number(form.imap.port) },
      smtp: { ...form.smtp, port: Number(form.smtp.port) || 465 },
    };
    invalidate();
    const controller = new AbortController();
    testing.current = controller;
    setBusy("test");
    try {
      const input = repair
        ? { accountId: repair.accountId, expectedRevision: repair.revision, password }
        : { settings, password };
      const result = await engine.call<Connection>("mail.accounts.testConnection", input, {
        write: true,
        signal: controller.signal,
      });
      if (testing.current !== controller) {
        void engine
          .call("mail.accounts.cancelSetup", { setupId: result.setupId }, { write: true })
          .catch(() => undefined);
        return;
      }
      session.current = result.setupId;
      setConnection(result);
      if (!repair) setStep(2);
    } catch (err) {
      if (testing.current === controller) {
        if (err instanceof CapabilityError && err.details?.reason === "authentication") {
          setAuthError(err.message);
          if (repair) credentialInput.current?.focus();
          else setError(err.message + " 返回上一步修改凭据后重试。");
        } else {
          setError(
            err instanceof CapabilityError && (err.code !== "INVALID_INPUT" || err.details?.reason)
              ? err.message
              : "连接测试失败，请检查邮箱地址、凭据及服务器设置。",
          );
        }
      }
    } finally {
      if (testing.current === controller) {
        testing.current = null;
        setBusy(null);
      }
    }
  }

  async function save() {
    if (saving.current) return;
    if (!connection) return repair ? testConnection() : setStep(1);
    const { setupId, folders } = connection;
    const selected = folders.filter(({ selected }) => selected).map(({ path }) => path);
    if (!selected.includes("INBOX")) {
      setError("请至少选择 INBOX。");
      return;
    }
    const controller = new AbortController();
    saving.current = controller;
    setBusy("save");
    setError(null);
    try {
      const input = repair ? { setupId } : { setupId, folders: selected };
      const { accountId } = await engine.call<{ accountId: string }>("mail.accounts.save", input, {
        write: true,
        signal: controller.signal,
      });
      if (saving.current === controller) onSaved(accountId);
    } catch (err) {
      if (saving.current !== controller) return;
      if (
        err instanceof CapabilityError &&
        (err.details?.reason === "discovery-required" || err.code === "VERSION_CONFLICT")
      )
        invalidate();
      setError(err instanceof CapabilityError ? err.message : "暂时无法确认保存结果，请重试或查看邮箱列表。");
    } finally {
      if (saving.current === controller) {
        saving.current = null;
        setBusy(null);
      }
    }
  }

  const oauthProvider =
    form.auth === "oauth2" && (form.provider === "gmail" || form.provider === "outlook") ? form.provider : null;
  const steps = oauthProvider
    ? [
        { id: "info", label: "账户信息" },
        { id: "verify", label: "验证连接" },
      ]
    : [
        { id: "info", label: "账户信息" },
        { id: "verify", label: "验证连接" },
        { id: "folders", label: "选择文件夹" },
      ];
  const last = steps.length - 1;

  function forward() {
    setError(null);
    if (step === 0) {
      if (!validateInfo()) return;
      if (connection) {
        setStep(2);
        return;
      }
      setStep(1);
      if (!oauthProvider) void testConnection();
    } else if (step === 1) {
      if (connection) setStep(2);
      else void testConnection();
    } else void save();
  }

  /** Going back never keeps a verification running for connection inputs the user is about to change. */
  function back() {
    if (saving.current || step === 0) return;
    if (testing.current) invalidate();
    setError(null);
    setStep(step - 1);
  }

  const preset = mailPreset(form.provider, form.email);
  const desktopHost = host();
  const credential = preset.credentials.find(({ method }) => method === form.auth)?.label ?? "邮箱密码";
  const close = () => {
    if (!repair && saving.current) return;
    cancelActivity();
    onClose();
  };

  const guide = (
    <div className="hu-mail-help">
      {!repair && preset.hint}{" "}
      {desktopHost?.copyText ? (
        <CopyFeedbackButton
          label="复制配置指南链接"
          text="复制配置指南链接"
          value={preset.guideUrl}
          writeText={desktopHost.copyText}
          successMessage="配置指南链接已复制。"
        />
      ) : (
        <a href={preset.guideUrl} target="_blank" rel="noopener noreferrer">
          邮箱配置指南
        </a>
      )}
    </div>
  );
  const credentialField = form.auth !== "oauth2" && (
    <MailField
      label={`${repair ? "新" : ""}${credential}（必填）`}
      {...(authError && { error: authError, errorId: authErrorId })}
      control={(id) => (
        <input
          key={`${form.provider}:${form.auth}`}
          ref={credentialInput}
          id={id}
          name="password"
          required
          type="password"
          autoComplete="current-password"
          maxLength={4096}
          aria-invalid={!!authError || undefined}
          aria-describedby={authError ? authErrorId : undefined}
          onChange={invalidate}
        />
      )}
    />
  );
  const folderList = connection && !repair && (
    <fieldset className="hu-mail-group">
      <legend>订阅文件夹</legend>
      {connection.folders.map((folder) => (
        <label className="hu-mail-check" key={folder.path}>
          <input
            type="checkbox"
            name="folders"
            disabled={!folder.selectable}
            checked={folder.selected}
            onChange={(e) => {
              const selected = e.target.checked;
              setError(null);
              setConnection({
                ...connection,
                folders: connection.folders.map((item) => (item.path === folder.path ? { ...item, selected } : item)),
              });
            }}
          />
          {folder.path}
          {!folder.selectable && "（不可选择）"}
        </label>
      ))}
    </fieldset>
  );

  if (repair) {
    return (
      <Dialog
        {...(presentation ?? { open: true })}
        title="修复邮箱认证"
        description={`只更新当前资料库中 ${repair.definition.settings.email} 的邮箱凭据。`}
        onClose={close}
        wide
        error={error}
        actions={
          <>
            <Button onClick={close}>取消</Button>
            <Button type="submit" form={formId} variant="primary" disabled={!connection} loading={busy === "save"}>
              保存新认证
            </Button>
          </>
        }
      >
        <form
          id={formId}
          ref={formRef}
          className="hu-mail-form"
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset className="hu-mail-fields" disabled={busy === "save"}>
            <legend className="hu-mail-visually-hidden">邮箱配置</legend>
            <p>
              IMAP {form.imap.host}:{form.imap.port}
            </p>
            {credentialField}
            {guide}
            {oauthProvider ? (
              <MailOAuthControls
                key={JSON.stringify([form.provider, form.email, form.label, form.smtpEnabled, repair.revision])}
                input={{
                  provider: oauthProvider,
                  email: form.email,
                  label: form.label,
                  smtp: form.smtpEnabled,
                  repair: { accountId: repair.accountId, expectedRevision: repair.revision },
                }}
                valid={() => formRef.current?.reportValidity() ?? false}
                onSaved={onSaved}
              />
            ) : (
              <div>
                <Button
                  type={connection ? "button" : "submit"}
                  onClick={connection ? () => void testConnection() : undefined}
                  loading={busy === "test"}
                >
                  {connection ? "重新测试新认证" : "测试新认证"}
                </Button>
              </div>
            )}
            <div role="status">{connection ? "新凭据已通过 IMAP 测试，保存后在当前账号生效。" : ""}</div>
          </fieldset>
        </form>
      </Dialog>
    );
  }

  const primary =
    step === 0 ? (
      <Button type="submit" form={formId} variant="primary">
        下一步
      </Button>
    ) : step === last ? (
      <Button type="submit" form={formId} variant="primary" disabled={!connection} loading={busy === "save"}>
        保存邮箱
      </Button>
    ) : oauthProvider ? null : (
      <Button type="submit" form={formId} variant="primary" loading={busy === "test"}>
        {connection ? "继续" : "验证并继续"}
      </Button>
    );

  return (
    <Dialog
      {...(presentation ?? { open: true })}
      compact
      busy={busy === "save"}
      title="添加邮箱"
      onClose={close}
      error={error}
      actions={
        <>
          <Button disabled={busy === "save"} onClick={step === 0 ? close : back}>
            {step === 0 ? "收起" : busy === "test" ? "取消验证" : "上一步"}
          </Button>
          {primary}
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        className="hu-mail-form"
        method="post"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          forward();
        }}
      >
        <fieldset className="hu-mail-fields" disabled={busy === "save"}>
          <legend className="hu-mail-visually-hidden">邮箱配置</legend>
          <StepFlow
            compact
            steps={steps}
            activeStep={step}
            ariaLabel="添加邮箱的步骤"
            focusTarget={(index) => (index === 0 && authError ? credentialInput.current : undefined)}
            renderStep={(current) =>
              current.id === "info" ? (
                <div ref={infoPanel} className="hu-mail-step hu-mail-step-info">
                  <MailField
                    label="邮箱地址（必填）"
                    control={(id) => (
                      <input
                        id={id}
                        name="email"
                        type="email"
                        autoComplete="username"
                        spellCheck={false}
                        autoCapitalize="none"
                        required
                        value={form.email}
                        onChange={(e) => changeEmail(e.target.value)}
                      />
                    )}
                  />
                  <MailField
                    label="显示名称"
                    control={(id) => (
                      <input
                        id={id}
                        name="label"
                        value={form.label}
                        maxLength={80}
                        onChange={(e) => change({ ...form, label: e.target.value })}
                      />
                    )}
                  />
                  <MailField
                    label="邮箱提供商"
                    control={(id) => (
                      <Select
                        id={id}
                        name="provider"
                        value={form.provider}
                        onChange={(e) => {
                          providerChosen.current = true;
                          change(defaults(e.target.value as MailProvider, form.email, form.label));
                        }}
                      >
                        {mailProviderSchema.options.map((provider) => (
                          <option key={provider} value={provider}>
                            {mailPreset(provider).label}
                          </option>
                        ))}
                      </Select>
                    )}
                  />
                  <MailField
                    label="认证方式"
                    control={(id) => (
                      <Select
                        id={id}
                        name="auth"
                        value={form.auth}
                        onChange={(e) => change({ ...form, auth: e.target.value as AccountForm["auth"] })}
                      >
                        {preset.credentials.map((option) => (
                          <option key={option.method} value={option.method}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  />
                  <div className="hu-mail-step-connection">
                    {credentialField}
                    <p className="hu-mail-help">邮箱凭据将保存在当前资料库中。请限制备份和 Git 同步历史的访问权限。</p>
                    {form.auth !== "oauth2" && (
                      <Disclosure key={form.provider} label="收发服务器" defaultOpen={form.provider === "custom_imap"}>
                        <div className="hu-mail-step-server-settings">
                          <ServerFields
                            label="IMAP"
                            endpoint={form.imap}
                            onChange={(imap) => change({ ...form, imap })}
                          />
                          <label className="hu-mail-check">
                            <input
                              type="checkbox"
                              name="smtpEnabled"
                              checked={form.smtpEnabled}
                              onChange={(e) => change({ ...form, smtpEnabled: e.target.checked })}
                            />
                            启用 SMTP 发送
                          </label>
                          <ServerFields
                            label="SMTP"
                            endpoint={form.smtp}
                            disabled={!form.smtpEnabled}
                            onChange={(smtp) => change({ ...form, smtp })}
                          />
                        </div>
                      </Disclosure>
                    )}
                    {oauthProvider && (
                      <label className="hu-mail-check">
                        <input
                          type="checkbox"
                          checked={form.smtpEnabled}
                          onChange={(event) => change({ ...form, smtpEnabled: event.currentTarget.checked })}
                        />
                        授权包含发送权限时启用发送
                      </label>
                    )}
                    <div>
                      <Button
                        ref={setGuideAnchor}
                        variant="ghost"
                        aria-expanded={guideOpen}
                        aria-controls={guideOpen ? guideId : undefined}
                        aria-haspopup="dialog"
                        onClick={() => setGuideOpen(!guideOpen)}
                      >
                        配置指南
                      </Button>
                      <AnchoredPopover
                        id={guideId}
                        variant="panel"
                        role="dialog"
                        aria-label="配置指南"
                        anchor={guideAnchor}
                        open={guideOpen}
                        onOpenChange={setGuideOpen}
                        returnFocus={guideAnchor}
                      >
                        {guide}
                      </AnchoredPopover>
                    </div>
                  </div>
                </div>
              ) : current.id === "verify" ? (
                <div className="hu-mail-step hu-mail-step-verify">
                  <h3 data-step-focus tabIndex={-1}>
                    测试连接
                  </h3>
                  <dl className="hu-mail-summary">
                    <dt>邮箱地址</dt>
                    <dd>{form.email}</dd>
                    <dt>提供商</dt>
                    <dd>{preset.label}</dd>
                    {!oauthProvider && (
                      <>
                        <dt>IMAP</dt>
                        <dd>
                          {form.imap.host}:{form.imap.port}
                        </dd>
                      </>
                    )}
                  </dl>
                  {oauthProvider ? (
                    step === 1 && (
                      <MailOAuthControls
                        key={JSON.stringify([form.provider, form.email, form.label, form.smtpEnabled])}
                        input={{
                          provider: oauthProvider,
                          email: form.email,
                          label: form.label,
                          smtp: form.smtpEnabled,
                        }}
                        valid={() => validateInfo()}
                        onSaved={onSaved}
                      />
                    )
                  ) : (
                    <p role="status">
                      {busy === "test"
                        ? "正在验证连接…"
                        : connection
                          ? "IMAP 连接已验证。"
                          : "点击「验证并继续」测试连接并发现文件夹。"}
                    </p>
                  )}
                </div>
              ) : (
                <div className="hu-mail-step hu-mail-step-folders">
                  {connection && <p role="status">IMAP 连接成功。</p>}
                  {folderList}
                </div>
              )
            }
          />
        </fieldset>
      </form>
    </Dialog>
  );
}
