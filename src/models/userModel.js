import  pool  from "../config/db.js";

export const findUserByUid = async (uid) => {
  const result = await pool.query(
    "SELECT * FROM users WHERE firebase_uid = $1",
    [uid]
  );
  return result.rows[0];
};

export const createUser = async ({ uid, phone }) => {
  const result = await pool.query(
    `INSERT INTO users (firebase_uid, phone)
     VALUES ($1, $2)
     RETURNING *`,
    [uid, phone]
  );
  return result.rows[0];
};

/** Never blocks the login itself. */
export const recordLogin = (id) =>
  pool
    .query("UPDATE users SET last_login_at = now() WHERE id = $1", [id])
    .catch((error) => console.error("Record login failed:", error.message));
