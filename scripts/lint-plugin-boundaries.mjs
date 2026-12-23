// no-restricted-imports already handles ES imports, re-exports and TS import assignments.
export default {
  meta: { name: "huhu-plugin-boundaries" },
  rules: {
    "no-ui-dependency": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          ui: "插件 engine 和 shared 不得依赖 @huhu/ui 或其子路径。共享类型和规则请从 @huhu/contracts 引用。",
        },
      },
      create(context) {
        function check(source) {
          const value =
            source?.type === "TemplateLiteral" && !source.expressions.length
              ? source.quasis[0].value.cooked
              : source?.value;
          if (typeof value === "string" && (value === "@huhu/ui" || value.startsWith("@huhu/ui/")))
            context.report({ node: source, messageId: "ui" });
        }
        return {
          CallExpression(node) {
            if (node.callee.type === "Identifier" && node.callee.name === "require") check(node.arguments[0]);
          },
          TSImportType(node) {
            check(node.source);
          },
        };
      },
    },
  },
};
