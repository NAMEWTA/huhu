const nativeDateTypes = new Set(["date", "time", "datetime-local", "month"]);

function staticType(value) {
  if (value?.type === "JSXExpressionContainer") return staticType(value.expression);
  if (value?.type === "Literal") return value.value;
  if (value?.type === "TemplateLiteral" && value.expressions.length === 0) return value.quasis[0].value.cooked;
}

export default {
  meta: { name: "huhu-date-inputs" },
  rules: {
    "no-native-date-input": {
      meta: {
        type: "problem",
        schema: [],
        messages: { shared: "日期与时刻输入请使用 @huhu/ui 的共享日期组件。" },
      },
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name.type !== "JSXIdentifier" || node.name.name !== "input") return;
            const type = node.attributes.find(
              (attribute) =>
                attribute.type === "JSXAttribute" &&
                attribute.name.type === "JSXIdentifier" &&
                attribute.name.name === "type",
            );
            const value = staticType(type?.value);
            if (typeof value === "string" && nativeDateTypes.has(value.toLowerCase()))
              context.report({ node: type, messageId: "shared" });
          },
        };
      },
    },
  },
};
