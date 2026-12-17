import pool from "./db.js";
import { ensureLiveJobsSchema } from "./schema.js";
try {
  await ensureLiveJobsSchema();
  console.log("JobTrack database is ready. Existing accounts and applications preserved.");
} catch(error) {
  console.error("JobTrack database setup failed. Check your existing server environment and database permissions. Error:", error.code || error.message);
  process.exitCode=1;
} finally { await pool.end(); }
