/**
 * SQL for the ad budget set in the admin panel for campaign `alias`. Customers
 * see this amount, not what they paid and not what Meta really billed.
 */
export const campaignBudget = (alias) => `COALESCE((
          SELECT SUM(a.allocated_amount)
          FROM payment_platform_allocations a
          WHERE a.meta_campaign_id = ${alias}.meta_campaign_id
            AND a.user_id = ${alias}.owner_user_id
        ), 0)::float`;

/** SQL for how that budget is divided: [{ platform, amount }], largest first. */
export const campaignBudgets = (alias) => `COALESCE((
          SELECT json_agg(b ORDER BY b.amount DESC, b.platform)
          FROM (
            SELECT LOWER(a.platform) AS platform, SUM(a.allocated_amount)::float AS amount
            FROM payment_platform_allocations a
            WHERE a.meta_campaign_id = ${alias}.meta_campaign_id
              AND a.user_id = ${alias}.owner_user_id
            GROUP BY LOWER(a.platform)
          ) b
        ), '[]'::json)`;
