import pool from "../config/db.js";
import { getDesignCharge } from "../services/PlanService.js";

/* ===============================
   GET ALL PLANS
================================ */
export const getPlans = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        p.plan_key,
        p.title,
        p.description,
        first.price,
        first.title AS price_for,
        p.currency,
        p.type,
        popular,
        platforms,
        highlight,
        button_text
      FROM plans p
      -- The price on the card is the cheapest package on sale.
      INNER JOIN LATERAL (
        SELECT pp.price, pp.title
        FROM plan_packages pp
        WHERE pp.plan_key = p.plan_key AND pp.active
        ORDER BY pp.type = 'custom', pp.price, pp.package_key
        LIMIT 1
      ) first ON true
      WHERE p.active
      ORDER BY p.created_at, p.plan_key
    `);

    res.json({
      success: true,
      data: result.rows,
    });

  } catch (error) {
    console.error("Get Plans Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch plans",
    });
  }
};

/* ===============================
   GET PLAN PACKAGES
================================ */
export const getPlanPackages = async (req, res) => {
  try {
    let { plan_key } = req.params;

    // ✅ Fix dash issue
    const formattedKey = plan_key.replace(/-/g, "_");

    const result = await pool.query(`
      SELECT 
        pp.package_key,
        pp.title,
        pp.image,
        pp.views,
        pp.metric_label,
        pp.metric_value,
        pp.price,
        pp.currency,
        pp.type,
        pp.platforms,
        pp.button_color,
        pp.features,
        p.title AS plan_title,
        p.packages_description
      FROM plan_packages pp
      LEFT JOIN plans p ON pp.plan_key = p.plan_key
      WHERE pp.plan_key = $1 AND pp.active AND p.active
      ORDER BY pp.type = 'custom', pp.price, pp.package_key
    `, [formattedKey]);

    

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No packages found",
      });
    }

    res.json({
      success: true,
      data: {
        heading: (result.rows[0].plan_title || formattedKey) + " Packages",
        description: result.rows[0].packages_description || "",
        packages: result.rows,
      },
    });

  } catch (error) {
    console.error("Get Packages Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch packages",
    });
  }
};

/* ===============================
   PRICES OUTSIDE THE PACKAGES
================================ */
export const getPlanSettings = async (req, res) => {
  try {
    res.json({ success: true, data: { design_charge: await getDesignCharge() } });
  } catch (error) {
    console.error("Get Plan Settings Error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch plan settings" });
  }
};
