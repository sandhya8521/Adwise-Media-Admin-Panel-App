import pool from "../../config/db.js";
import { getDesignCharge } from "../../services/PlanService.js";

const PLATFORMS = ["facebook", "instagram", "whatsapp"];
const MAX_PRICE = 1_000_000;

/** A problem the admin can fix; the message is shown to them. */
export class InputError extends Error {}

const need = (ok, message) => {
  if (!ok) throw new InputError(message);
};
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const rupees = (value) => Number.isInteger(value) && value >= 0 && value <= MAX_PRICE;

export const listPlans = async () => {
  const [plans, packages, designCharge] = await Promise.all([
    pool.query(
      `SELECT plan_key, title, description, highlight, platforms, popular, active
       FROM plans ORDER BY created_at, plan_key`
    ),
    pool.query(
      `SELECT pp.package_key, pp.plan_key, pp.title, pp.price::float AS price, pp.type, pp.features,
              pp.active,
              (SELECT COUNT(*)::int FROM payments p
               WHERE p.package_key = pp.package_key AND p.status = 'paid') AS sold
       FROM plan_packages pp
       ORDER BY pp.type = 'custom', pp.price, pp.package_key`
    ),
    getDesignCharge(),
  ]);
  return {
    design_charge: designCharge,
    plans: plans.rows.map((plan) => ({
      ...plan,
      packages: packages.rows.filter((p) => p.plan_key === plan.plan_key),
    })),
  };
};

const inTransaction = async (action) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

/** A key that is not taken yet, made from the title. Keys never change later. */
const newKey = async (client, table, column, title) => {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "plan";
  for (let n = 1; ; n++) {
    const key = n === 1 ? base : `${base}_${n}`;
    const { rowCount } = await client.query(`SELECT 1 FROM ${table} WHERE ${column} = $1`, [key]);
    if (!rowCount) return key;
  }
};

/** Creates the plan when `key` is null. Returns its key, or null if not found. */
export const savePlan = async (key, input) => {
  const title = text(input?.title, 60);
  const platforms = PLATFORMS.filter((p) => input?.platforms?.includes?.(p));
  need(title, "Enter the plan name.");
  need(platforms.length, "Choose at least one platform.");
  const values = [
    title,
    text(input.description, 300),
    text(input.highlight, 80),
    JSON.stringify(platforms),
    input.popular === true,
    input.active !== false,
  ];

  return inTransaction(async (client) => {
    if (key === null) {
      key = await newKey(client, "plans", "plan_key", title);
      await client.query(
        `INSERT INTO plans (plan_key, title, description, highlight, platforms, popular, active,
                            type, currency, button_text)
         VALUES ($7, $1, $2, $3, $4::jsonb, $5, $6, $7, 'INR', 'View Packages')`,
        [...values, key]
      );
    } else {
      const { rowCount } = await client.query(
        `UPDATE plans SET title = $1, description = $2, highlight = $3, platforms = $4::jsonb,
                          popular = $5, active = $6
         WHERE plan_key = $7`,
        [...values, key]
      );
      if (!rowCount) return null;
    }
    // The app shows one plan as the most popular.
    if (input.popular === true) {
      await client.query("UPDATE plans SET popular = false WHERE plan_key <> $1 AND popular", [key]);
    }
    return key;
  });
};

const packageValues = (input, isCustom) => {
  const title = text(input?.title, 40);
  const price = input?.price;
  const oldPrice = input?.original_price ?? null;
  need(title, "Enter the package name.");
  need(rupees(price) && price > 0, `Enter a price from ₹1 to ₹${MAX_PRICE}, without paise.`);
  need(
    !isCustom || (price >= 1000 && price % 500 === 0),
    "The custom package starts at ₹1000 and goes in steps of ₹500."
  );
  need(oldPrice === null || (rupees(oldPrice) && oldPrice > price), "The old price must be higher than the price.");

  const saving = oldPrice === null ? null : `₹${(oldPrice - price).toLocaleString("en-IN")}`;
  return {
    title,
    price,
    active: input.active !== false,
    // Texts with amounts are made from the prices, so they can never be wrong.
    features: {
      original_price: oldPrice,
      discount_text: saving && `${saving} OFF`,
      savings_banner_text: saving && `You save ${saving} with the ${title} plan.`,
      estimated_leads: text(input.estimated_leads, 30) || null,
      estimated_views: text(input.estimated_views, 30) || null,
      badge: text(input.badge, 20) || null,
      is_recommended: input.is_recommended === true,
    },
  };
};

const onlyRecommended = (client, planKey, packageKey) =>
  client.query(
    `UPDATE plan_packages SET features = features || '{"is_recommended": false}'
     WHERE plan_key = $1 AND package_key <> $2 AND features->>'is_recommended' = 'true'`,
    [planKey, packageKey]
  );

export const addPackage = async (planKey, input) =>
  inTransaction(async (client) => {
    const plan = await client.query("SELECT platforms FROM plans WHERE plan_key = $1", [planKey]);
    if (!plan.rows.length) return null;
    const v = packageValues(input, false);
    const key = await newKey(client, "plan_packages", "package_key", `${planKey} ${v.title}`);
    await client.query(
      `INSERT INTO plan_packages (package_key, plan_key, title, price, active, features, platforms,
                                  currency, type)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, 'INR', 'duration')`,
      [key, planKey, v.title, v.price, v.active, JSON.stringify(v.features), JSON.stringify(plan.rows[0].platforms)]
    );
    if (v.features.is_recommended) await onlyRecommended(client, planKey, key);
    return key;
  });

export const savePackage = async (key, input) =>
  inTransaction(async (client) => {
    const { rows } = await client.query(
      "SELECT plan_key, type FROM plan_packages WHERE package_key = $1 FOR UPDATE",
      [key]
    );
    if (!rows.length) return null;
    const v = packageValues(input, rows[0].type === "custom");
    await client.query(
      `UPDATE plan_packages
       SET title = $2, price = $3, active = $4, features = COALESCE(features, '{}') || $5::jsonb
       WHERE package_key = $1`,
      [key, v.title, v.price, v.active, JSON.stringify(v.features)]
    );
    if (v.features.is_recommended) await onlyRecommended(client, rows[0].plan_key, key);
    return key;
  });

export const saveDesignCharge = async (value) => {
  need(rupees(value) && value <= 100_000, "Enter the design charge in whole rupees. Use 0 for free.");
  await pool.query(
    `INSERT INTO app_settings (key, value) VALUES ('design_charge', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [value]
  );
};
