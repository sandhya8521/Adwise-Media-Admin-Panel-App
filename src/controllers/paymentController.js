import getRazorpayInstance from "../utils/razorpay.js";
import pool from "../config/db.js";
import crypto from "crypto";
import redis from "../config/redisClient.js";
import { findBusinessForUser } from "../services/BusinessService.js";
import { findDesignRequest, linkDesignToOrder } from "../services/DesignRequestService.js";
import { getDesignCharge } from "../services/PlanService.js";

// Includes the business, package and amount so an unfinished order is only
// reused for the same purchase.
const orderCacheKey = (firebaseUid, businessId, planKey, packageKey, amount) =>
  `order:${firebaseUid}:${businessId}:${planKey}:${packageKey}:${Number(amount)}`;

// Custom packages have no fixed price: the customer picks a budget in the app's
// calculators, which start at 1000 and move in steps of 500.
const CUSTOM_MIN_AMOUNT = 1000;
const CUSTOM_AMOUNT_STEP = 500;

/** Why this amount cannot be charged for the package, or null when it can. */
const amountError = (pkg, amount) => {
  if (!pkg?.active) return "This plan is no longer available. Please choose another one.";
  if (pkg.type === "custom") {
    return amount >= CUSTOM_MIN_AMOUNT && amount % CUSTOM_AMOUNT_STEP === 0
      ? null
      : `Custom budget must be at least ₹${CUSTOM_MIN_AMOUNT}, in steps of ₹${CUSTOM_AMOUNT_STEP}.`;
  }
  return Number(pkg.price) === amount
    ? null
    : "The price has changed. Please go back and open the plan again.";
};

const ORDER_EXPIRY = 900; // 15 min (seconds)

/* =====================================================
   🧾 CREATE ORDER (REDIS + DB + VALIDATION)
===================================================== */
export const createOrder = async (req, res) => {
  try {
    const razorpay = getRazorpayInstance();
    const { firebase_uid, plan_key, package_key, design_request_id } = req.body;
    const amount = Number(req.body.amount);
    console.log("BODY DATA:", {
  firebase_uid,
  plan_key,
  package_key,
  amount,
  type: typeof amount
});

    if (!firebase_uid || !plan_key || !package_key || !amount) {
      return res.status(400).json({ success: false, message: "Missing fields" });
    }

    // 🔍 USER CHECK
    const userResult = await pool.query(
      "SELECT id FROM users WHERE firebase_uid = $1",
      [firebase_uid]
    );

    if (!userResult.rows.length) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const user_id = userResult.rows[0].id; // ✅ INTEGER
    console.log(typeof user_id, user_id);

    const business = await findBusinessForUser(
      user_id,
      req.headers["x-business-id"]
    );
    if (!business) {
      return res.status(404).json({
        success: false,
        code: "BUSINESS_NOT_FOUND",
        message: "Business not found.",
      });
    }

    // 🔒 AMOUNT VALIDATION (CRITICAL)
    const pkg = await pool.query(
  `SELECT pp.price, pp.type, pp.active AND pl.active AS active
   FROM plan_packages pp
   INNER JOIN plans pl ON pl.plan_key = pp.plan_key
   WHERE pp.package_key = $1
   AND pp.plan_key = $2`,
  [package_key, plan_key]
);

    // 🎨 Never take money for an ad image whose details did not arrive.
    let designCharge = 0;
    if (design_request_id != null) {
      const design = Number.isInteger(design_request_id)
        ? await findDesignRequest(user_id, design_request_id)
        : null;
      if (!design || (design.made_by === "customer" && !design.has_ad)) {
        return res.status(400).json({
          success: false,
          message: "Your ad image details are missing. Please add them again.",
        });
      }
      if (design.made_by === "designer") designCharge = await getDesignCharge();
    }

    const invalidAmount = amountError(pkg.rows[0], amount - designCharge);
    if (invalidAmount) {
      return res.status(400).json({ success: false, message: invalidAmount });
    }

    /* =====================================================
       🔁 REDIS ORDER REUSE
    ===================================================== */
    const cacheKey = orderCacheKey(firebase_uid, business.id, plan_key, package_key, amount);
    let cached = null;

if (redis) {
  cached = await redis.get(cacheKey);
}

    if (cached) {
      const parsed = JSON.parse(cached);
      if (design_request_id != null) await linkDesignToOrder(design_request_id, parsed.id, designCharge);
      return res.json({
        success: true,
        order: parsed,
        reused: true,
      });
    }

    /* =====================================================
       💳 CREATE ORDER
    ===================================================== */
    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
      notes: { firebase_uid, plan_key, package_key },
    });

    /* =====================================================
       💾 SAVE ORDER IN DB
    ===================================================== */
    await pool.query(
      `INSERT INTO orders 
      (user_id_new, razorpay_order_id, plan_key, package_key, amount, status, business_id)
      VALUES ($1,$2,$3,$4,$5,'created',$6)`,
      [user_id, order.id, plan_key, package_key, amount, business.id]
    );
    if (design_request_id != null) await linkDesignToOrder(design_request_id, order.id, designCharge);

    /* =====================================================
       💾 SAVE IN REDIS (AUTO EXPIRE)
    ===================================================== */
    if (redis) {
  await redis.setex(cacheKey, ORDER_EXPIRY, JSON.stringify(order));
}

    return res.json({
      success: true,
      order,
      reused: false,
    });

  } catch (err) {
    console.error("Create Order Error:", err);
    res.status(500).json({ success: false });
  }
};

