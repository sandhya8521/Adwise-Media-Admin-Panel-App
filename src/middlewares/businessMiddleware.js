import { findBusinessForUser } from "../services/BusinessService.js";

/**
 * Sets req.business from the X-Business-Id header. Must run after auth.
 * Clients that do not send the header get the account's default business.
 */
export const resolveBusiness = async (req, res, next) => {
  try {
    const userId = req.user?.id || req.user?.userId || req.userId;
    const business = await findBusinessForUser(
      userId,
      req.headers["x-business-id"]
    );

    if (!business) {
      return res.status(404).json({
        success: false,
        code: "BUSINESS_NOT_FOUND",
        message: "Business not found.",
      });
    }

    req.business = business;
    next();
  } catch (error) {
    console.error("[RESOLVE_BUSINESS_ERROR]", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal Server Error" });
  }
};
