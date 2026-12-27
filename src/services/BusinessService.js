import pool from "../config/db.js";

const COLUMNS =
  "id, name, category, phone, address, gst_number, is_default, created_at";

/** The account's original business, created from the profile on first use. */
export const getDefaultBusiness = async (userId) => {
  const find = () =>
    pool.query(
      `SELECT ${COLUMNS} FROM businesses WHERE user_id = $1 AND is_default`,
      [userId]
    );

  let { rows } = await find();
  if (rows.length) return rows[0];

  await pool.query(
    `INSERT INTO businesses (user_id, name, category, phone, address, gst_number, is_default)
     SELECT id, business_name, business_category, phone, address, gst_number, true
     FROM users WHERE id = $1
     ON CONFLICT DO NOTHING`,
    [userId]
  );
  ({ rows } = await find());
  return rows[0] || null;
};

export const listBusinesses = async (userId) => {
  await getDefaultBusiness(userId);
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM businesses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at, id`,
    [userId]
  );
  return rows;
};

export const createBusiness = async (userId, { name, category, phone }) => {
  const { rows } = await pool.query(
    `INSERT INTO businesses (user_id, name, category, phone)
     VALUES ($1, $2, $3, $4)
     RETURNING ${COLUMNS}`,
    [userId, name, category, phone]
  );
  return rows[0];
};

/**
 * Which business a request is about. `requestedId` comes from the client, so
 * ownership is always checked. Returns null when it is not this user's.
 */
export const findBusinessForUser = async (userId, requestedId) => {
  const fallback = await getDefaultBusiness(userId);
  if (!fallback) return null;
  if (requestedId === undefined || requestedId === null || requestedId === "") {
    return { ...fallback, defaultId: fallback.id };
  }

  if (!/^\d{1,9}$/.test(String(requestedId))) return null;
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM businesses WHERE id = $1 AND user_id = $2`,
    [Number(requestedId), userId]
  );
  return rows.length ? { ...rows[0], defaultId: fallback.id } : null;
};
