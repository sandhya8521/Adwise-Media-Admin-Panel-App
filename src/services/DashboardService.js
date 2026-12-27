import pool from "../config/db.js";
import { campaignBudget } from "../utils/adBudget.js";
import { campaignInBusiness, rowInBusiness } from "../utils/businessScope.js";

export const getDashboardOverviewData = async (
  userId,
  business
) => {

  const result = await pool.query(
    `
    SELECT

      COUNT(DISTINCT mc.meta_campaign_id)
      AS campaigns,

      COALESCE(
        SUM(mci.impressions),
        0
      ) AS ad_views,

      COALESCE(
        SUM(mci.clicks),
        0
      ) AS ad_clicks,

      COALESCE((
        -- The budget set in the admin panel, not what the customer paid.
        SELECT SUM(ppa.allocated_amount)
        FROM payment_platform_allocations ppa
        LEFT JOIN payments p ON p.id = ppa.payment_id
        WHERE ppa.user_id = $1
          AND ${rowInBusiness("p", "$2", "$3")}
      ), 0) AS ad_spend
    FROM meta_campaigns mc

    LEFT JOIN LATERAL (
      SELECT *
      FROM meta_campaign_insights i
      WHERE i.meta_campaign_id =
      mc.meta_campaign_id
      ORDER BY report_date DESC
      LIMIT 1
    ) mci ON true

    WHERE
      mc.owner_user_id = $1
      AND ${campaignInBusiness("mc", "$2", "$3")}
    `,
    [userId, business.id, business.defaultId]
  );

  const row = result.rows[0];

  return {
    campaigns:
      Number(row.campaigns || 0),

    campaignsChange: 0,

    adViews:
      Number(row.ad_views || 0),

    adViewsChange: 0,

    adClicks:
      Number(row.ad_clicks || 0),

    adClicksChange: 0,

    adSpend:
      Number(row.ad_spend || 0),

    adSpendChange: 0,
  };
};


// PlatformSpendData function

export const getPlatformSpendData = async (
  userId,
  business
) => {
  // Customers see the admin-allocated budget per platform, not Meta's
  // actual billed spend — sourced from payment_platform_allocations
  // (set via the admin budget-allocation flow), not meta_platform_breakdowns.
  const result = await pool.query(
    `
    SELECT
      platform,
      COALESCE(
        SUM(allocated_amount),
        0
      ) AS spend

    FROM payment_platform_allocations ppa

    LEFT JOIN payments p ON p.id = ppa.payment_id

    WHERE ppa.user_id = $1
      AND ${rowInBusiness("p", "$2", "$3")}

    GROUP BY platform

    ORDER BY spend DESC
    `,
    [userId, business.id, business.defaultId]
  );

  return result.rows.map((row) => ({
    name: row.platform,
    value: Number(row.spend || 0),
  }));
};

// Top Campagin function

