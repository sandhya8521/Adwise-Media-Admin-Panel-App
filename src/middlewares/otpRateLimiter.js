import redis from "../config/redisClient.js";

/**
 * Per-phone-number rate limiter for OTP send/verify — express-rate-limit
 * (already applied globally in server.js) only keys by IP, which doesn't
 * stop someone spamming SMS or brute-forcing a guess at a single victim's
 * number from many IPs. This keys by the phone number itself instead.
 *
 * Fails OPEN (lets the request through, just logs) if Redis is
 * unreachable — an infra hiccup shouldn't be able to lock every user out
 * of logging in. The IP-based global limiter still applies as a backstop
 * either way.
 */
export const otpRateLimiter = ({ keyPrefix, max, windowSeconds, message }) => {
  return async (req, res, next) => {
    try {
      const digits = String(req.body?.phone || "").replace(/\D/g, "");
      const phone = digits.slice(-10);

      if (phone.length !== 10) {
        return res.status(400).json({ success: false, message: "Enter a valid 10-digit phone number" });
      }

      if (!redis) {
        return next();
      }

      const key = `${keyPrefix}:${phone}`;
      const count = await redis.incr(key);

      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }

      if (count > max) {
        const ttl = await redis.ttl(key);
        return res.status(429).json({
          success: false,
          message: message || "Too many attempts. Please try again later.",
          retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
        });
      }

      next();
    } catch (error) {
      console.error("[OTP_RATE_LIMITER_ERROR]", error.message);
      next();
    }
  };
};
