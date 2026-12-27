import express from "express";
import pool from "../config/db.js";
import { findBusinessForUser } from "../services/BusinessService.js";
import { rowInBusiness } from "../utils/businessScope.js";
import { createOrder, verifyPayment } from "../controllers/paymentController.js"

const router = express.Router();

router.post("/create-order", createOrder);
router.post("/verify-payment", verifyPayment);

// Get latest payment receipt for current user
router.get("/receipt/:firebaseUid", async (req, res) => {
  const { firebaseUid } = req.params;

  try {
    const user = await pool.query(
      "SELECT id FROM users WHERE firebase_uid = $1",
      [firebaseUid]
    );
    const business =
      user.rows.length &&
      (await findBusinessForUser(user.rows[0].id, req.headers["x-business-id"]));

    if (!business) {
      return res.status(404).json({ message: "No payment found for this user." });
    }

    const query = `
      SELECT 
        u.id AS user_id,
        u.firebase_uid,
        u.name,
        u.email,
        u.phone,
        p.id AS payment_id,
        p.plan_key,
        p.package_key,
         pp.title AS package_title,
        p.amount,
        p.status AS payment_status,
        p.razorpay_payment_id,
        p.created_at AS payment_date,
        cf.id AS form_id,
        cf.contact_number,
        cf.gender,
        cf.min_age,
        cf.max_age,
        cf.target_area,
        cf.targeting_details,
        pp.type AS duration   
      FROM users u
      LEFT JOIN payments p ON u.id = p.user_id
        AND ${rowInBusiness("p", "$2", "$3")}
      LEFT JOIN company_forms cf ON p.id = cf.payment_id
      LEFT JOIN plan_packages pp ON p.package_key = pp.package_key
      WHERE u.firebase_uid = $1
      ORDER BY p.created_at DESC; 
    `;

    const { rows } = await pool.query(query, [firebaseUid, business.id, business.defaultId]);

    if (!rows.length) {
      return res.status(404).json({ message: "No payment found for this user." });
    }

    res.json(rows);
  } catch (err) {
    console.error("Error fetching payment receipt:", err);
    res.status(500).json({ message: "Server error" });
  }
});


export default router;