export const getTopCampaignsData = async (
  userId,
  business
) => {
  const result = await pool.query(
    `
    SELECT
      mc.meta_campaign_id,
      mc.campaign_name,
      mc.status,
      mc.start_time,
      mc.stop_time,

      COALESCE(
        mci.impressions,
        0
      ) AS impressions,

      COALESCE(
        mci.clicks,
        0
      ) AS clicks,

      COALESCE(
        mci.conversions,
        0
      ) AS conversions,

      ${campaignBudget("mc")} AS budget,

  COALESCE((
  SELECT ARRAY_AGG(DISTINCT mpb.platform ORDER BY mpb.platform)
  FROM meta_platform_breakdowns mpb
  WHERE mpb.meta_campaign_id = mc.meta_campaign_id
), ARRAY['meta']) AS platforms

    FROM meta_campaigns mc

    LEFT JOIN LATERAL (
      SELECT *
      FROM meta_campaign_insights i
      WHERE i.meta_campaign_id =
      mc.meta_campaign_id
      ORDER BY report_date DESC
      LIMIT 1
    ) mci ON true

    WHERE mc.owner_user_id = $1
      AND ${campaignInBusiness("mc", "$2", "$3")}

    ORDER BY impressions DESC

    LIMIT 20
    `,
    [userId, business.id, business.defaultId]
  );

  return result.rows.map(
    (campaign, index) => {

      const now = new Date();

// IMPORTANT: safe parsing
const start = campaign.start_time ? new Date(campaign.start_time) : null;
const end = campaign.stop_time ? new Date(campaign.stop_time) : null;

let displayStatus = "INACTIVE"; // default fallback

// 1. If paused in Meta → always paused
if (campaign.status === "PAUSED") {
  displayStatus = "PAUSED";
}

// 2. Active + timeline check
else if (campaign.status === "ACTIVE") {
  if (start && now < start) {
    displayStatus = "INACTIVE"; // not started yet
  } 
  else if (end && now > end) {
    displayStatus = "FINISHED"; // campaign ended
  } 
  else {
    displayStatus = "ACTIVE"; // running now
  }
}

// fallback safety
else {
  displayStatus = "INACTIVE";
}

return {
      
      
      id:
        campaign.meta_campaign_id,

      name:
        campaign.campaign_name,

      image: null,

      status: displayStatus,

      impressions:
        Number(
          campaign.impressions || 0
        ),

      clicks:
        Number(
          campaign.clicks || 0
        ),

      conversions:
        Number(
          campaign.conversions || 0
        ),

      budget:
        Number(
          campaign.budget || 0,
          
        ),
        cpc: Number(campaign.budget || 0),

      duration:
        campaign.start_time &&
        campaign.stop_time
          ? `${new Date(
              campaign.start_time
            ).toLocaleDateString()} - ${new Date(
              campaign.stop_time
            ).toLocaleDateString()}`
          : "N/A",

      adViews:
        Number(
          campaign.impressions || 0
        ),

       platform: Array.isArray(campaign.platforms)
  ? campaign.platforms.join(",")
  : String(campaign.platforms || "meta").toLowerCase()
}
    })
  
};


// Campaign Performance graph 

export const getCampaignPerformanceData = async (userId, business) => {

  const result = await pool.query(
    `
    SELECT
      report_date,

      COALESCE(
        SUM(
          CASE
            WHEN LOWER(platform) = 'facebook'
            THEN impressions
            ELSE 0
          END
        ),
        0
      ) AS facebook,

      COALESCE(
        SUM(
          CASE
            WHEN LOWER(platform) = 'google'
            THEN impressions
            ELSE 0
          END
        ),
        0
      ) AS google,

      COALESCE(
        SUM(
          CASE
            WHEN LOWER(platform) = 'instagram'
            THEN impressions
            ELSE 0
          END
        ),
        0
      ) AS instagram

    FROM meta_platform_breakdowns mpb

    LEFT JOIN meta_campaigns mc
      ON mc.meta_campaign_id = mpb.meta_campaign_id

    WHERE
      mpb.user_id = $1
      AND ${campaignInBusiness("mc", "$2", "$3")}

    GROUP BY report_date

    ORDER BY report_date ASC

    LIMIT 365
    `,
    [userId, business.id, business.defaultId]
  );

  return result.rows.map((row) => ({
    date: row.report_date,
    facebook: Number(row.facebook || 0),
    google: Number(row.google || 0),
    instagram: Number(row.instagram || 0),
  }));
};



// =====================================================
// LEADS DATA
// Production Version
// =====================================================

