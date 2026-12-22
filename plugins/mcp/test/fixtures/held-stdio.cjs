// Exercise the ordinary stdio fixture, including its real discovery and call
// journal. Hold just the requested reply until the test releases the gate.
const { existsSync, readFileSync, watchFile, unwatchFile, writeFileSync } = require("node:fs");
const { hold, gate } = JSON.parse(readFileSync(process.argv[3], "utf8"));
const send = process.stdout.write.bind(process.stdout);
process.stdout.write = (line) => {
  const result = JSON.parse(line).result;
  if (!hold || !result?.[hold] || !existsSync(gate)) return send(line);
  watchFile(gate, { interval: 15 }, () => {
    if (existsSync(gate)) return;
    unwatchFile(gate);
    send(line);
  });
  writeFileSync(gate + ".waiting", "1");
  return true;
};
require("../../../../tests/fixtures/mcp-stdio.cjs");
