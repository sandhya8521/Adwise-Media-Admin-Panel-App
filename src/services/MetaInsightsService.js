import pool from "../config/db.js";
import metaApi from "./MetaService.js";

/*
====================================================
SYNC CAMPAIGN INSIGHTS
====================================================
*/

export const syncCampaignInsights = async ({
  userId,
  campaignId,
  metaCampaignId,
  accessToken,
}) => {
  try {
    if (!accessToken) {
      throw new Error(
        `Access token missing for campaign ${metaCampaignId}`
      );
    }
    const response = await metaApi.get(
      `/${metaCampaignId}/insights`,
      {
        params: {
          access_token: accessToken,
          level: "campaign",
          date_preset: "maximum",
          fields: [
            "campaign_id",
            "campaign_name",
            "impressions",
            "reach",
            "clicks",
            "spend",
            "ctr",
            "cpc",
            "frequency",
            "actions"
          ].join(","),
        },
      }
    );

    const insights = response.data?.data || [];

    for (const item of insights) {
      const actions = item.actions || [];

      const leads =
        Number(
          actions.find(
            (a) =>
              a.action_type === "lead" ||
              a.action_type === "onsite_conversion.lead_grouped"
          )?.value || 0
        );

      const conversions =
        Number(
          actions.find(
            (a) =>
              a.action_type === "offsite_conversion.fb_pixel_lead"
          )?.value || leads
        );

      await pool.query(
        `
        INSERT INTO meta_campaign_insights
        (
          user_id,
          campaign_id,
          meta_campaign_id,
          report_date,
          impressions,
          reach,
          clicks,
          leads,
          spend,
          cpc,
          ctr,
          frequency,
          conversions,
          raw_data
        )
        VALUES
        (
          $1,$2,$3,CURRENT_DATE,
          $4,$5,$6,$7,$8,$9,
          $10,$11,$12,$13
        )

        ON CONFLICT
        (
          meta_campaign_id,
          report_date
        )

        DO UPDATE SET

          impressions = EXCLUDED.impressions,
          reach = EXCLUDED.reach,
          clicks = EXCLUDED.clicks,
          leads = EXCLUDED.leads,
          spend = EXCLUDED.spend,
          cpc = EXCLUDED.cpc,
          ctr = EXCLUDED.ctr,
          frequency = EXCLUDED.frequency,
          conversions = EXCLUDED.conversions,
          raw_data = EXCLUDED.raw_data,
          fetched_at = CURRENT_TIMESTAMP
        `,
        [
          userId,
          campaignId,
          metaCampaignId,
          Number(item.impressions || 0),
          Number(item.reach || 0),
          Number(item.clicks || 0),
          leads,
          Number(item.spend || 0),
          Number(item.cpc || 0),
          Number(item.ctr || 0),
          Number(item.frequency || 0),
          conversions,
          item,
        ]
      );
    }
  } catch (error) {
    console.error(
      `INSIGHTS SYNC FAILED (${metaCampaignId})`,
      error.response?.data || error.message
    );

    throw error;
  }
};

/*
====================================================
AGE + GENDER BREAKDOWN
====================================================
*/

export const syncAudienceBreakdowns = async ({
  userId,
  campaignId,
  metaCampaignId,
  accessToken,
}) => {
  try {
    if (!accessToken) {
      throw new Error(
        `Access token missing for campaign ${metaCampaignId}`
      );
    }
    const response = await metaApi.get(
      `/${metaCampaignId}/insights`,
      {
        params: {
          access_token: accessToken,
          breakdowns: "age,gender",
          fields: "impressions,reach,clicks,spend",
        },
      }
    );

    const rows = response.data?.data || [];

    await pool.query(
      `
      DELETE FROM meta_audience_breakdowns
      WHERE meta_campaign_id = $1
      `,
      [metaCampaignId]
    );

    for (const row of rows) {
      await pool.query(
        `
        INSERT INTO meta_audience_breakdowns
        (
          user_id,
          campaign_id,
          meta_campaign_id,
          report_date,
          age_range,
          gender,
          impressions,
          clicks,
          reach,
          spend,
          raw_data
        )
        VALUES
        (
          $1,$2,$3,CURRENT_DATE,
          $4,$5,$6,$7,$8,$9,$10
        )
        `,
        [
          userId,
          campaignId,
          metaCampaignId,
          row.age || "unknown",
          row.gender || "unknown",
          Number(row.impressions || 0),
          Number(row.clicks || 0),
          Number(row.reach || 0),
          Number(row.spend || 0),
          row,
        ]
      );
    }
  } catch (error) {
  console.error(
    `AUDIENCE BREAKDOWN FAILED (${metaCampaignId})`,
    error.response?.data || error.message
  );

  throw error;
}
};

