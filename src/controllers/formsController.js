import pool from "../config/db.js";

export const createForm = async (req, res) => {
  try {
    const {
      payment_id,
      contact_number,
      gender,
      min_age,
      max_age,
      target_area,
      targeting_details,
    } = req.body;

    // ✅ validation
    if (!payment_id) {
      return res.status(400).json({
        success: false,
        message: "Payment ID required",
      });
    }

    // 🔥 optional but IMPORTANT: check payment exists
    const paymentCheck = await pool.query(
      "SELECT id FROM payments WHERE id = $1",
      [payment_id]
    );

    if (paymentCheck.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment_id",
      });
    }

    // ✅ insert form
    const result = await pool.query(
      `INSERT INTO company_forms
      (payment_id, contact_number, gender, min_age, max_age, target_area, targeting_details)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING id`,
      [
        payment_id,
        contact_number,
        gender,
        min_age,
        max_age,
        target_area,
        targeting_details,
      ]
    );

    res.status(201).json({
      success: true,
      form_id: result.rows[0].id,
    });

  } catch (error) {
    console.error("Form Insert Error:", error);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};