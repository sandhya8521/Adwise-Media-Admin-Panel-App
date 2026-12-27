import redis from "../config/redisClient.js";
import * as twoFactor from "./twoFactorService.js";
import * as messageCentral from "./messageCentralService.js";

/**
 * Single entry point authController.js calls for OTP send/verify — picks
 * the underlying SMS provider via OTP_PROVIDER ('messagecentral' or
 * '2factor') so switching providers is a one-line .env change, not a
 * code change.
 *
 * Message Central's verify call needs the exact `verificationId` its send
 * call returned (2Factor doesn't — it re-checks by phone number alone),
 * so that id is held in Redis between the two calls, keyed by phone with
 * a TTL matching typical OTP validity.
 */

const SESSION_TTL_SECONDS = 10 * 60;

const sessionKey = (phone) => `otp:mc_session:${String(phone).replace(/\D/g, "").slice(-10)}`;

const provider = () => process.env.OTP_PROVIDER || "messagecentral";

export const sendOtp = async (phone) => {
  if (provider() === "messagecentral") {
    const { verificationId } = await messageCentral.sendOtp(phone);
    if (redis) {
      await redis.set(sessionKey(phone), verificationId, "EX", SESSION_TTL_SECONDS);
    }
    return;
  }

  await twoFactor.sendOtp(phone);
};

export const verifyOtp = async (phone, otp) => {
  if (provider() === "messagecentral") {
    const verificationId = redis ? await redis.get(sessionKey(phone)) : null;
    if (!verificationId) {
      return false;
    }

    const matched = await messageCentral.verifyOtp(phone, otp, verificationId);
    if (matched && redis) {
      await redis.del(sessionKey(phone));
    }
    return matched;
  }

  return twoFactor.verifyOtp(phone, otp);
};
