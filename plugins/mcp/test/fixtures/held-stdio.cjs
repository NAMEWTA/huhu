// Exercise the ordinary stdio fixture, including its real discovery and call
// journal. Hold just the requested reply until the test releases the gate.
const { existsSync, readFileSync, watchFile, unwatchFile, writeFileSync } = require("node:fs");
const definition = process.argv[3];
if (definition === undefined) throw new TypeError("Missing isolated stdio fixture definition");
const { hold, gate } = JSON.parse(readFileSync(definition, "utf8"));
const send = process.stdout.write.bind(process.stdout);
/**
 * @param {string | Uint8Array} line
 * @param {BufferEncoding | ((error?: Error | null) => void)} [encoding]
 * @param {(error?: Error | null) => void} [callback]
 */
function holdWrite(line, encoding, callback) {
  const forward = () => (typeof encoding === "function" ? send(line, encoding) : send(line, encoding, callback));
  const result = JSON.parse(String(line)).result;
  if (!hold || !result?.[hold] || !existsSync(gate)) return forward();
  watchFile(gate, { interval: 15 }, () => {
    if (existsSync(gate)) return;
    unwatchFile(gate);
    forward();
  });
  writeFileSync(gate + ".waiting", "1");
  return true;
}
process.stdout.write = holdWrite;
require("../../../../tests/fixtures/mcp-stdio.cjs");
