import axios from "axios";

const BASE_URL = "https://cpaas.messagecentral.com";

// Strips to the last 10 digits — same convention as the 2Factor service.
const toLocalDigits = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);

/**
 * Triggers Message Central's VerifyNow product to SMS an OTP to `phone`.
 *
 * Unlike 2Factor's VERIFY3 (which re-checks by phone number alone),
 * VerifyNow's validate call needs the exact `verificationId` this
 * returns — the caller (otpService.js) is responsible for holding onto it
 * until verifyOtp() is called.
 *
 * IMPORTANT: this account is on the VerifyNow product, not the older
 * MessageNow one — sending MessageNow-only fields like `type`/
 * `messageType`/`senderId` on /send gets the whole request routed into
 * MessageNow's (discontinued) code path and rejected outright. VerifyNow
 * only wants countryCode/flowType/mobileNumber here.
 */
export const sendOtp = async (phone) => {
  const token = process.env.MESSAGECENTRAL_AUTH_TOKEN;
  if (!token) {
    throw new Error("MESSAGECENTRAL_AUTH_TOKEN is not configured");
  }

  const localNumber = toLocalDigits(phone);
  if (localNumber.length !== 10) {
    throw new Error("Invalid phone number");
  }

  const params = new URLSearchParams({
    countryCode: "91",
    flowType: "SMS",
    mobileNumber: localNumber,
  });

  const url = `${BASE_URL}/verification/v3/send?${params.toString()}`;
  const { data } = await axios.post(url, "", {
    headers: { authToken: token, accept: "*/*" },
    timeout: 10_000,
  });

  if (data.responseCode !== 200 || !data.data?.verificationId) {
    throw new Error(data.message || "Failed to send OTP");
  }

  return { verificationId: data.data.verificationId };
};

export const verifyOtp = async (phone, otp, verificationId) => {
  const token = process.env.MESSAGECENTRAL_AUTH_TOKEN;
  if (!token) {
    throw new Error("MESSAGECENTRAL_AUTH_TOKEN is not configured");
  }

  const code = String(otp || "").trim();

  if (!code || !verificationId) {
    return false;
  }

  const params = new URLSearchParams({
    verificationId,
    code,
    flowType: "SMS",
  });

  const url = `${BASE_URL}/verification/v3/validateOtp?${params.toString()}`;

  try {
    const { data } = await axios.get(url, {
      headers: { authToken: token, accept: "*/*" },
      timeout: 10_000,
    });
    return data.responseCode === 200 && data.data?.verificationStatus === "VERIFICATION_COMPLETED";
  } catch (error) {
    // A rejected/expired/wrong OTP comes back as a non-2xx with a normal
    // error payload — that's a "not verified" outcome, not a thrown error.
    if (error.response?.data) {
      return false;
    }
    throw error;
  }
};
