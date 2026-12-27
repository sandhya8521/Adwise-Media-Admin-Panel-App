import pool from "../../config/db.js";
import { PAGE_SIZE } from "./service.js";

const PAID = "SELECT SUM(p.amount) FROM payments p WHERE p.user_id = u.id AND p.status = 'paid'";

/** Accounts are created by the first login, so every user has logged in once. */
export const listUsers = async ({ q, page }) => {
  const search = q.replace(/[\\%_]/g, "\\$&");
  const digits = q.replace(/\D/g, "").slice(-10);
  const [list, counts] = await Promise.all([
    pool.query(
      `SELECT u.id, u.name, u.phone, u.business_name AS business, u.created_at, u.last_login_at,
              COALESCE((${PAID}), 0)::float AS paid
       FROM users u
       WHERE $1 = '' OR u.name ILIKE '%' || $1 || '%'
          OR EXISTS (SELECT 1 FROM businesses b WHERE b.user_id = u.id AND b.name ILIKE '%' || $1 || '%')
          OR ($2 <> '' AND REGEXP_REPLACE(u.phone, '[^0-9]', '', 'g') LIKE '%' || $2 || '%')
       ORDER BY GREATEST(u.created_at, u.last_login_at) DESC, u.id DESC
       LIMIT $3 OFFSET $4`,
      [search, digits, PAGE_SIZE + 1, page * PAGE_SIZE]
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new_week,
              COUNT(*) FILTER (WHERE GREATEST(created_at, last_login_at) > now() - interval '7 days')::int
                AS login_week,
              (SELECT COUNT(DISTINCT user_id)::int FROM payments WHERE status = 'paid') AS paying
       FROM users`
    ),
  ]);
  return {
    users: list.rows.slice(0, PAGE_SIZE),
    more: list.rows.length > PAGE_SIZE,
    counts: counts.rows[0],
  };
};

export const getUser = async (id) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.phone, u.email, u.created_at, u.last_login_at,
            COALESCE((${PAID}), 0)::float AS paid,
            (SELECT COUNT(*)::int FROM meta_campaigns c
             WHERE COALESCE(c.owner_user_id, c.user_id) = u.id) AS campaigns
     FROM users u WHERE u.id = $1`,
    [id]
  );
  if (!rows.length) return null;
  const [businesses, pages, payments] = await Promise.all([
    pool.query(
      `SELECT name, category, phone, address, gst_number FROM businesses
       WHERE user_id = $1 ORDER BY is_default DESC, id`,
      [id]
    ),
    pool.query(
      `SELECT fp.page_name AS name FROM facebook_pages fp
       INNER JOIN facebook_accounts fa ON fa.id = fp.fb_account_id
       WHERE fa.user_id = $1 AND fp.is_active ORDER BY fp.page_name`,
      [id]
    ),
    pool.query(
      `SELECT p.id, p.amount, p.created_at AS paid_at, pl.title AS plan,
              COALESCE(pp.title, p.package_key) AS package
       FROM payments p
       LEFT JOIN plans pl ON pl.plan_key = p.plan_key
       LEFT JOIN plan_packages pp ON pp.package_key = p.package_key
       WHERE p.user_id = $1 AND p.status = 'paid'
       ORDER BY p.created_at DESC, p.id DESC LIMIT 50`,
      [id]
    ),
  ]);
  return { ...rows[0], businesses: businesses.rows, pages: pages.rows, payments: payments.rows };
};
