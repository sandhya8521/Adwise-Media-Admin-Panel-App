import pkg from "pg";
const { Pool } = pkg;

let pool;

if (process.env.DATABASE_URL) {
  // ✅ PRODUCTION (Render PostgreSQL)
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  console.log("✅ DB Connected (Render PostgreSQL)");
} else {
  // 🧑‍💻 LOCAL DEVELOPMENT
  pool = new Pool({
    user: process.env.DB_USER || "postgres",
    host: process.env.DB_HOST || "localhost",
    database: process.env.DB_NAME || "adwise_db",
    password: process.env.DB_PASSWORD || "postgres123 @",
    port: process.env.DB_PORT || 5432,
  });

  console.log("✅ DB Connected (Local)");
}

pool.on("error", (err) => {
  console.error("❌ DB Error:", err);
});

export default pool;