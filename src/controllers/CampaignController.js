import pool from "../config/db.js";
import { campaignBudget, campaignBudgets } from "../utils/adBudget.js";
import { campaignInBusiness } from "../utils/businessScope.js";
import { syncMetaCampaigns } from "../services/MetaCampaignService.js";
//import { syncCampaignInsights } from "../services/MetaInsightsService.js";

/*
==================================================
GET CAMPAIGNS
==================================================
*/

export const getCampaigns = async (req, res) => {
  try {
    const userId = req.userId;

    const result = await pool.query(
      `
      SELECT
        mc.id,
        mc.meta_campaign_id,
        mc.campaign_name,
        mc.objective,
        mc.status,
        mc.page_id,
        mc.page_name,

        mci.impressions,
        mci.clicks,
        mci.reach,
        mci.leads,
        mci.conversions,
        ${campaignBudget("mc")} AS spend,
        ${campaignBudget("mc")} AS budget,
        mci.ctr,

        mc.start_time,
        mc.stop_time

      FROM meta_campaigns mc

      LEFT JOIN LATERAL (
        SELECT *
        FROM meta_campaign_insights i
        WHERE i.meta_campaign_id = mc.meta_campaign_id
        ORDER BY i.report_date DESC
        LIMIT 1
      ) mci ON true

      WHERE mc.owner_user_id = $1
        AND ${campaignInBusiness("mc", "$2", "$3")}

      ORDER BY mc.updated_time DESC NULLS LAST
      `,
      [userId, req.business.id, req.business.defaultId]
    );

    return res.status(200).json({
      success: true,
      campaigns: result.rows,
    });
  } catch (error) {
    console.error(
      "GET CAMPAIGNS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch campaigns",
    });
  }
};

/*
==================================================
MANUAL CAMPAIGN SYNC
==================================================
*/

export const syncCampaigns = async (
  req,
  res
) => {
  try {
    const userId = req.userId;

    /*
====================================
GET FACEBOOK ACCESS TOKEN
====================================
*/

const tokenResult = await pool.query(
  `
  SELECT user_access_token
  FROM facebook_accounts
  WHERE user_id = $1
  LIMIT 1
  `,
  [userId]
);

if (tokenResult.rowCount === 0) {
  return res.status(404).json({
    success: false,
    message:
      "Facebook account not connected",
  });
}

/*
====================================
SYNC CAMPAIGNS
====================================
*/

await syncMetaCampaigns({
  userId,
  accessToken:
    tokenResult.rows[0]
      .user_access_token,
});

return res.status(200).json({
  success: true,
  message:
    "Campaign sync completed successfully",
});

    
  } catch (error) {
    console.error(
      "SYNC CAMPAIGNS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to sync campaigns",
    });
  }
};

/*
==================================================
CAMPAIGN DASHBOARD SUMMARY
==================================================
*/

export const getCampaignSummary = async (
  req,
  res
) => {
  try {
    const userId = req.userId;

    const result = await pool.query(
      `
      SELECT

      COUNT(DISTINCT mc.meta_campaign_id)
      AS total_campaigns,

      COALESCE(
        SUM(mci.impressions),
        0
      ) AS impressions,

      COALESCE(
        SUM(mci.clicks),
        0
      ) AS clicks,

      COALESCE(
        SUM(mci.leads),
        0
      ) AS leads,

      COALESCE(
        SUM(mci.conversions),
        0
      ) AS conversions,

      COALESCE(
        SUM(${campaignBudget("mc")}),
        0
      ) AS spend

      FROM meta_campaigns mc

      LEFT JOIN LATERAL (
  SELECT *
  FROM meta_campaign_insights i
  WHERE i.meta_campaign_id =
  mc.meta_campaign_id
  ORDER BY i.report_date DESC
  LIMIT 1
) mci ON true

      WHERE mc.owner_user_id = $1
        AND ${campaignInBusiness("mc", "$2", "$3")}
      `,
      [userId, req.business.id, req.business.defaultId]
    );

    return res.status(200).json({
      success: true,
      summary: result.rows[0],
    });
  } catch (error) {
    console.error(
      "CAMPAIGN SUMMARY ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch campaign summary",
    });
  }
};

/*
==================================================
AGE + GENDER BREAKDOWN
==================================================
*/

