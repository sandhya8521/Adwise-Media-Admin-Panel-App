import pool from "../../config/db.js";
import { designChargeOf } from "../../services/DesignRequestService.js";

export const PAGE_SIZE = 30;

const SHOW = {
  all: "true",
  budget:
    "NOT EXISTS (SELECT 1 FROM payment_platform_allocations a WHERE a.payment_id = p.id)",
  design: "dr.made_by = 'designer' AND dr.done_at IS NULL",
};

const FIELDS = `
  p.id, p.user_id, p.amount, ${designChargeOf("p")} AS design_charge,
  p.created_at AS paid_at, p.razorpay_payment_id,
  u.name AS customer, u.phone,
  COALESCE(b.name, u.business_name) AS business,
  COALESCE(b.category, u.business_category) AS category,
  pl.title AS plan, COALESCE(pp.title, p.package_key) AS package,
  dr.id AS design_id, dr.made_by, dr.done_at,
  EXISTS (SELECT 1 FROM payment_platform_allocations a WHERE a.payment_id = p.id) AS allocated`;

const FROM = `
  FROM payments p
  INNER JOIN users u ON u.id = p.user_id
  LEFT JOIN businesses b ON b.id = COALESCE(
    p.business_id,
    (SELECT d.id FROM businesses d WHERE d.user_id = p.user_id AND d.is_default LIMIT 1))
  LEFT JOIN plans pl ON pl.plan_key = p.plan_key
  LEFT JOIN plan_packages pp ON pp.package_key = p.package_key
  LEFT JOIN design_requests dr ON dr.razorpay_order_id = p.razorpay_order_id
  WHERE p.status = 'paid'`;

/** Paid payments, newest first, and how many still need work. */
export const listPayments = async ({ show, q, page }) => {
  const search = q.replace(/[\\%_]/g, "\\$&");
  const digits = q.replace(/\D/g, "").slice(-10);
  const [list, counts] = await Promise.all([
    pool.query(
      `SELECT ${FIELDS} ${FROM}
         AND ${SHOW[show] ?? SHOW.all}
         AND ($1 = '' OR u.name ILIKE '%' || $1 || '%'
              OR COALESCE(b.name, u.business_name) ILIKE '%' || $1 || '%'
              OR ($2 <> '' AND REGEXP_REPLACE(u.phone, '[^0-9]', '', 'g') LIKE '%' || $2 || '%'))
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $3 OFFSET $4`,
      [search, digits, PAGE_SIZE + 1, page * PAGE_SIZE]
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE ${SHOW.budget})::int AS budget,
              COUNT(*) FILTER (WHERE ${SHOW.design})::int AS design ${FROM}`
    ),
  ]);
  return {
    payments: list.rows.slice(0, PAGE_SIZE),
    more: list.rows.length > PAGE_SIZE,
    counts: counts.rows[0],
  };
};

export const getPayment = async (id) => {
  const { rows } = await pool.query(
    `SELECT ${FIELDS}, dr.headline, dr.language, dr.phone AS design_phone, dr.sample, dr.notes
     ${FROM} AND p.id = $1`,
    [id]
  );
  if (!rows.length) return null;
  const payment = rows[0];

  const [form, files, campaigns, allocations] = await Promise.all([
    pool.query(
      `SELECT contact_number, gender, min_age, max_age, target_area, targeting_details
       FROM company_forms WHERE payment_id = $1 ORDER BY id DESC LIMIT 1`,
      [id]
    ),
    pool.query(
      "SELECT id, kind FROM design_request_files WHERE request_id = $1 ORDER BY id",
      [payment.design_id]
    ),
    pool.query(
      `SELECT meta_campaign_id AS id, campaign_name AS name, status, page_id, page_name
       FROM meta_campaigns
       WHERE COALESCE(owner_user_id, user_id) = $1
       ORDER BY (UPPER(status) = 'ACTIVE') DESC, id DESC`,
      [payment.user_id]
    ),
    pool.query(
      `SELECT a.platform, a.allocated_amount AS amount, a.remarks, a.meta_campaign_id AS campaign_id,
              c.campaign_name AS campaign
       FROM payment_platform_allocations a
       LEFT JOIN meta_campaigns c ON c.meta_campaign_id = a.meta_campaign_id
       WHERE a.payment_id = $1 ORDER BY a.id`,
      [id]
    ),
  ]);
  return {
    ...payment,
    form: form.rows[0] ?? null,
    files: files.rows,
    campaigns: campaigns.rows,
    allocations: allocations.rows,
  };
};

export const setDesignDone = async (designId, done) => {
  const { rowCount } = await pool.query(
    `UPDATE design_requests SET done_at = CASE WHEN $2 THEN now() END
     WHERE id = $1 AND made_by = 'designer' AND razorpay_order_id IS NOT NULL`,
    [designId, done]
  );
  return rowCount === 1;
};
