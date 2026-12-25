import { resolve } from "node:path";

// The manifest checker runs repository TypeScript with Vite, but this one
// checked-in module is genuine CommonJS. Hand its exact resolved ID to Node.
// Other files, including other .cjs files, keep their existing loader rules.
/**
 * @param {string} root
 * @returns {import("vite").Plugin}
 */
export function manifestNativeDictionary(root) {
  const dictionary = resolve(root, "packages/vault/src/index/knowledge-dictionary.cjs");
  const id = dictionary.replaceAll("\\", "/");
  return {
    name: "manifest-native-knowledge-dictionary",
    enforce: "pre",
    load(resolved) {
      if (resolved !== id) return;
      const source = JSON.stringify(dictionary);
      return `import { createRequire } from "node:module"; export default createRequire(${source})(${source});`;
    },
  };
}
