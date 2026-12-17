import express from "express";
import { randomUUID } from "node:crypto";
import pool from "./db.js";
import cookieParser from "cookie-parser";
import authRouter from "./auth.js";
import { requireAuth } from "./authMiddleware.js";
import helmet from "helmet";
import liveJobs from "./liveJobs.js";
import { ensureLiveJobsSchema } from "./schema.js";
import { rateLimit } from "express-rate-limit";
const app = express();
const PORT = Number(process.env.PORT) || 3001;

// Keep the existing small JSON limit; resume upload has its own authenticated 3 MB parser.
const jsonParser = express.json();
app.use((req,res,next)=>req.method==="PUT" && req.path==="/api/jobs/resume" ? next() : jsonParser(req,res,next));
app.use(helmet());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Too many attempts. Please try again later."
  }
});

app.use(
  ["/api/auth/login", "/api/auth/register"],
  authLimiter
);
app.use(cookieParser());

app.use("/api/auth", authRouter);
app.use("/api/applications", requireAuth);
app.use("/api/jobs", requireAuth, async (req,res,next)=>{
  try { await ensureLiveJobsSchema(); next(); }
  catch (error) {
    console.error("Live jobs database setup failed:", error.code || error.name);
    res.status(503).json({error:"Database setup could not finish. Check the existing database connection and table creation permissions, then retry."});
  }
}, liveJobs);
// Check backend and database
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      message: "JobTrack Backend and Database are Running!"
    });
  } catch {
    res.status(500).json({
      error: "Database connection failed"
    });
  }
});

// GET: Only logged-in user's applications
app.get("/api/applications", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         company,
         role,
         status,
         TO_CHAR(application_date, 'YYYY-MM-DD') AS date,
         notes
       FROM applications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Failed to fetch applications."
    });
  }
});


// POST: Add application
app.post("/api/applications", async (req, res) => {
  try {
    const { company, role, status, date, notes = "" } = req.body ?? {};

    if (
      typeof company !== "string" ||
      !company.trim() ||
      typeof role !== "string" ||
      !role.trim() ||
      !["Applied", "Interview", "Offer", "Rejected"].includes(status) ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      typeof notes !== "string" ||
      company.trim().length > 120 ||
      role.trim().length > 160
    ) {
      return res.status(400).json({
        error: "Please provide valid application details"
      });
    }

  const result = await pool.query(
  `INSERT INTO applications
   (id, user_id, company, role, status, application_date, notes)
   VALUES ($1, $2, $3, $4, $5, $6, $7)
   RETURNING
     id,
     company,
     role,
     status,
     TO_CHAR(application_date, 'YYYY-MM-DD') AS date,
     notes`,
  [
    randomUUID(),
    req.user.id,
    company.trim(),
    role.trim(),
    status,
    date,
    notes.trim()
  ]
);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Failed to add application"
    });
  }
});

// PUT: Edit application
app.put("/api/applications/:id", async (req, res) => {
  try {
    const { company, role, status, date, notes = "" } = req.body ?? {};

    if (
      typeof company !== "string" ||
      !company.trim() ||
      typeof role !== "string" ||
      !role.trim() ||
      !["Applied", "Interview", "Offer", "Rejected"].includes(status) ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      typeof notes !== "string" ||
      company.trim().length > 120 ||
      role.trim().length > 160
    ) {
      return res.status(400).json({
        error: "Please provide valid application details"
      });
    }

const result = await pool.query(
  `UPDATE applications
   SET company = $1,
       role = $2,
       status = $3,
       application_date = $4,
       notes = $5
   WHERE id = $6 AND user_id = $7
   RETURNING
     id,
     company,
     role,
     status,
     TO_CHAR(application_date, 'YYYY-MM-DD') AS date,
     notes`,
  [
    company.trim(),
    role.trim(),
    status,
    date,
    notes.trim(),
    req.params.id,
    req.user.id
  ]
);

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Application not found"
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Failed to update application"
    });
  }
});

// DELETE: Remove application
app.delete("/api/applications/:id", async (req, res) => {
  try {
   const result = await pool.query(
  "DELETE FROM applications WHERE id = $1 AND user_id = $2",
  [req.params.id, req.user.id]
);

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Application not found"
      });
    }

    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Failed to delete application"
    });
  }
});
app.get("/", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "JobTrack backend is running"
  });
});
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") return res.status(413).json({error:"File or request is too large."});
  if (err.type === "entity.parse.failed") return res.status(400).json({error:"Invalid JSON."});
  next(err);
});
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
  ensureLiveJobsSchema().then(()=>console.log("Live jobs database ready.")).catch(error=>{
    console.error("Live jobs setup will retry on the next authenticated jobs request:", error.code || error.name);
  });
});