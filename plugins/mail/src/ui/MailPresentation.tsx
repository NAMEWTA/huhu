import { Users } from "lucide-react";

export function MailAvatar({ name, group, unread = 0 }: { name: string; group?: boolean; unread?: number }) {
  return (
    <span className="hu-mail-avatar">
      <span aria-hidden="true">{group ? <Users size={17} /> : (Array.from(name)[0] ?? "?").toUpperCase()}</span>
      {unread > 0 && (
        <span className="hu-mail-unread">
          <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
          <span className="hu-mail-visually-hidden">{unread} 封未读</span>
        </span>
      )}
    </span>
  );
}

export function MailTime({ date, zone }: { date: string | null; zone: string }) {
  if (!date) return null;
  const time = new Date(date);
  return (
    <time dateTime={date} title={time.toLocaleString(undefined, { timeZone: zone })}>
      {time.toLocaleDateString(undefined, { month: "numeric", day: "numeric", timeZone: zone })}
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
