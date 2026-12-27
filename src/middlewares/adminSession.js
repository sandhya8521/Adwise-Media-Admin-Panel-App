import jwt from "jsonwebtoken";
import { digest, sameText } from "./passwordAuth.js";

// Login of the admin panel at /admin: ADMIN_USERNAME (default "admin") and
// ADMIN_PASSWORD. The browser then holds a signed cookie that scripts cannot read.

const COOKIE = "adwise_admin";
const HOURS = 12;

const username = () => process.env.ADMIN_USERNAME || "admin";

// Not the plain JWT_SECRET: a customer's app token must never open the panel.
// Changing the user name or password also signs everyone out.
const secret = () =>
  digest(JSON.stringify([process.env.JWT_SECRET, username(), process.env.ADMIN_PASSWORD])).toString("hex");

const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: "strict",
  secure: req.secure,
  path: "/admin",
});

export const isAdminLogin = (name, password) => {
  const rightName = sameText(String(name ?? "").trim(), username());
  const rightPassword = sameText(String(password ?? ""), process.env.ADMIN_PASSWORD);
  return rightName && rightPassword;
};

export const startAdminSession = (req, res) =>
  res.cookie(COOKIE, jwt.sign({ admin: true }, secret(), { expiresIn: `${HOURS}h` }), {
    ...cookieOptions(req),
    maxAge: HOURS * 60 * 60 * 1000,
  });

export const endAdminSession = (req, res) => res.clearCookie(COOKIE, cookieOptions(req));

export const hasAdminSession = (req) => {
  const cookie = (req.headers.cookie ?? "").split("; ").find((c) => c.startsWith(COOKIE + "="));
  if (!cookie) return false;
  try {
    return jwt.verify(cookie.slice(COOKIE.length + 1), secret(), { algorithms: ["HS256"] }).admin === true;
  } catch {
    return false;
  }
};
