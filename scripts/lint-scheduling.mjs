function memberName(node) {
  if (node?.type !== "MemberExpression") return undefined;
  return node.computed ? node.property.value : node.property.name;
}

function callableName(node) {
  return node?.type === "Identifier" ? node.name : memberName(node);
}

// A one-shot timeout is legal. A callback that explicitly queues itself is periodic.
function queuesItself(node) {
  const callback = node.arguments[0];
  if (callback?.type !== "Identifier") return false;
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "FunctionDeclaration" && parent.id?.name === callback.name) return true;
    if (
      parent.type === "VariableDeclarator" &&
      parent.id.name === callback.name &&
      ["ArrowFunctionExpression", "FunctionExpression"].includes(parent.init?.type)
    )
      return true;
  }
  return false;
}

const functionTypes = new Set(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]);

function enclosingFunction(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (functionTypes.has(parent.type)) return parent;
  }
}

// Resolve lexical calls and methods on the current class. Dynamic dispatch and
// calls across module boundaries are outside this scheduling check.
function localCallee(callee, sourceCode) {
  if (callee.type === "Identifier") {
    for (let scope = sourceCode.getScope(callee); scope; scope = scope.upper) {
      const variable = scope.set.get(callee.name);
      if (!variable) continue;
      const definition = variable.defs[0];
      if (definition?.type === "FunctionName") return definition.node;
      if (definition?.type === "Variable" && functionTypes.has(definition.node.init?.type)) return definition.node.init;
      return;
    }
  }
  if (callee.type !== "MemberExpression" || callee.object.type !== "ThisExpression") return;
  for (let parent = callee.parent; parent; parent = parent.parent) {
    if (parent.type === "FunctionExpression" && parent.parent.type !== "MethodDefinition") return;
    if (parent.type === "FunctionDeclaration") return;
    if (parent.type !== "MethodDefinition" && parent.type !== "PropertyDefinition") continue;
    const methodName = memberName(callee);
    if (!methodName) return;
    return parent.parent.body.find(
      (member) =>
        member.static === parent.static &&
        (member.computed ? member.key.value : member.key.name) === methodName &&
        functionTypes.has(member.value?.type),
    )?.value;
  }
}

function checkCallbackCycles(timers, calls, sourceCode, report) {
  if (!timers.length) return;
  const edges = new Map();
  for (const call of calls) {
    const target = localCallee(call.callee, sourceCode);
    if (!target) continue;
    const owner = enclosingFunction(call);
    if (!edges.has(owner)) edges.set(owner, new Set());
    edges.get(owner).add(target);
  }
  for (const timer of timers) {
    const owner = enclosingFunction(timer);
    if (!owner) continue;
    const pending = [timer.arguments[0]];
    const seen = new Set();
    while (pending.length) {
      const next = pending.pop();
      if (next === owner) {
        report(timer);
        break;
      }
      if (seen.has(next)) continue;
      seen.add(next);
      pending.push(...(edges.get(next) ?? []));
    }
  }
}

const timerModule = /^(?:node:)?timers(?:\/promises)?$/;
const notificationCapability = "notifications.create";

export default {
  meta: { name: "huhu-scheduling" },
  rules: {
    "no-private-periodic-timer": {
      create(context) {
        const report = (node) =>
          context.report({ node, message: "业务周期调度使用 Automations 计划端口，技术定时需注明用途。" });
        const calls = [];
        const timers = [];
        return {
          CallExpression(node) {
            calls.push(node);
            if (callableName(node.callee) === "setTimeout" && functionTypes.has(node.arguments[0]?.type))
              timers.push(node);
            if (
              (node.callee.type === "Identifier" && node.callee.name === "setInterval") ||
              (callableName(node.callee) === "setTimeout" && queuesItself(node))
            )
              report(node);
          },
          "Program:exit"() {
            checkCallbackCycles(timers, calls, context.sourceCode, report);
          },
          MemberExpression(node) {
            if (memberName(node) === "setInterval") report(node);
          },
          ImportSpecifier(node) {
            if (node.imported.name === "setInterval" && timerModule.test(node.parent.source?.value)) report(node);
          },
          Property(node) {
            if (
              node.parent.type === "ObjectPattern" &&
              (node.computed ? node.key.value : node.key.name) === "setInterval"
            )
              report(node);
          },
        };
      },
    },
    "no-direct-notification-fallback": {
      create(context) {
        return {
          CallExpression(node) {
            const name = callableName(node.callee);
            const sink = node.callee.object;
            const target = node.arguments[0]?.value;
            const notification = node.arguments[0];
            const hasTitle =
              notification?.type === "ObjectExpression" &&
              notification.properties.some(({ key }) => (key?.name ?? key?.value) === "title");
            if (
              (name === "notify" && (sink || hasTitle)) ||
              name === "notifyHistoryFailure" ||
              ((name === "send" || name === "create") &&
                (sink?.name === "notifications" || memberName(sink) === "notifications")) ||
              (target === notificationCapability && ["call", "dispatch", "invoke"].includes(name)) ||
              (target === "notification.created" && ["publish", "emit"].includes(name))
            ) {
              context.report({ node, message: "计划通知通过 Automations 的递送端口与原发生检查点发送。" });
            }
          },
        };
      },
    },
  },
};
