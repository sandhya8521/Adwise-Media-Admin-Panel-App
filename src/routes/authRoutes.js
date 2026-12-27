import express from "express";
import axios from "axios";
import jwt from "jsonwebtoken";
import { loginUser, devLoginUser, sendOtpHandler, verifyOtpHandler } from "../controllers/authController.js";
import { otpRateLimiter } from "../middlewares/otpRateLimiter.js";

const router = express.Router();
/* =========================
   Login Route
========================= */
console.log("✅ authRoutes loaded");
router.post("/login", loginUser);

/* =========================
   Dev-only Login Route (no SMS/OTP) — disabled in production
========================= */
router.post("/dev-login", devLoginUser);

/* =========================
   Real OTP login (2Factor SMS)
   - send-otp: capped per phone number to control SMS cost/abuse, not
     just per IP (the global IP limiter in server.js still applies too).
   - verify-otp: capped per phone number to block brute-forcing the code.
========================= */
router.post(
  "/send-otp",
  otpRateLimiter({
    keyPrefix: "otp:send",
    max: 3,
    windowSeconds: 10 * 60,
    message: "Too many OTP requests for this number. Please try again in a few minutes.",
  }),
  sendOtpHandler
);

router.post(
  "/verify-otp",
  otpRateLimiter({
    keyPrefix: "otp:verify",
    max: 5,
    windowSeconds: 10 * 60,
    message: "Too many incorrect attempts. Please request a new OTP.",
  }),
  verifyOtpHandler
);

export default router;