export const getLeadsData = async (userId, business) => {
  try {
    if (!userId) {
      throw new Error("User id is required.");
    }

    const query = `
      SELECT
          ml.id,

          ml.meta_campaign_id,

          mc.campaign_name,

          mc.page_name,

          mc.status AS campaign_status,

          COALESCE(
              NULLIF(TRIM(ml.full_name), ''),
              'Unknown'
          ) AS full_name,

          COALESCE(
              NULLIF(TRIM(ml.phone), ''),
              '-'
          ) AS phone,

          ml.created_time,
          ml.raw_data,

          /* ==========================
             CRM DATA
          ========================== */

          COALESCE(
              lc.crm_status,
              'Pending'
          ) AS crm_status,

          COALESCE(
              lc.last_action,
              '-'
          ) AS last_action,

          lc.last_action_date,

          COALESCE(
              lc.notes,
              ''
          ) AS notes

      FROM meta_leads ml

      LEFT JOIN meta_campaigns mc
             ON mc.meta_campaign_id = ml.meta_campaign_id

      LEFT JOIN lead_crm lc
             ON lc.lead_id = ml.id

      WHERE
          mc.owner_user_id = $1
          AND ${campaignInBusiness("mc", "$2", "$3")}

      ORDER BY
          ml.created_time DESC,
          ml.id DESC;
    `;

    const { rows } = await pool.query(query, [userId, business.id, business.defaultId]);

    // add new line of code 
    const buildLeadQuestions = (rawData) => {
  try {
    const data =
      typeof rawData === "string"
        ? JSON.parse(rawData)
        : rawData;

    if (!data?.field_data) {
      return [];
    }

    return data.field_data.map((field) => ({
      question: field.name,
      answer: field.values?.[0] || "",
    }));
  } catch {
    return [];
  }
};

    return rows.map((lead) => ({
      id: lead.id,

      // Campaign
      campaignId: lead.meta_campaign_id,
      campaignName: lead.campaign_name || "Unknown Campaign",
      pageName: lead.page_name || "",
      campaignStatus: lead.campaign_status || "ACTIVE",

      // Lead
      name: lead.full_name,
      number: lead.phone,
      createdTime: lead.created_time,

      // CRM
      status: lead.crm_status,
      lastAction: lead.last_action,
      lastActionDate: lead.last_action_date,
      notes: lead.notes,
      leadQuestions: buildLeadQuestions(lead.raw_data), // add new line 

      // Future CRM
      actions: [],
    }));
  } catch (error) {
    console.error("[GET_LEADS_DATA_ERROR]", {
      message: error.message,
      stack:
        process.env.NODE_ENV === "development"
          ? error.stack
          : undefined,
    });

    throw error;
  }
};
// =====================================================
// GET CAMPAIGN LEADS SUMMARY
// Production Version (Meta Campaign Architecture)
// =====================================================

export const getCampaignLeadsSummaryData = async (userId, business) => {
  try {
    if (!userId) {
      throw new Error("User id is required.");
    }

    const query = `
      SELECT
          mc.meta_campaign_id AS campaign_id,

          mc.campaign_name,

          mc.status AS campaign_status,

          COUNT(ml.id)::INT AS total_leads,

          COUNT(*) FILTER
          (
              WHERE ml.created_time::date = CURRENT_DATE
          )::INT AS new_leads

      FROM meta_campaigns mc

      LEFT JOIN meta_leads ml
             ON ml.meta_campaign_id = mc.meta_campaign_id

      WHERE
          mc.owner_user_id = $1
          AND ${campaignInBusiness("mc", "$2", "$3")}

      GROUP BY
          mc.meta_campaign_id,
          mc.campaign_name,
          mc.status,
          mc.created_time

      ORDER BY
          MAX(ml.created_time) DESC NULLS LAST,
          mc.created_time DESC,
          mc.campaign_name ASC;
    `;

    const { rows } = await pool.query(query, [userId, business.id, business.defaultId]);

    return rows.map((row) => ({
      campaignId: row.campaign_id,
      campaignName: row.campaign_name,
      totalLeads: Number(row.total_leads),
      newLeads: Number(row.new_leads),
      status: row.campaign_status,
    }));
  } catch (error) {
    console.error("[GET_CAMPAIGN_LEADS_SUMMARY_ERROR]", {
      message: error.message,
      stack:
        process.env.NODE_ENV === "development"
          ? error.stack
          : undefined,
    });

    throw error;
  }
};


// =====================================================
// UPDATE LEAD CRM
// =====================================================