/* =====================================================
   ✅ VERIFY PAYMENT
===================================================== */
export const verifyPayment = async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      firebase_uid,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (!firebase_uid || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false });
    }

    /* 🔐 SIGNATURE VERIFY */
    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Invalid signature" });
    }

    await client.query("BEGIN");

    /* 👤 USER */
    const userRes = await client.query(
      "SELECT id FROM users WHERE firebase_uid = $1 FOR UPDATE",
      [firebase_uid]
    );

    if (!userRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false });
    }

    const user_id = userRes.rows[0].id;

    /* 🔁 DUPLICATE CHECK */
    const existing = await client.query(
      "SELECT * FROM payments WHERE razorpay_payment_id = $1",
      [razorpay_payment_id]
    );

    if (existing.rows.length) {
      await client.query("COMMIT");
      return res.json({
        success: true,
        payment: existing.rows[0], // ✅ FIXED
      });
    }

    /* 🧾 ORDER: what was really charged, not what the app says */
    const orderRes = await client.query(
      `SELECT plan_key, package_key, amount, business_id
       FROM orders
       WHERE razorpay_order_id = $1 AND user_id_new = $2`,
      [razorpay_order_id, user_id]
    );

    if (!orderRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const { plan_key, package_key, amount, business_id } = orderRes.rows[0];

    /* 💾 INSERT PAYMENT */
    const paymentRes = await client.query(
      `INSERT INTO payments 
      (user_id, plan_key, package_key, amount, razorpay_order_id, razorpay_payment_id, razorpay_signature, status, business_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'paid',$8)
      RETURNING *`,
      [
        user_id,
        plan_key,
        package_key,
        amount,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        business_id,
      ]
    );

    /* 🧾 UPDATE ORDER STATUS */
    await client.query(
      `UPDATE orders SET status = 'paid' WHERE razorpay_order_id = $1`,
      [razorpay_order_id]
    );

    /* 🧹 REDIS CLEAN */
    if (redis) {
  await redis.del(
    orderCacheKey(
      firebase_uid,
      business_id,
      plan_key,
      package_key,
      amount
    )
  );
}

    await client.query("COMMIT");

    return res.json({
      success: true,
      payment: paymentRes.rows[0],
    });

  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ success: false });
  } finally {
    client.release();
  }
};

/* =====================================================
   🔔 WEBHOOK (FULL FIXED)
===================================================== */
export const razorpayWebhook = async (req, res) => {
  const client = await pool.connect();

  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];

    const expected = crypto
      .createHmac("sha256", secret)
      .update(JSON.stringify(req.body))
      .digest("hex");

    if (signature !== expected) {
      return res.status(400).json({ success: false });
    }

    const event = req.body;

    if (event.event === "payment.captured") {
      const p = event.payload.payment.entity;
      const notes = p.notes;

      await client.query("BEGIN");

      const userRes = await client.query(
        "SELECT id FROM users WHERE firebase_uid = $1",
        [notes.firebase_uid]
      );

      const user_id = userRes.rows[0]?.id;

      const exists = await client.query(
        "SELECT id FROM payments WHERE razorpay_payment_id = $1",
        [p.id]
      );

      if (!exists.rows.length) {
        await client.query(
          `INSERT INTO payments 
          (user_id, plan_key, package_key, amount, razorpay_order_id, razorpay_payment_id, status, business_id)
          VALUES ($1,$2,$3,$4,$5,$6,'paid',
            (SELECT business_id FROM orders WHERE razorpay_order_id = $5 AND user_id_new = $1 LIMIT 1))`,
          [
            user_id,
            notes.plan_key,
            notes.package_key,
            p.amount / 100,
            p.order_id,
            p.id,
          ]
        );
      }

      await client.query(
        `UPDATE orders SET status = 'paid' WHERE razorpay_order_id = $1`,
        [p.order_id]
      );

      await client.query("COMMIT");
    }

    if (event.event === "payment.failed") {
      const p = event.payload.payment.entity;

      await client.query(
        `UPDATE orders SET status = 'failed' WHERE razorpay_order_id = $1`,
        [p.order_id]
      );
    }

    res.json({ received: true });

  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ success: false });
  } finally {
    client.release();
  }
};