import {
  authorMessage,
  sharedControlNames,
  colorValue,
  cssProperty,
  drawingSurfaces,
  interactionProperty,
  motionProperty,
  professionalDrawing,
  variableNames,
  visualProperty,
  visualRole,
} from "./ui-author-policy.mjs";

function stringValues(node) {
  if (!node) return [];
  if (node.type === "Literal") return typeof node.value === "string" ? [node.value] : [];
  if (
    node.type === "JSXExpressionContainer" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSNonNullExpression"
  )
    return stringValues(node.expression);
  if (node.type === "TemplateLiteral")
    return [...node.quasis.map(({ value }) => value.cooked ?? ""), ...node.expressions.flatMap(stringValues)];
  if (node.type === "ArrayExpression") return node.elements.flatMap(stringValues);
  if (node.type === "ConditionalExpression") return [...stringValues(node.consequent), ...stringValues(node.alternate)];
  if (node.type === "LogicalExpression" || node.type === "BinaryExpression")
    return [...stringValues(node.left), ...stringValues(node.right)];
  return [];
}

const nameOf = (node) =>
  node?.type === "Identifier" || node?.type === "JSXIdentifier" ? node.name : stringValues(node)[0];
const memberName = (node) =>
  node?.type === "MemberExpression"
    ? node.computed
      ? stringValues(node.property)[0]
      : nameOf(node.property)
    : undefined;
const isStyle = (node) => memberName(node) === "style";
const scopeFile = (filename) =>
  filename.replaceAll("\\", "/").match(/(?:^|\/)((?:apps|plugins|packages)\/.*)$/)?.[1] ?? filename;
const clickHandlers = /^(?:onClick|onDoubleClick)$/;
const interactiveRoles = new Set(["button", "menuitem", "menuitemcheckbox", "menuitemradio", "switch", "tab"]);
const nativeControl = new Map([
  ["button", "native-button"],
  ["dialog", "native-dialog"],
  ["select", "native-select"],
  ["menu", "native-menu"],
]);
const svgPaint = new Set(["fill", "stroke", "color", "stopColor", "floodColor"]);
const svgValues = new Set(["none", "currentColor", "inherit", "transparent", "context-fill", "context-stroke"]);
const svgDrawables = new Set([
  "svg",
  "path",
  "circle",
  "ellipse",
  "rect",
  "polygon",
  "polyline",
  "line",
  "g",
  "stop",
  "text",
  "symbol",
  "use",
]);
const primitives = /^@(?:radix-ui\/|floating-ui\/react(?:\/|$))|^radix-ui$/;
const toasts = /^(?:sonner|react-hot-toast|react-toastify)(?:\/|$)/;

function styleBoundary(raw, values, runtime = false) {
  if (!raw) return;
  const prop = cssProperty(raw);
  if (motionProperty.test(prop) || prop.startsWith("--motion-") || prop.startsWith("--ease-"))
    return runtime ? "runtime-motion" : "inline-visual";
  if (
    visualProperty.test(prop) ||
    (prop.startsWith("--") &&
      (visualRole.test(prop.slice(2)) ||
        values.some((value) => variableNames(value).some((name) => visualRole.test(name)))))
  ) {
    if (values.some((value) => colorValue.test(value))) return "literal-color";
    return runtime ? "runtime-visual" : "inline-visual";
  }
}

