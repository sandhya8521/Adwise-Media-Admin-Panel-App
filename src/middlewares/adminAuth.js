import { hasPassword } from "./passwordAuth.js";

// ADMIN_PASSWORD protects the older admin API at /api/admin with HTTP Basic
// login. The admin panel at /admin has its own login page: adminSession.js.

/**
 * The older API. It had no login at all, so until ADMIN_PASSWORD is set it
 * stays open for whatever still uses it.
 */
export const adminAuth = (req, res, next) => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    console.warn("[ADMIN_API_OPEN] ADMIN_PASSWORD is not set: anyone can use the admin API.");
    return next();
  }
  if (hasPassword(req, password)) return next();
  return res.status(401).json({ success: false, message: "Admin password needed." });
};
