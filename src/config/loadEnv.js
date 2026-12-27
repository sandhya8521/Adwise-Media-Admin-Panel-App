// Must be the very first import in server.js.
//
// This is an ESM project ("type": "module" in package.json), and ESM
// evaluates every static import's module body before the importing file's
// own top-level code runs — including a `dotenv.config()` call, no matter
// where it's textually placed in server.js. That meant every module which
// reads `process.env.*` at its own top level (db.js, redisClient.js, ...)
// was seeing an empty environment, silently falling back to hardcoded
// defaults instead of real config.
//
// Importing this module first (before anything else) forces dotenv to load
// completely before any other module gets a chance to read process.env.
import dotenv from "dotenv";
dotenv.config();

// Fail fast rather than silently falling back to a known, hardcoded
// default secret (which would let anyone forge valid auth tokens).
const REQUIRED_ENV_VARS = ["JWT_SECRET"];
const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);

if (missing.length) {
  console.error(
    `FATAL: missing required environment variable(s): ${missing.join(", ")}. Refusing to start.`
  );
  process.exit(1);
}
