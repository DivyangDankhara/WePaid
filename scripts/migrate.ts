import "dotenv/config";
import { databaseUrl } from "../src/db";
import { runMigrations } from "../src/db/migrate";

runMigrations()
  .then(() => {
    console.log(`✓ migrations applied to ${databaseUrl()}`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("✗ migration failed", err);
    process.exit(1);
  });
