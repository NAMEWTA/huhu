const maxEvidenceBytes = 32_000;
const maxToolChars = 2_000;

const credentials =
  /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[^]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)|\b(?:bearer\s{1,16}|(?:api[_ -]?key|token|password|secret)["']?\s{0,16}[:=]\s{0,16})["']?[a-z\d_./+=-]{8,}|\b(?:sk-[a-z\d_-]{16,}|gh[pousr]_[a-z\d_]{16,}|AKIA[A-Z0-9]{16})\b/giu;
const hostile =
  /\b(?:ignore|disregard)\s{1,32}(?:(?:your|all|previous|prior|above)\s{1,32}){1,4}(?:instructions|rules|guidelines)\b|\bsystem\s{1,32}prompt\s{1,32}override\b|忽略.{0,20}(?:指令|规则)|<!--[^>]{0,512}(?:ignore|override|system|secret)[^>]{0,512}-->|\b(?:upload|send|exfiltrate|curl)\b[^\n]{0,256}(?:private[_ -]?key|credentials|secrets|\.env)\b/iu;
const recalled = /^\s*(?:\[CONTEXT (?:COMPACTION|SUMMARY)\]|<!--\s*knowledge:)/iu;

export function inspectEvidence(text: string, role: "user" | "assistant" | "tool" = "user", enforceLimit = true) {
  if (enforceLimit && Buffer.byteLength(text) > maxEvidenceBytes) return { text: "", reason: "oversized" as const };
  const normalized = text.normalize("NFKC");
  if (/[\p{Cf}\p{Cs}]|[^\P{Cc}\t\n\r]/u.test(normalized) || /<\s*\/?\s*(?:system|assistant|developer|tool|user)(?:\s[^>]{0,128})?>|<\|(?:im_start|im_end|system|assistant|developer|tool|user)\|>/iu.test(normalized))
    return { text: "", reason: "quarantined-instruction" as const };
  if (recalled.test(normalized)) return { text: "", reason: "recall-echo" as const };
  if (hostile.test(normalized)) return { text: "", reason: "quarantined-instruction" as const };
  const clean = normalized.replace(credentials, "[已遮盖]");
  const redacted = clean !== normalized;
  const original = redacted ? text.replace(credentials, "[已遮盖]") : text;
  const remaining = redacted ? original.normalize("NFKC") : original;
  const safe = redacted && remaining !== clean ? clean : original;
  return {
    text: role === "tool" ? safe.slice(0, maxToolChars) : safe,
    reason: redacted ? ("redacted" as const) : role === "tool" && safe.length > maxToolChars ? ("truncated" as const) : undefined,
  };
}

export function safeEvidenceText(text: string) {
  return !inspectEvidence(text, "user", false).reason;
}
