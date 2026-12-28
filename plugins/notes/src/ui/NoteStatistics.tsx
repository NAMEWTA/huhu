import { useDeferredValue, useMemo } from "react";
import { n } from "./i18n.js";

// 只在状态栏更新统计。等首次结果就绪再显示，区分未计算与空文档。
export function NoteStatistics({ text }: { text: string }) {
  // 字数 / 行数：对延后的文本单遍统计（5,000 行文档每次按键都做正则 + split 会占掉输入延迟预算）
  const t = useDeferredValue<string | null>(text, null);
  const stats = useMemo(() => {
    if (t === null) return null;
    let chars = 0;
    let lines = 1;
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i);
      if (c === 10) lines++;
      // ASCII 空白快速判断；非 ASCII 才用正则（全角空格 U+3000、NBSP 等也不算字数）
      if (c > 127 ? !/\s/.test(t[i] as string) : c !== 32 && c !== 10 && c !== 13 && c !== 9) chars++;
    }
    return { chars, lines };
  }, [t]);
  if (!stats) return null;
  return (
    <>
      <span>{n.words(stats.chars)}</span>
      <span>{n.lines(stats.lines)}</span>
    </>
  );
}
