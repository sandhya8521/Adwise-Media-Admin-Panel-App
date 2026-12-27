import axios from "axios";

const BASE_URL = "https://2factor.in/API/V1";

// Strips to the last 10 digits — 2Factor's India SMS API wants the bare
// 10-digit number, not a +91/0 prefixed one.
const toLocalDigits = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.slice(-10);
};

const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

/**
 * Triggers 2Factor to SMS an OTP to `phone`.
 *
 * When TWOFACTOR_TEMPLATE_NAME is set (a DLT-approved template, required
 * for Indian carriers to actually deliver the SMS instead of silently
 * dropping it), the OTP is generated here and sent via 2Factor's
 * named-template endpoint so the message body matches what's registered.
 * Without a template name, falls back to AUTOGEN (2Factor's own generic
 * template/OTP) — useful for accounts without DLT approval yet, but SMS
 * delivery isn't guaranteed on Indian numbers without one.
 *
 * Either way, we don't need to store the OTP ourselves: verifyOtp() below
 * re-checks against 2Factor directly by phone number (VERIFY3), which
 * tracks whatever was most recently sent regardless of which path sent it.
 */
export const sendOtp = async (phone) => {
  const apiKey = process.env.TWOFACTOR_API_KEY;
  if (!apiKey) {
    throw new Error("TWOFACTOR_API_KEY is not configured");
  }

  const localNumber = toLocalDigits(phone);
  if (localNumber.length !== 10) {
    throw new Error("Invalid phone number");
  }

  const templateName = process.env.TWOFACTOR_TEMPLATE_NAME;
  const otp = templateName ? generateOtp() : null;

  const url = templateName
    ? `${BASE_URL}/${apiKey}/SMS/${localNumber}/${otp}/${encodeURIComponent(templateName)}`
    : `${BASE_URL}/${apiKey}/SMS/${localNumber}/AUTOGEN`;

  const { data } = await axios.get(url, { timeout: 10_000 });

  if (data.Status !== "Success") {
    throw new Error(data.Details || "Failed to send OTP");
  }

  return { sessionId: data.Details };
};

/**
 * Verifies `otp` against whatever 2Factor most recently sent to `phone`,
 * without us having to persist a session id in between.
 */
export const verifyOtp = async (phone, otp) => {
  const apiKey = process.env.TWOFACTOR_API_KEY;
  if (!apiKey) {
    throw new Error("TWOFACTOR_API_KEY is not configured");
  }

  const localNumber = toLocalDigits(phone);
  const code = String(otp || "").trim();

  if (localNumber.length !== 10 || !code) {
    return false;
  }

  const url = `${BASE_URL}/${apiKey}/SMS/VERIFY3/${localNumber}/${code}`;

  try {
    const { data } = await axios.get(url, { timeout: 10_000 });
    return data.Status === "Success";
  } catch (error) {
    // 2Factor responds with a non-2xx + {Status:"Error"} for a mismatched
    // or expired OTP — that's a normal "not verified" outcome, not a
    // thrown error.
    if (error.response?.data?.Status === "Error") {
      return false;
    }
    throw error;
  }
};
