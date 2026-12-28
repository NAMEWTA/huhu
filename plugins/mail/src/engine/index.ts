export { mailAccountPackageFile, openMailAccounts, type MailAccount, type MailAccountDraft } from "./accounts.js";
export type { MailAccountDefinition, MailAccountSettings } from "./account-definition.js";
export type { MailFolder } from "../shared/mail-folder-visibility.js";
export { MailAccountError, type MailAccountErrorCode, type MailFolderDiscovery } from "./discovery.js";
export { mailPreset, mailProviderSchema, type MailProvider } from "../shared/presets.js";
export { apply, mailCapabilityDescriptors, type MailOptions } from "./registration.js";
export type { MailAttachmentSource } from "./draft-attachments.js";
export { MAX_DRAFT_ATTACHMENT_BYTES } from "../shared/draft-attachment-schema.js";
export {
  MAIL_DRAFT_ATTACHMENTS_SERVICE,
  mailAttachmentPackagePaths,
  mailPackageSelection,
  validateMailPackage,
  withMailSnapshot,
  type MailDraftAttachments,
} from "./drafts.js";
export { MAIL_WEB_ATTACHMENTS_SERVICE, type MailWebAttachmentUpload } from "./web-attachments.js";
export { MAIL_OUTBOX_SERVICE, type MailOutboxService } from "./outbox.js";
export { createMailSmtpTransport, type MailSmtpTransport } from "./smtp.js";
export type { MailLocationTarget } from "./conversations.js";
export type { MailSyncOptions } from "./sync-schedule.js";
export {
  createMailOAuth,
  createMailWebOAuthIssuers,
  type MailOAuthClients,
  type MailOAuthRuntime,
} from "./oauth-provider.js";
export { mailOAuthCapabilityDescriptors } from "./oauth-descriptors.js";
export { MAIL_WEB_OAUTH_SERVICE, type MailWebOAuthCallback, type MailWebOAuthOptions } from "./oauth-sessions.js";
