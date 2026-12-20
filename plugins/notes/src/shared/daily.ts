const dailyFile = /^日记\/(\d{4}-\d{2}-\d{2}) · 每日笔记\.md$/;

export function dailyNotePath(date: string): string {
  return `日记/${date} · 每日笔记.md`;
}

export function dailyNoteDate(path: string): string | undefined {
  return dailyFile.exec(path)?.[1];
}
