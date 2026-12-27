// file: 画廊用经典脚本，Node 可从 ESM 或 CommonJS 项目加载同一实现。
globalThis.searchMotionCatalog = function searchMotionCatalog(entries, query) {
  const raw = query.trim().toLowerCase();
  const terms = raw.split(/\s+/).filter(Boolean);
  const none = message => ({ hits: [], message: '无匹配。' + message });
  if (!terms.length) {
    return { hits: entries.map(entry => ({ entry, parts: [] })), message: '' };
  }
  const matches = (...fields) => {
    const text = fields.join('\n').toLowerCase();
    return terms.every(term => text.includes(term));
  };
  const hits = [];
  for (const entry of entries) {
    const parts = entry.parts.filter(part => matches(part.id, part.label, part.usage));
    const entryMatch = matches(entry.id, entry.category, entry.title, entry.group, entry.summary, entry.tags);
    if (!parts.length && !entryMatch) continue;
    let score = 0;
    if (entry.id === raw) score += 100;
    else if (parts.some(p => p.id === raw)) score += 90;
    if (terms.every(t => entry.title.toLowerCase().includes(t))) score += 40;
    if (entry.parts.length > 1 && parts.length) score += 25;
    else if (parts.length) score += 15;
    if (entryMatch) score += 10;
    hits.push({ entry, parts, score });
  }
  if (hits.length) {
    hits.sort((a, b) => b.score - a.score);
    return { hits: hits.map(({ entry, parts }) => ({ entry, parts })), message: '' };
  }
  if (terms.includes('减少动效')) {
    return none('请先查控件，再在运行中切换系统动效偏好，检查中断和最终状态。');
  }
  return none('请缩短关键词、换同义词或查阅 references/catalog.md 与 references/effects.md。');
};
