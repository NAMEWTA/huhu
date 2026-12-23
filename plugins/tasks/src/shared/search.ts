/** 任务搜索按空白拆词，标题、正文和各级分类路径须命中所有词。 */
export function matchesQuery(
  task: { title: string; body: string; folderPath: readonly string[] },
  query: string,
): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = `${task.title}\n${task.body}\n${task.folderPath.join(" / ")}`.toLowerCase();
  return terms.every((term) => hay.includes(term));
}
