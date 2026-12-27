import pool from "../config/db.js";

/** Added to any plan when our designers make the ad image. */
export const getDesignCharge = async () => {
  const { rows } = await pool.query(
    "SELECT value FROM app_settings WHERE key = 'design_charge'"
  );
  return rows[0]?.value ?? 0;
};
