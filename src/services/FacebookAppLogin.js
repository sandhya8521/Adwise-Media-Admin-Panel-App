import { createHash, randomBytes } from "node:crypto";
import pool from "../config/db.js";

// Facebook login for the mobile app:
//   start  -> app gets `state` and a secret `verifier`, opens the browser
//   claim  -> Facebook calls back with `state` (accepted once)
//   finish -> browser hands the app a one-time `login_code`
//   redeem -> app sends login_code + verifier, as the same user, for the token

const random = () => randomBytes(32).toString("hex");
const hash = (value) =>
  createHash("sha256").update(String(value)).digest("hex");

export const startAppLogin = async (userId) => {
  const state = random();
  const verifier = random();

  await pool.query("DELETE FROM facebook_app_logins WHERE expires_at < NOW()");
  await pool.query(
    `INSERT INTO facebook_app_logins (state_hash, user_id, verifier_hash, expires_at)
     VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
    [hash(state), userId, hash(verifier)]
  );
  return { state, verifier };
};

/** True once, if `state` belongs to a login started from the app. */
export const claimAppLogin = async (state) => {
  const { rows } = await pool.query(
    `UPDATE facebook_app_logins SET used = true
     WHERE state_hash = $1 AND used = false AND expires_at > NOW()
     RETURNING state_hash`,
    [hash(state)]
  );
  return rows.length > 0;
};

/** `seal(token, loginCode)` encrypts the token. Returns the login code. */
export const finishAppLogin = async (state, token, seal) => {
  const loginCode = random();
  await pool.query(
    `UPDATE facebook_app_logins
     SET login_code_hash = $2, sealed_token = $3
     WHERE state_hash = $1`,
    [hash(state), hash(loginCode), seal(token, loginCode)]
  );
  return loginCode;
};

/** The encrypted token, or null. A login code works only once. */
export const redeemAppLogin = async (userId, loginCode, verifier) => {
  const { rows } = await pool.query(
    `DELETE FROM facebook_app_logins
     WHERE login_code_hash = $1 AND user_id = $2 AND verifier_hash = $3
       AND expires_at > NOW()
     RETURNING sealed_token`,
    [hash(loginCode), userId, hash(verifier)]
  );
  return rows[0]?.sealed_token ?? null;
};
