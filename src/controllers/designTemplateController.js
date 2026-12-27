import pool from "../config/db.js";

/* ===============================
   GET ALL DESIGN TEMPLATES
   Public catalog — same pattern as planController.js.
================================ */
export const getDesignTemplates = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        template_key,
        title,
        image_path,
        rating,
        review_count,
        badge_text,
        platforms,
        business_category
      FROM design_templates
      ORDER BY rating DESC, created_at ASC
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get Design Templates Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch design templates",
    });
  }
};
