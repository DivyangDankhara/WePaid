import "dotenv/config";
import { databaseUrl } from "../src/infrastructure/db/client";
import { runMigrations } from "../src/infrastructure/db/migrate";

runMigrations()
  .then(() => {
    console.log(`✓ migrations applied to ${databaseUrl()}`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("✗ migration failed", err);
    process.exit(1);
  });
