import pool from "../config/db.js";

export const MAX_FILES = 6;

/** SQL for the design charge inside payment `alias`; the rest is for the plan. */
export const designChargeOf = (alias) => `COALESCE((
           SELECT dr.design_charge FROM design_requests dr
           WHERE dr.razorpay_order_id = ${alias}.razorpay_order_id
         ), 0)`;

/** The image type from the first bytes, or null: the sent header can lie. */
export const imageType = (data) => {
  if (!Buffer.isBuffer(data) || data.length < 12) return null;
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
};

export const createDesignRequest = async (userId, businessId, request) => {
  // Drafts the customer left without going to payment.
  await pool.query(
    `DELETE FROM design_requests
     WHERE user_id = $1 AND razorpay_order_id IS NULL
       AND created_at < now() - interval '1 hour'`,
    [userId]
  );
  const { rows } = await pool.query(
    `INSERT INTO design_requests
       (user_id, business_id, made_by, headline, language, phone, sample, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      userId,
      businessId,
      request.made_by,
      request.headline,
      request.language,
      request.phone,
      request.sample,
      request.notes,
    ]
  );
  return rows[0].id;
};

/** False when the request is not the user's, already ordered, or full. */
export const addDesignFile = async (userId, requestId, kind, mime, data) => {
  const { rowCount } = await pool.query(
    `INSERT INTO design_request_files (request_id, kind, mime, data)
     SELECT dr.id, $3, $4, $5
     FROM design_requests dr
     WHERE dr.id = $1 AND dr.user_id = $2 AND dr.razorpay_order_id IS NULL
       AND (SELECT COUNT(*) FROM design_request_files f WHERE f.request_id = dr.id) < $6`,
    [requestId, userId, kind, mime, data, MAX_FILES]
  );
  return rowCount === 1;
};

export const findDesignRequest = async (userId, requestId) => {
  const { rows } = await pool.query(
    `SELECT dr.id, dr.made_by,
            EXISTS (SELECT 1 FROM design_request_files f
                    WHERE f.request_id = dr.id AND f.kind = 'ad') AS has_ad
     FROM design_requests dr
     WHERE dr.id = $1 AND dr.user_id = $2`,
    [requestId, userId]
  );
  return rows[0] ?? null;
};

/** An unpaid order can be reused after the brief changed: the last brief wins. */
export const linkDesignToOrder = async (requestId, orderId, designCharge) => {
  await pool.query(
    "UPDATE design_requests SET razorpay_order_id = NULL WHERE razorpay_order_id = $1 AND id <> $2",
    [orderId, requestId]
  );
  await pool.query("UPDATE design_requests SET razorpay_order_id = $1, design_charge = $3 WHERE id = $2", [
    orderId,
    requestId,
    designCharge,
  ]);
};

export const getDesignFile = async (id) => {
  const { rows } = await pool.query(
    "SELECT mime, data FROM design_request_files WHERE id = $1",
    [id]
  );
  return rows[0] ?? null;
};