/*
====================================================
STATE / REGION BREAKDOWN
====================================================
*/

export const syncRegionBreakdowns = async ({
  userId,
  campaignId,
  metaCampaignId,
  accessToken,
}) => {
  try {
    if (!accessToken) {
      throw new Error(
        `Access token missing for campaign ${metaCampaignId}`
      );
    }
    const response = await metaApi.get(
      `/${metaCampaignId}/insights`,
      {
        params: {
          access_token: accessToken,
          breakdowns: "region",
          fields: "impressions,reach,clicks,spend",
        },
      }
    );

    const rows = response.data?.data || [];

    await pool.query(
      `
      DELETE FROM meta_region_breakdowns
      WHERE meta_campaign_id = $1
      `,
      [metaCampaignId]
    );

    for (const row of rows) {
      await pool.query(
        `
        INSERT INTO meta_region_breakdowns
        (
          user_id,
          campaign_id,
          meta_campaign_id,
          report_date,
          region,
          impressions,
          clicks,
          reach,
          spend,
          raw_data
        )
        VALUES
        (
          $1,$2,$3,CURRENT_DATE,
          $4,$5,$6,$7,$8,$9
        )
        `,
        [
          userId,
          campaignId,
          metaCampaignId,
          row.region || "Unknown",
          Number(row.impressions || 0),
          Number(row.clicks || 0),
          Number(row.reach || 0),
          Number(row.spend || 0),
          row,
        ]
      );
    }
  } catch (error) {
  console.error(
    `REGION BREAKDOWN FAILED (${metaCampaignId})`,
    error.response?.data || error.message
  );

  throw error;
}
};

/*
====================================================
FACEBOOK / INSTAGRAM BREAKDOWN
====================================================
*/

export const syncPlatformBreakdowns = async ({
  userId,
  campaignId,
  metaCampaignId,
  accessToken,
}) => {
  try {
    if (!accessToken) {
      throw new Error(
        `Access token missing for campaign ${metaCampaignId}`
      );
    }
    const response = await metaApi.get(
      `/${metaCampaignId}/insights`,
      {
        params: {
          access_token: accessToken,
          breakdowns: "publisher_platform",
          fields: "impressions,reach,clicks,spend",
        },
      }
    );

    const rows = response.data?.data || [];

    await pool.query(
      `
      DELETE FROM meta_platform_breakdowns
      WHERE meta_campaign_id = $1
      `,
      [metaCampaignId]
    );

    for (const row of rows) {
      await pool.query(
        `
        INSERT INTO meta_platform_breakdowns
        (
          user_id,
          campaign_id,
          meta_campaign_id,
          report_date,
          platform,
          impressions,
          clicks,
          reach,
          spend,
          raw_data
        )
        VALUES
        (
          $1,$2,$3,CURRENT_DATE,
          $4,$5,$6,$7,$8,$9
        )
        `,
        [
          userId,
          campaignId,
          metaCampaignId,
          row.publisher_platform || "unknown",
          Number(row.impressions || 0),
          Number(row.clicks || 0),
          Number(row.reach || 0),
          Number(row.spend || 0),
          row,
        ]
      );
    }
  } catch (error) {
  console.error(
    `PLATFORM BREAKDOWN FAILED (${metaCampaignId})`,
    error.response?.data || error.message
  );

  throw error;
}
};