export const updateLeadData = async ({
  leadId,
  status = null,
  notes = null,
  userId,
}) => {
  try {
    if (!leadId) {
      throw new Error("Lead id is required.");
    }

    if (!userId) {
      throw new Error("User id is required.");
    }

    // Decide action automatically
    let lastAction = null;

    if (notes !== null) {
      lastAction = "Note Added";
    } else if (status !== null) {
      lastAction = "Status Changed";
    }

    const query = `
  INSERT INTO lead_crm
  (
      lead_id,
      owner_user_id,
      crm_status,
      last_action,
      last_action_date,
      notes,
      updated_by,
      created_at,
      updated_at
  )
  VALUES
  (
      $1,
      $2,
      COALESCE($3, 'Pending'),
      $4,
      NOW(),
      COALESCE($5, ''),
      $6,
      NOW(),
      NOW()
  )

  ON CONFLICT (lead_id)

  DO UPDATE SET

      owner_user_id = EXCLUDED.owner_user_id,

      crm_status = COALESCE(
          EXCLUDED.crm_status,
          lead_crm.crm_status
      ),

      notes = CASE
          WHEN EXCLUDED.notes IS NULL
          THEN lead_crm.notes
          ELSE EXCLUDED.notes
      END,

      last_action = EXCLUDED.last_action,

      last_action_date = NOW(),

      updated_by = EXCLUDED.updated_by,

      updated_at = NOW()

  RETURNING
      id,
      lead_id,
      owner_user_id,
      crm_status,
      last_action,
      last_action_date,
      notes,
      updated_by,
      updated_at;
`;
    const values = [
      leadId,
      userId, 
      status,
      lastAction,
      notes,
      userId,
    ];

    const { rows } = await pool.query(query, values);
    const lead = rows[0];

// =====================================
// CREATE LEAD ACTIVITY
// =====================================

if (notes !== null) {
  await createLeadActivity({
    leadId,
    ownerUserId: userId,
    activityType: "NOTE_ADDED",
    title: "Note Added",
    description: notes,
    createdBy: userId,
  });
}

else if (status !== null) {
  await createLeadActivity({
    leadId,
    ownerUserId: userId,
    activityType: "STATUS_CHANGED",
    title: "Status Changed",
    description: status,
    createdBy: userId,
  });
}

return lead;

    
  } catch (error) {
    console.error("[UPDATE_LEAD_DATA_ERROR]", {
      message: error.message,
      stack:
        process.env.NODE_ENV === "development"
          ? error.stack
          : undefined,
    });

    throw error;
  }
};


// =====================================================
// CREATE LEAD ACTIVITY
// =====================================================

export const createLeadActivity = async ({
  leadId,
  ownerUserId,
  activityType,
  title,
  description = null,
  createdBy,
}) => {
  try {
    if (!leadId) {
      throw new Error("Lead id is required.");
    }

    if (!ownerUserId) {
      throw new Error("Owner user id is required.");
    }

    if (!activityType) {
      throw new Error("Activity type is required.");
    }

    if (!title) {
      throw new Error("Title is required.");
    }

    if (!createdBy) {
      throw new Error("Created by is required.");
    }

    const campaignResult = await pool.query(
  `
    SELECT
        mc.id AS campaign_id
    FROM meta_leads ml
    INNER JOIN meta_campaigns mc
        ON mc.meta_campaign_id = ml.meta_campaign_id
    WHERE ml.id = $1
    LIMIT 1;
  `,
  [leadId]
);

const campaignId =
  campaignResult.rows[0]?.campaign_id || null;

    const query = `
      INSERT INTO lead_activity
      (
          lead_id,
          campaign_id,
          owner_user_id,
          activity_type,
          title,
          description,
          created_by
      )
      VALUES
      (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7
      )
      RETURNING
          id,
          lead_id,
          owner_user_id,
          activity_type,
          title,
          description,
          created_by,
          created_at;
    `;

    const values = [
      leadId,
      campaignId,
      ownerUserId,
      activityType,
      title,
      description,
      createdBy,
    ];

    const { rows } = await pool.query(query, values);

    return rows[0];
  } catch (error) {
    console.error("[CREATE_LEAD_ACTIVITY_ERROR]", {
      message: error.message,
      stack:
        process.env.NODE_ENV === "development"
          ? error.stack
          : undefined,
    });

    throw error;
  }
};

// =====================================================
// GET LEAD ACTIVITIES
// =====================================================

export const getLeadActivities = async ({
  leadId,
  ownerUserId,
}) => {
  try {
    if (!leadId) {
      throw new Error("Lead id is required.");
    }

    if (!ownerUserId) {
      throw new Error("Owner user id is required.");
    }

    const query = `
      SELECT
          id,
          lead_id,
          activity_type,
          title,
          description,
          created_at
      FROM lead_activity
      WHERE
          lead_id = $1
      AND
          owner_user_id = $2
      ORDER BY
          created_at DESC;
    `;

    const { rows } = await pool.query(query, [
      leadId,
      ownerUserId,
    ]);

    return rows;
  } catch (error) {
    console.error("[GET_LEAD_ACTIVITIES_ERROR]", {
      message: error.message,
      stack:
        process.env.NODE_ENV === "development"
          ? error.stack
          : undefined,
    });

    throw error;
  }
};