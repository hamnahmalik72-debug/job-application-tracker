import { readFile } from "node:fs/promises";
import pool from "./db.js";

export function createSchemaInitializer(database, sqlLoader) {
  let ready = false;
  let inFlight;
  return function ensureSchema() {
    if (ready) return Promise.resolve();
    if (inFlight) return inFlight;
    inFlight = (async () => {
      const client = await database.connect();
      try {
        // The existing database must be selected. Don't create a new account database by accident.
        const { rows: [existing] } = await client.query("SELECT to_regclass('users') AS users, to_regclass('applications') AS applications");
        if (!existing.users || !existing.applications) throw new Error("Existing JobTrack database tables are missing. Check the DATABASE_URL.");
        await client.query(await sqlLoader());
        ready = true;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().finally(() => { inFlight = undefined; });
    return inFlight;
  };
}
export const ensureLiveJobsSchema = createSchemaInitializer(pool, () => readFile(new URL("./migration-live-jobs.sql", import.meta.url), "utf8"));
