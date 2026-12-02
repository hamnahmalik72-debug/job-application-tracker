import jwt from "jsonwebtoken";
import pool from "./db.js";

const COOKIE_NAME = "jobtrack_session";

export async function requireAuth(req, res, next) {
    try {
        // Browser se login cookie lo
        const token = req.cookies?.[COOKIE_NAME];

        // Cookie nahi hai to access deny
        if (!token) {
            return res.status(401).json({
                error: "Please login first."
            });
        }

        // Token verify karo
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ["HS256"] }
        );

        // Database mein user check karo
        const result = await pool.query(
            "SELECT id, name, email FROM users WHERE id = $1",
            [decoded.sub]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "User not found."
            });
        }

        // Logged-in user ko request ke saath attach karo
        req.user = result.rows[0];

        // Agle route par jao
        next();

    } catch (error) {
        if (
            error.name === "TokenExpiredError" ||
            error.name === "JsonWebTokenError" ||
            error.name === "NotBeforeError"
        ) {
            return res.status(401).json({
                error: "Invalid or expired session."
            });
        }

        console.error("Authentication error:", error);

        res.status(500).json({
            error: "Authentication check failed."
        });
    }
}