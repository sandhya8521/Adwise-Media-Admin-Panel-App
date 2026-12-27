import pool from "../config/db.js";
import { rowInBusiness } from "../utils/businessScope.js";
import { designChargeOf } from "../services/DesignRequestService.js";

/** Account fields plus the profile of the business the request is about. */
const profileFor = (user, business) => ({
  ...user,
  business_id: business.id,
  business_name: business.name,
  business_category: business.category,
  business_phone: business.phone,
  address: business.address,
  gst_number: business.gst_number,
});

/* =====================================================
   GET MY PROFILE
   Returns the account's profile fields plus its most
   recent *paid* purchase (there's no subscription concept
   here — packages are one-time campaign buys, not renewing
   plans — so "active plan" means "last thing you paid for").
===================================================== */
export const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const userResult = await pool.query(
      `SELECT id, firebase_uid, phone, name, email
       FROM users
       WHERE id = $1`,
      [userId]
    );

    if (!userResult.rows.length) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const planResult = await pool.query(
      `SELECT
         p.id,
         p.plan_key,
         p.package_key,
         p.amount,
         p.status,
         p.created_at,
         pp.title AS package_title,
         -- What buying the same again costs now. Custom budgets have no fixed price.
         CASE WHEN pp.type = 'custom' OR pp.price IS NULL
              THEN p.amount - ${designChargeOf("p")} ELSE pp.price END AS renewal_price
       FROM payments p
       LEFT JOIN plan_packages pp ON pp.package_key = p.package_key
       WHERE p.user_id = $1 AND p.status = 'paid'
         AND ${rowInBusiness("p", "$2", "$3")}
       ORDER BY p.created_at DESC
       LIMIT 1`,
      [userId, req.business.id, req.business.defaultId]
    );

    return res.status(200).json({
      success: true,
      user: profileFor(userResult.rows[0], req.business),
      activePlan: planResult.rows[0] || null,
    });
  } catch (error) {
    console.error("[GET_MY_PROFILE_ERROR]", error);
    return res.status(500).json({ success: false, message: "Failed to fetch profile" });
  }
};

/* =====================================================
   UPDATE MY PROFILE
===================================================== */
export const updateMyProfile = async (req, res) => {
  const client = await pool.connect();

  try {
    const userId = req.user.id;
    const { name, email, businessName, businessCategory, address, gstNumber } = req.body;
    const businessFields = [
      businessName ?? null,
      businessCategory ?? null,
      address ?? null,
      gstNumber ?? null,
    ];

    await client.query("BEGIN");

    const businessResult = await client.query(
      `UPDATE businesses SET
         name = COALESCE($2, name),
         category = COALESCE($3, category),
         address = COALESCE($4, address),
         gst_number = COALESCE($5, gst_number),
         updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, category, phone, address, gst_number`,
      [req.business.id, ...businessFields]
    );

    // users keeps a copy of the default business, which other code still reads.
    const userResult = await client.query(
      `UPDATE users SET
         name = COALESCE($2, name),
         email = COALESCE($3, email),
         business_name = CASE WHEN $8 THEN COALESCE($4, business_name) ELSE business_name END,
         business_category = CASE WHEN $8 THEN COALESCE($5, business_category) ELSE business_category END,
         address = CASE WHEN $8 THEN COALESCE($6, address) ELSE address END,
         gst_number = CASE WHEN $8 THEN COALESCE($7, gst_number) ELSE gst_number END,
         updated_at = NOW()
       WHERE id = $1
       RETURNING id, firebase_uid, phone, name, email`,
      [userId, name ?? null, email ?? null, ...businessFields, req.business.is_default]
    );

    if (!userResult.rows.length || !businessResult.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "User not found" });
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      user: profileFor(userResult.rows[0], businessResult.rows[0]),
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "You already have a business with this name.",
      });
    }
    console.error("[UPDATE_MY_PROFILE_ERROR]", error);
    return res.status(500).json({ success: false, message: "Failed to update profile" });
  } finally {
    client.release();
  }
};
