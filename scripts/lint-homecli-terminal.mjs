const allocator = /^(?:@[^/]+\/)?(?:node-pty|pty\.js|ptyw\.js|conpty|node-conpty|rust-pty|koffi|ffi-napi)(?:[-/]|$)/;
const localHelper = /(?:native-pty|agent-pty|protected-launch)/;
const retiredEnvironment = new Set(["HUHU_AGENT_PTY_HOST", "HUHU_PROTECTED_LAUNCH_HELPER"]);

function literal(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && !node.expressions.length) return node.quasis[0].value.cooked;
}

function key(node) {
  return node.computed ? literal(node.property) : node.property.name;
}

export default {
  meta: { name: "huhu-terminal" },
  rules: {
    "use-herdr-core": {
      meta: { type: "problem", schema: [], messages: { core: "HomeCLI 终端由 Herdr Core 托管，请使用已有会话接口。" } },
      create(context) {
        const report = (node) => context.report({ node, messageId: "core" });
        const imported = (source) => {
          const value = literal(source);
          if (value && (allocator.test(value) || localHelper.test(value))) report(source);
        };
        return {
          ImportDeclaration: (node) => imported(node.source),
          ImportExpression: (node) => imported(node.source),
          ExportNamedDeclaration: (node) => imported(node.source),
          ExportAllDeclaration: (node) => imported(node.source),
          MemberExpression(node) {
            const env = node.object;
            if (
              env.type === "MemberExpression" &&
              env.object.name === "process" &&
              key(env) === "env" &&
              retiredEnvironment.has(key(node))
            )
              report(node);
          },
          CallExpression(node) {
            if (node.callee.name === "require") imported(node.arguments[0]);
            if (
              node.callee.type !== "MemberExpression" ||
              key(node.callee) !== "call" ||
              literal(node.arguments[0]) !== "terminal.run"
            )
              return;
            const options = node.arguments[1];
            if (options?.type !== "ObjectExpression") return;
            const argv = options.properties.find(
              (p) => p.type === "Property" && (p.key.name ?? literal(p.key)) === "argv",
            )?.value;
            if (argv?.type === "ArrayExpression" && localHelper.test(literal(argv.elements[0]) ?? ""))
              report(argv.elements[0]);
          },
        };
      },
    },
  },
};