export default {
  meta: { name: "huhu-ui-authors" },
  rules: {
    "author-boundaries": {
      meta: { type: "problem", schema: [] },
      create(context) {
        const file = scopeFile(context.filename ?? context.getFilename());
        const painter = drawingSurfaces.get(file);
        const chartTypeNames = new Set();
        const charts = new Set();
        const controls = new Set();
        const namespaces = new Set();
        const appearance = new Set(["style", "className", "iconClassName", "iconSize", "size"]);
        function checkAppearance(property) {
          if (!property) return;
          if (["JSXSpreadAttribute", "SpreadElement"].includes(property.type))
            return checkAppearance(property.argument);
          if (["TSAsExpression", "TSSatisfiesExpression"].includes(property.type))
            return checkAppearance(property.expression);
          if (property.type === "ConditionalExpression") {
            checkAppearance(property.consequent);
            checkAppearance(property.alternate);
          }
          if (property.type === "LogicalExpression") checkAppearance(property.right);
          if (property.type === "ObjectExpression") property.properties.forEach(checkAppearance);
          if (appearance.has(nameOf(property.key ?? property.name))) report(property, "inline-visual");
        }
        const reported = new Set();
        function report(node, id) {
          const key = `${node.range?.[0] ?? node.start}:${id}`;
          if (reported.has(key)) return;
          reported.add(key);
          context.report({ node, message: authorMessage(id) });
        }
        function styleObject(node, runtime, surface) {
          if (!node) return;
          if (
            node.type === "JSXExpressionContainer" ||
            node.type === "TSAsExpression" ||
            node.type === "TSSatisfiesExpression"
          )
            return styleObject(node.expression, runtime, surface);
          if (node.type === "ConditionalExpression") {
            styleObject(node.consequent, runtime, surface);
            styleObject(node.alternate, runtime, surface);
          }
          if (node.type !== "ObjectExpression") return;
          for (const property of node.properties) {
            if (property.type === "SpreadElement") {
              styleObject(property.argument, runtime, surface);
              continue;
            }
            const key = nameOf(property.key);
            const id =
              surface === "summary" && key && interactionProperty.test(cssProperty(key))
                ? "inline-visual"
                : styleBoundary(key, stringValues(property.value), runtime);
            if (id) report(property, surface === "toolbar" && id === "inline-visual" ? "toolbar-outside-chart" : id);
          }
        }
        function styleText(node, text) {
          for (const value of stringValues(text)) {
            for (const declaration of value.split(";")) {
              const colon = declaration.indexOf(":");
              if (colon < 0) continue;
              const id = styleBoundary(declaration.slice(0, colon).trim(), [declaration.slice(colon + 1)], true);
              if (id) report(node, id);
            }
          }
        }
        function imports(node) {
          const source = nameOf(node.source);
          if (!source) return;
          if (source === "echarts" || source.startsWith("echarts/")) {
            for (const specifier of node.specifiers ?? []) {
              if (nameOf(specifier.imported) === "ECharts") chartTypeNames.add(nameOf(specifier.local));
            }
          }
          if (
            node.importKind === "type" ||
            node.exportKind === "type" ||
            (node.specifiers?.length &&
              node.specifiers.every(({ importKind, exportKind }) => importKind === "type" || exportKind === "type"))
          )
            return;
          if (primitives.test(source)) report(node.source, "primitive-import");
          else if (toasts.test(source)) report(node.source, "toast-import");
          else if (source === "@huhu/ui" || source === "@huhu/ui/controls") {
            for (const specifier of node.specifiers ?? []) {
              if (specifier.importKind === "type" || specifier.exportKind === "type") continue;
              if (specifier.type === "ImportNamespaceSpecifier") namespaces.add(nameOf(specifier.local));
              if (sharedControlNames.has(nameOf(specifier.imported))) controls.add(nameOf(specifier.local));
              if (nameOf(specifier.imported ?? specifier.local) === "Popover")
                report(specifier, "primitive-reexport-import");
            }
            if (node.type === "ExportAllDeclaration") report(node.source, "primitive-reexport-import");
          } else if (/^(?:echarts(?:\/|$)|@xterm\/xterm(?:\/|$))/.test(source) && !professionalDrawing(file, source))
            report(node.source, "unregistered-drawing");
        }
        function checkDrawing(option) {
          if (option?.type === "ArrayExpression") option.elements.forEach(checkDrawing);
          if (option?.type !== "ObjectExpression") return;
          for (const property of option.properties) {
            if (!property.value) continue;
            const key = nameOf(property.key);
            if (painter.roles.includes(key) && stringValues(property.value).some((value) => colorValue.test(value)))
              report(property, "drawing-color");
            checkDrawing(property.value);
          }
        }
        const isChart = (node) =>
          charts.has(nameOf(node?.type === "MemberExpression" && memberName(node) === "current" ? node.object : node));
        return {
          ImportDeclaration: imports,
          ExportNamedDeclaration: imports,
          ExportAllDeclaration: imports,
          ImportExpression: imports,
          Identifier(node) {
            const type = node.typeAnnotation?.typeAnnotation;
            if (type?.type === "TSTypeReference" && chartTypeNames.has(nameOf(type.typeName))) charts.add(node.name);
          },
          VariableDeclarator(node) {
            const type = node.init?.typeArguments?.params?.[0];
            if (
              nameOf(node.init?.callee) === "useRef" &&
              type?.type === "TSTypeReference" &&
              chartTypeNames.has(nameOf(type.typeName))
            )
              charts.add(nameOf(node.id));
          },
          JSXOpeningElement(node) {
            const tag = node.name.type === "JSXIdentifier" ? node.name.name : null;
            const attr = (name) =>
              node.attributes.find((item) => item.type === "JSXAttribute" && nameOf(item.name) === name);
            const role = stringValues(attr("role")?.value)[0];
            const fromNamespace = node.name.type === "JSXMemberExpression" && namespaces.has(nameOf(node.name.object));
            const member = fromNamespace ? nameOf(node.name.property) : null;
            const shared = controls.has(tag) || sharedControlNames.has(member);
            if (member === "Popover") report(node.name, "primitive-reexport-import");
            if (shared) node.attributes.forEach(checkAppearance);
            const control = nativeControl.get(tag);
            if (control) report(node.name, control);
            else if (tag === "input" && ["button", "submit", "reset"].includes(stringValues(attr("type")?.value)[0]))
              report(node.name, "native-button");
            else if (
              (tag === "div" || tag === "span" || tag === "li") &&
              (interactiveRoles.has(role) ||
                node.attributes.some((item) => clickHandlers.test(nameOf(item.name) ?? "")))
            )
              report(node.name, "clickable-div");
            const classes = stringValues(attr("className")?.value).flatMap((part) => part.split(/\s+/));
            if (classes.some((value) => /^(?:hu-btn|hu-icon-btn)(?:-|$)/.test(value)))
              report(attr("className"), "imitated-button");
            if (!shared && attr("style"))
              styleObject(attr("style").value, false, painter && role === "toolbar" ? "toolbar" : tag);
            if (svgDrawables.has(tag)) {
              for (const item of node.attributes) {
                if (!svgPaint.has(nameOf(item.name))) continue;
                const values = stringValues(item.value);
                if (values.length === 0 || values.some((value) => !svgValues.has(value) && !value.startsWith("url(#")))
                  report(item, "toolbar-svg-paint");
              }
            }
          },
          AssignmentExpression(node) {
            if (node.left.type !== "MemberExpression" || !isStyle(node.left.object)) return;
            const property = memberName(node.left);
            if (property === "cssText") styleText(node, node.right);
            else {
              const id = styleBoundary(property, stringValues(node.right), true);
              if (id) report(node.left, id);
            }
          },
          CallExpression(node) {
            const method = memberName(node.callee);
            const receiver = node.callee.object;
            if (method === "animate") report(node.callee, "runtime-motion");
            if (method === "setProperty" && isStyle(receiver)) {
              const id = styleBoundary(nameOf(node.arguments[0]), stringValues(node.arguments[1]), true);
              if (id) report(node, id);
            }
            if (method === "setAttribute" && nameOf(node.arguments[0]) === "style") styleText(node, node.arguments[1]);
            if (method === "assign" && nameOf(receiver) === "Object" && isStyle(node.arguments[0])) {
              for (const arg of node.arguments.slice(1)) styleObject(arg, true);
            }
            if (method === "setOption" && isChart(receiver)) {
              if (!painter?.operations.includes(method)) report(node.callee, "unregistered-drawing");
              else checkDrawing(node.arguments[0]);
            }
          },
        };
      },
    },
  },
};
