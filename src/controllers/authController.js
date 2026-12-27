// backend/src/controllers/authController.js

import admin from "../config/firebaseAdmin.js";
import jwt from "jsonwebtoken";
import { findUserByUid, createUser, recordLogin } from "../models/userModel.js";
import { sendOtp, verifyOtp } from "../services/otpService.js";

/* ================================
   Login User via Firebase ID Token
================================ */

export const loginUser = async (req, res) => {
  try {
    const { idToken } = req.body;

    if (!idToken) {
      return res.status(400).json({ message: "Firebase ID token is required" });
    }

    // 🔹 Verify Firebase token
    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(idToken);
    } catch (err) {
      console.error("Firebase token verification failed:", err.message);
      return res.status(401).json({ message: "Invalid Firebase token" });
    }

    const uid = decodedToken.uid;
    const phone = decodedToken.phone_number;

    if (!uid || !phone) {
      return res.status(400).json({ message: "Invalid token payload" });
    }

    // 🔹 Check if user exists in DB
    let user = await findUserByUid(uid);

    // 🆕 Create user if not exists
    if (!user) {
      user = await createUser({ uid, phone });
      if (!user) {
        return res.status(500).json({ message: "Failed to create new user" });
      }
    }

    // 🔹 Create JWT for backend authentication
    const token = jwt.sign(
      { uid: user.firebase_uid, id: user.id, phone: user.phone },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    // 🔹 Respond with token and user info
    await recordLogin(user.id);

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        uid: user.firebase_uid,
        phone: user.phone,
      },
    });

  } catch (err) {
    console.error("Login Error:", err);
    return res.status(500).json({ message: "Server error during login" });
  }
};

/* ================================
   DEV-ONLY: Login by phone number, no OTP/Firebase.
   Mirrors loginUser's response shape exactly so the client never has to
   change when real SMS verification is wired up later. Disabled outside
   development so it can never ship to production by accident.
================================ */

export const devLoginUser = async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({ message: "Not found" });
  }

  try {
    const { phone } = req.body;

    if (!phone || !phone.trim()) {
      return res.status(400).json({ message: "Phone number is required" });
    }

    const normalizedPhone = phone.trim();
    const devUid = `dev_${normalizedPhone.replace(/\D/g, "")}`;

    let user = await findUserByUid(devUid);

    if (!user) {
      user = await createUser({ uid: devUid, phone: normalizedPhone });
      if (!user) {
        return res.status(500).json({ message: "Failed to create new user" });
      }
    }

    const token = jwt.sign(
      { uid: user.firebase_uid, id: user.id, phone: user.phone },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    await recordLogin(user.id);

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        uid: user.firebase_uid,
        phone: user.phone,
      },
    });
  } catch (err) {
    console.error("Dev Login Error:", err);
    return res.status(500).json({ message: "Server error during dev login" });
  }
};

/* ================================
   REAL OTP LOGIN — via 2Factor.in SMS
================================ */

export const sendOtpHandler = async (req, res) => {
  try {
    const { phone } = req.body;

    if (!phone || !phone.trim()) {
      return res.status(400).json({ message: "Phone number is required" });
    }

    const digits = phone.replace(/\D/g, "");
    if (digits.slice(-10).length !== 10) {
      return res.status(400).json({ message: "Enter a valid 10-digit phone number" });
    }

    await sendOtp(digits);

    return res.status(200).json({ message: "OTP sent successfully" });
  } catch (err) {
    console.error("Send OTP Error:", err.message);
    return res.status(500).json({ message: "Failed to send OTP. Please try again." });
  }
};

export const verifyOtpHandler = async (req, res) => {
  try {
    const { phone, otp } = req.body;

    if (!phone || !phone.trim() || !otp || !otp.trim()) {
      return res.status(400).json({ message: "Phone and OTP are required" });
    }

    const normalizedPhone = phone.trim();
    const matched = await verifyOtp(normalizedPhone, otp.trim());

    if (!matched) {
      return res.status(401).json({ message: "Invalid or expired OTP" });
    }

    // Same phone-based identity scheme as devLoginUser — there's no
    // Firebase UID here since this isn't the Firebase auth flow.
    const otpUid = `otp_${normalizedPhone.replace(/\D/g, "")}`;

    let user = await findUserByUid(otpUid);

    if (!user) {
      user = await createUser({ uid: otpUid, phone: normalizedPhone });
      if (!user) {
        return res.status(500).json({ message: "Failed to create new user" });
      }
    }

    const token = jwt.sign(
      { uid: user.firebase_uid, id: user.id, phone: user.phone },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    await recordLogin(user.id);

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        uid: user.firebase_uid,
        phone: user.phone,
      },
    });
  } catch (err) {
    console.error("Verify OTP Error:", err.message);
    return res.status(500).json({ message: "Server error during OTP verification" });
  }
};