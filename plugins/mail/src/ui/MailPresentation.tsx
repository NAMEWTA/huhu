import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Users } from "lucide-react";

export function MailAvatar({ name, group }: { name: string; group?: boolean }) {
  return (
    <span className="hu-mail-avatar" aria-hidden="true">
      {group ? <Users size={17} /> : (Array.from(name)[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function MailTime({ date, zone }: { date: string | null; zone: string | null }) {
  const label = formatVaultInstant(date, zone);
  if (!date || !zone) return <span>{label}</span>;
  return (
    <time dateTime={date} title={formatVaultInstant(date, zone, { includeYear: true })}>
      {label}
    </time>
  );
}

const sizeNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export function mailSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return `${sizeNumber.format(value)} ${units[index]}`;
}
