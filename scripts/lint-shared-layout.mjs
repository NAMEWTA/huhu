const sharedPageClasses = new Set([
  "hu-page",
  "hu-page-head",
  "hu-page-actions",
  "hu-page-body",
  "hu-toolbar-start",
  "hu-toolbar-end",
]);

function classParts(value) {
  if (!value) return [];
  if (value.type === "JSXExpressionContainer") return classParts(value.expression);
  if (value.type === "Literal") return typeof value.value === "string" ? [value.value] : [];
  if (value.type === "TemplateLiteral")
    return [...value.quasis.map(({ value }) => value.cooked ?? ""), ...value.expressions.flatMap(classParts)];
  if (value.type === "ConditionalExpression") return [...classParts(value.consequent), ...classParts(value.alternate)];
  if (value.type === "LogicalExpression" || value.type === "BinaryExpression")
    return [...classParts(value.left), ...classParts(value.right)];
  return [];
}

export default {
  meta: { name: "huhu-shared-layout" },
  rules: {
    "use-shared-layout": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          page: "请用 @huhu/ui 的 PageLayout 或 PageHead 生成页面骨架。",
          card: "内容卡片使用 hu-card 或 Card，纯边框容器使用 hu-panel-frame。",
        },
      },
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name.type !== "JSXIdentifier" || node.name.name !== "className") return;
            const classes = classParts(node.value).flatMap((part) => part.split(/\s+/));
            if (classes.includes("hu-card-alt")) context.report({ node, messageId: "card" });
            else if (classes.some((name) => sharedPageClasses.has(name))) context.report({ node, messageId: "page" });
          },
        };
      },
    },
  },
};
