import fs from "node:fs/promises";
import path from "node:path";

import { getDb } from "./db";

async function findMigrationDir() {
  const candidates = [
    path.resolve(process.cwd(), "apps/server/sql"),
    path.resolve(process.cwd(), "sql"),
    path.resolve(__dirname, "../../sql"),
    path.resolve(__dirname, "../sql"),
  ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) {
        return candidate;
      }
    } catch {
      // continue
    }
  }

  throw new Error("Unable to locate SQL migration directory apps/server/sql");
}

export async function runMigrations() {
  const migrationDir = await findMigrationDir();
  const files = (await fs.readdir(migrationDir))
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const sql = await fs.readFile(path.join(migrationDir, file), "utf8");
    await getDb().query(sql);
  }
}