export const getAudienceBreakdown =
  async (req, res) => {
    try {
      const userId = req.userId;
      const { campaignId } = req.query;

      const result = await pool.query(
        `
        SELECT
          age_range,
          gender,
          SUM(impressions) AS impressions,
          SUM(clicks) AS clicks

        FROM meta_audience_breakdowns br

        WHERE br.user_id = $1
          AND ($2::text IS NULL OR br.meta_campaign_id = $2)
          AND EXISTS (
            SELECT 1 FROM meta_campaigns mc
            WHERE mc.meta_campaign_id = br.meta_campaign_id
              AND ${campaignInBusiness("mc", "$3", "$4")}
          )

        GROUP BY age_range, gender

        ORDER BY age_range
        `,
        [userId, campaignId || null, req.business.id, req.business.defaultId]
      );

      return res.status(200).json({
        success: true,
        audience: result.rows,
      });
    } catch (error) {
      console.error(
        "AUDIENCE BREAKDOWN ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch audience breakdown",
      });
    }
  };

/*
==================================================
TOP STATES
==================================================
*/

export const getTopStates = async (
  req,
  res
) => {
  try {
    const userId = req.userId;
    const { campaignId } = req.query;

    const result = await pool.query(
      `
      SELECT

      region,

      SUM(impressions)
      AS impressions,

      SUM(clicks)
      AS clicks,

      ROUND(
        (
          SUM(clicks)::numeric /
          NULLIF(
            SUM(impressions),
            0
          )
        ) * 100,
        2
      ) AS ctr

      FROM meta_region_breakdowns br

      WHERE br.user_id = $1
        AND ($2::text IS NULL OR br.meta_campaign_id = $2)
          AND EXISTS (
            SELECT 1 FROM meta_campaigns mc
            WHERE mc.meta_campaign_id = br.meta_campaign_id
              AND ${campaignInBusiness("mc", "$3", "$4")}
          )

      GROUP BY region

      ORDER BY ctr DESC

      LIMIT 20
      `,
      [userId, campaignId || null, req.business.id, req.business.defaultId]
    );

    return res.status(200).json({
      success: true,
      states: result.rows,
    });
  } catch (error) {
    console.error(
      "TOP STATES ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch top states",
    });
  }
};

/*
==================================================
PLATFORM BREAKDOWN
==================================================
*/

export const getPlatformBreakdown =
  async (req, res) => {
    try {
      const userId = req.userId;
      const { campaignId } = req.query;

      const result = await pool.query(
        `
        SELECT

        platform,

        SUM(impressions)
        AS impressions,

        SUM(clicks)
        AS clicks,

        -- Real Meta spend isn't shown to customers here (budget is
        -- allocated per-campaign, not per Meta publisher-platform, so
        -- there's no admin-set equivalent to show at this breakdown).
        0 AS spend,

        SUM(reach)
        AS reach

        FROM meta_platform_breakdowns br

        WHERE br.user_id = $1
          AND ($2::text IS NULL OR br.meta_campaign_id = $2)
          AND EXISTS (
            SELECT 1 FROM meta_campaigns mc
            WHERE mc.meta_campaign_id = br.meta_campaign_id
              AND ${campaignInBusiness("mc", "$3", "$4")}
          )

        GROUP BY platform

        ORDER BY impressions DESC
        `,
        [userId, campaignId || null, req.business.id, req.business.defaultId]
      );

      return res.status(200).json({
        success: true,
        platforms: result.rows,
      });
    } catch (error) {
      console.error(
        "PLATFORM BREAKDOWN ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch platform breakdown",
      });
    }
  };


  /*
==================================================
SINGLE CAMPAIGN DETAILS
==================================================
*/

export const getCampaignDetails =
  async (req, res) => {
    try {
      const userId = req.userId;
      const { campaignId } = req.params;

      const result = await pool.query(
        `
        SELECT
          mc.*,

          mci.impressions,
          mci.reach,
          mci.clicks,
          mci.leads,
          mci.conversions,
          ${campaignBudget("mc")} AS spend,
          ${campaignBudget("mc")} AS budget,
          ${campaignBudgets("mc")} AS budgets,
          mci.cpc,
          mci.ctr,
          mci.frequency
          

        FROM meta_campaigns mc

        LEFT JOIN LATERAL (
          SELECT *
          FROM meta_campaign_insights
          WHERE meta_campaign_id =
          mc.meta_campaign_id
          ORDER BY report_date DESC
          LIMIT 1
        ) mci ON true

        WHERE
          mc.owner_user_id = $1
          AND mc.meta_campaign_id = $2
          AND ${campaignInBusiness("mc", "$3", "$4")}

        LIMIT 1
        `,
        [
          userId,
          campaignId,
          req.business.id,
          req.business.defaultId,
        ]
      );

      if (result.rowCount === 0) {
        return res.status(404).json({
          success: false,
          message:
            "Campaign not found",
        });
      }

      const campaign = result.rows[0];

      return res.status(200).json({
        success: true,
        campaign,
      });
    } catch (error) {
      console.error(
        "GET CAMPAIGN DETAILS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch campaign details",
      });
    }
  };