import pool from "../../config/db.js";
import { designChargeOf } from "../../services/DesignRequestService.js";

/* =========================================================
   VALIDATION: the customer sees what is allocated here. It can be
   less than the ad budget in the payment, but never more.
========================================================= */
const validateAllocation = (platforms, adBudget) => {
  // To the paisa: adding decimals can end a hair above the exact total.
  const total = Math.round(platforms.reduce(
    (sum, p) => sum + Number(p.budget),
    0
  ) * 100) / 100;

  if (!(total > 0 && total <= adBudget)) {
    throw new Error(
      `Allocation must be more than 0 and at most ${adBudget}, got ${total}`
    );
  }
};

/* =========================================================
   DUPLICATE CHECK
========================================================= */
const checkDuplicate = async (client, payment_id) => {
  const result = await client.query(
    `SELECT id FROM payment_platform_allocations WHERE payment_id = $1`,
    [payment_id]
  );

  if (result.rows.length > 0) {
    throw new Error("Allocation already exists for this payment");
  }
};

/* =========================================================
   1. FETCH CONTEXT (STEP 1 API)
   MOBILE → USER + PAYMENTS + CAMPAIGNS
========================================================= */

export const getBudgetAllocationContextService = async (mobile) => {
  try {
    /* =========================================================
   MOBILE NORMALIZATION (PRODUCTION STANDARD)
========================================================= */

let rawMobile = String(mobile || "").trim();

// remove spaces, dashes, etc
let cleanMobile = rawMobile.replace(/\D/g, "");

// keep last 10 digits only (India standard)
let baseMobile = cleanMobile.slice(-10);

// final format with +91
let finalMobile = "+91" + baseMobile;

console.log("=================================");
console.log("RAW MOBILE     :", rawMobile);
console.log("CLEAN MOBILE   :", cleanMobile);
console.log("BASE MOBILE    :", baseMobile);
console.log("FINAL MOBILE   :", finalMobile);
console.log("=================================");
    // 1. Get user
    const userRes = await pool.query(
  `
SELECT id, name, phone
FROM users
WHERE phone = $1
   OR phone = $2
   OR RIGHT(REGEXP_REPLACE(phone, '[^0-9]', '', 'g'), 10) = $3
LIMIT 1
`,
  [finalMobile, baseMobile, baseMobile]
);
    if (userRes.rows.length === 0) {
      return null;
    }

    const user = userRes.rows[0];

    // 2. Get payments. `amount` is what can go to ads, without the design charge.
    const paymentRes = await pool.query(
      `SELECT id, amount - ${designChargeOf("p")} AS amount, amount AS paid_amount,
    status,  plan_key, package_key, currency
       FROM payments p
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user.id]
    );
console.log("========== PAYMENTS ==========");
console.table(paymentRes.rows);
    // 3. Get this customer's campaigns
    const campaignRes = await pool.query(
      `SELECT id, campaign_name, meta_campaign_id, status, page_id, page_name
       FROM meta_campaigns
       WHERE COALESCE(owner_user_id, user_id) = $1`,
      [user.id]
    );
console.log("========== CAMPAIGNS ==========");
console.table(campaignRes.rows);
    return {
      user,
      payments: paymentRes.rows,
      campaigns: campaignRes.rows,
    };
  } catch (error) {
    console.error("CONTEXT_SERVICE_ERROR:", error);
    throw error;
  }
};

/* =========================================================
   2. CREATE BUDGET ALLOCATION (STEP 2 INSERT)
========================================================= */

export const createBudgetAllocationService = async ({
  payment_id,
  user_id,
  platforms,
  meta_campaign_id,
  replace = false
}) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    /* -------------------------
       GET PAYMENT VALIDATION
    ------------------------- */
    const paymentRes = await client.query(
      `SELECT amount - ${designChargeOf("p")} AS ad_budget, status
       FROM payments p
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [payment_id, user_id]
    );

    if (paymentRes.rows.length === 0) {
      throw new Error("Payment not found");
    }

    const payment = paymentRes.rows[0];

    if (payment.status !== "paid") {
      throw new Error("Payment is not completed");
    }

    if (meta_campaign_id) {
      const campaign = await client.query(
        `SELECT 1 FROM meta_campaigns
         WHERE meta_campaign_id = $1 AND COALESCE(owner_user_id, user_id) = $2`,
        [meta_campaign_id, user_id]
      );
      if (campaign.rows.length === 0) {
        throw new Error("Campaign does not belong to this customer");
      }
    }

    /* -------------------------
       DUPLICATE CHECK
    ------------------------- */
    if (replace) {
      await client.query(
        "DELETE FROM payment_platform_allocations WHERE payment_id = $1",
        [payment_id]
      );
    } else {
      await checkDuplicate(client, payment_id);
    }

    /* -------------------------
       VALIDATION
    ------------------------- */
    // Only what will be saved counts.
    const used = platforms.filter((p) => p.enabled && Number(p.budget) > 0);
    validateAllocation(used, Number(payment.ad_budget));

    /* -------------------------
       INSERT ALLOCATION
    ------------------------- */
    const insertQuery = `
      INSERT INTO payment_platform_allocations
      (user_id, payment_id, meta_campaign_id, platform, allocated_amount, remarks)
      VALUES ($1, $2, $3, $4, $5, $6)
    `;

    const inserted = [];

    for (const p of used) {
      await client.query(insertQuery, [
        user_id,
        payment_id,
        meta_campaign_id || null,
        p.id,
        Number(p.budget),
        p.duration
          ? `Duration: ${p.duration} days${p.start_date ? ` from ${p.start_date}` : ""}`
          : null
      ]);

      inserted.push({
        platform: p.id,
        budget: p.budget,
        duration: p.duration
      });
    }

    await client.query("COMMIT");

    return {
      success: true,
      payment_id,
      allocated: inserted
    };

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("CREATE_SERVICE_ERROR:", error);
    throw error;
  } finally {
    client.release();
  }
};