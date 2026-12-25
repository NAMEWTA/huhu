const UNITS = ["B", "KB", "MB", "GB"] as const;

/** SSH counters use the existing base-1024 file-size convention, never
 * reinterpret measured bytes or claim network payload not in the snapshot. */
export function formatSshBytes(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  let amount = value;
  let index = 0;
  while (amount >= 1024 && index < UNITS.length - 1) {
    amount /= 1024;
    index += 1;
  }
  if (index === 0) {
    if (amount > 0 && amount < 0.1) return "<0.1 B";
    return `${Number.isInteger(amount) ? amount : amount.toFixed(1)} B`;
  }
  return `${amount.toFixed(1)} ${UNITS[index]!}`;
}

export function formatSshByteRate(value: number): string {
  const bytes = formatSshBytes(value);
  return bytes === "—" ? bytes : bytes + "/s";
}
