import crypto from "crypto";
import rateLimit from "express-rate-limit";

export const digest = (value) => crypto.createHash("sha256").update(value).digest();

/** Compares without showing, by its time, how much was right. */
export const sameText = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

/** HTTP Basic login: any user name, one shared password. */
export const hasPassword = (req, password) => {
  const [scheme, encoded = ""] = (req.headers.authorization ?? "").split(" ");
  const login = Buffer.from(encoded, "base64").toString();
  const given = login.slice(login.indexOf(":") + 1);
  return scheme === "Basic" && sameText(given, password);
};

/** Only wrong passwords count, so normal work never locks anyone out. */
export const passwordAttemptLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { success: false, message: "Too many wrong attempts. Try again after 15 minutes." },
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => res.statusCode !== 401,
  });
