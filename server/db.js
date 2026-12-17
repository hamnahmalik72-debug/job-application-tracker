import "dotenv/config";
import pg from "pg";

const { Pool } = pg;

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 10000,
        ssl: {
          rejectUnauthorized: true
        }
      }
    : {
        host: process.env.DB_HOST,
        connectionTimeoutMillis: 10000,
        port: Number(process.env.DB_PORT),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD
      }
);

export default pool;