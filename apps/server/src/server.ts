import "dotenv/config";

import { buildApp } from "./app";
import { getConfig } from "./lib/config";

async function start() {
  const config = getConfig();
  const app = await buildApp();

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
}

void start();
