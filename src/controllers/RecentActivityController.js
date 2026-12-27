import pool from "../config/db.js";
import { campaignInBusiness, rowInBusiness } from "../utils/businessScope.js";


const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

const getRecentActivities = async (req, res) => {
  try {
    // =====================================================
    // AUTH VALIDATION
    // =====================================================

    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized access",
      });
    }

    const userId = req.user.id;

    // =====================================================
    // PAGINATION
    // =====================================================

    let limit = parseInt(req.query.limit, 10) || DEFAULT_LIMIT;

    if (limit > MAX_LIMIT) {
      limit = MAX_LIMIT;
    }

    if (limit <= 0) {
      limit = DEFAULT_LIMIT;
    }

    // =====================================================
    // FETCH RECENT ACTIVITIES
    // =====================================================

    // Nothing writes to dashboard_recent_activities automatically, so the feed
    // is built from the tables that record real events, plus any manual rows.
    // Ids are prefixed because they come from different tables.
    const query = `
      SELECT * FROM (
        SELECT
          'activity-' || dra.id AS id,
          dra.title,
          dra.subtitle,
          dra.activity_type AS type,
          dra.activity_category,
          dra.is_admin_action,
          dra.entity_id,
          dra.entity_type,
          dra.metadata,
          dra.created_at
        FROM dashboard_recent_activities dra
        WHERE dra.user_id = $1
          AND ${rowInBusiness("dra", "$3", "$4")}

        UNION ALL

        SELECT
          'lead-' || ml.id,
          'New lead received',
          CONCAT_WS(' via ',
            COALESCE(NULLIF(TRIM(ml.full_name), ''), 'Unknown'),
            mc.campaign_name),
          'LEADS',
          'leads',
          false,
          ml.id::text,
          'lead',
          '{}'::jsonb,
          COALESCE(ml.created_time, ml.synced_at, ml.updated_at)
        FROM meta_leads ml
        INNER JOIN meta_campaigns mc
          ON mc.meta_campaign_id = ml.meta_campaign_id
        WHERE mc.owner_user_id = $1
          AND ${campaignInBusiness("mc", "$3", "$4")}

        UNION ALL

        SELECT
          'lead-activity-' || la.id,
          la.title,
          CONCAT_WS(': ',
            COALESCE(NULLIF(TRIM(ml.full_name), ''), 'Unknown'),
            NULLIF(la.description, '')),
          la.activity_type,
          'leads',
          false,
          la.lead_id::text,
          'lead',
          '{}'::jsonb,
          la.created_at
        FROM lead_activity la
        INNER JOIN meta_leads ml ON ml.id = la.lead_id
        LEFT JOIN meta_campaigns mc
          ON mc.meta_campaign_id = ml.meta_campaign_id
        WHERE la.owner_user_id = $1
          AND ${campaignInBusiness("mc", "$3", "$4")}

        UNION ALL

        SELECT
          'payment-' || p.id,
          'Payment received',
          CONCAT_WS(' for ',
            CONCAT(COALESCE(p.currency, 'INR'), ' ', p.amount),
            COALESCE(pp.title, pl.title)),
          'PAYMENT',
          'billing',
          false,
          p.id::text,
          'payment',
          '{}'::jsonb,
          p.created_at
        FROM payments p
        LEFT JOIN plan_packages pp ON pp.package_key = p.package_key
        LEFT JOIN plans pl ON pl.plan_key = p.plan_key
        WHERE p.user_id = $1 AND p.status = 'paid'
          AND ${rowInBusiness("p", "$3", "$4")}
      ) feed
      ORDER BY created_at DESC
      LIMIT $2
    `;

    const values = [userId, limit, req.business.id, req.business.defaultId];

    const result = await pool.query(query, values);

    // =====================================================
    // SAFE RESPONSE
    // =====================================================

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      data: result.rows || [],
    });
  } catch (error) {
    // =====================================================
    // ERROR LOGGING
    // =====================================================

    console.error(
      "[GET_RECENT_ACTIVITIES_ERROR]",
      {
        message: error.message,
        stack: error.stack,
        userId: req?.user?.id || null,
      }
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch recent activities",
    });
  }
};

export {
  getRecentActivities,
};