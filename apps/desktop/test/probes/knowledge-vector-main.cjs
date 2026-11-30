const { app, utilityProcess } = require("electron");
const path = require("node:path");

app
  .whenReady()
  .then(() => {
    const library = path.join(process.resourcesPath, "knowledge-vector", `${process.platform}-${process.arch}`, "vec0.so");
    const child = utilityProcess.fork(path.join(__dirname, "knowledge-vector-worker.cjs"), [library], {
      serviceName: "Huhu Knowledge Vector Probe",
    });
    let result;
    const timer = setTimeout(() => child.kill(), 10_000);
    child.on("message", (message) => {
      result = message;
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      console.log(JSON.stringify({ electron: process.versions.electron, resourcesPath: process.resourcesPath, library, code, result }));
      app.exit(code === 0 && result?.matches ? 0 : 1);
    });
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
