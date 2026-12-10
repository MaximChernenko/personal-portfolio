import {
  buildProductionApp,
  closeOnSignals,
  listenOptions,
  startupFailureLine,
} from "./production.js";

try {
  const listen = listenOptions(process.env);
  const app = await buildProductionApp({ env: process.env });
  closeOnSignals(app, process, (code) => process.exit(code));
  await app.listen(listen);
} catch (error) {
  process.stderr.write(`${startupFailureLine(error)}\n`);
  process.exit(1);
}
