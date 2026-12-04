import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { loadConfig } from "./config.js";
import { log } from "./logger.js";
import { createServer } from "./server.js";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(serverRoot, ".env") });

const runtime = await createServer(loadConfig());
await runtime.listen();
runtime.logReady();

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  log("info", "shutting down", { signal });
  try {
    await runtime.close();
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", () => {
  shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  shutdown("SIGTERM");
});
