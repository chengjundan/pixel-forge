import "dotenv/config";

import { closeDb } from "../lib/db";
import { runMigrations } from "../lib/migrations";

async function main() {
  try {
    await runMigrations();
    console.log("Database migration completed.");
  } finally {
    await closeDb();
  }
}

void main();
