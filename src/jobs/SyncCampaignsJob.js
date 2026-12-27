import pool from "../config/db.js";

import {
  syncMetaCampaigns,
} from "../services/MetaCampaignService.js";

import {
  syncCampaignInsights,
  syncAudienceBreakdowns,
  syncRegionBreakdowns,
  syncPlatformBreakdowns,
} from "../services/MetaInsightsService.js";

/*
==================================================
SYNC ALL ACTIVE FACEBOOK ACCOUNTS
==================================================
*/

export const runCampaignSyncJob = async () => {
  console.log(
    "===================================="
  );
  console.log(
    "META CAMPAIGN SYNC JOB STARTED"
  );

  try {
    /*
    ----------------------------------
    ONLY ACTIVE CONNECTED PAGES
    ----------------------------------
    */

    const result = await pool.query(
      `
      SELECT DISTINCT
        fa.user_id,
        fa.user_access_token,
        fp.page_id,
        fp.page_name
      FROM facebook_accounts fa

      INNER JOIN facebook_pages fp
      ON fp.fb_account_id = fa.id

      WHERE fp.is_active = true
      `
    );

    console.log(
      "TOTAL ACTIVE PAGES:",
      result.rowCount
    );

    for (const row of result.rows) {
      try {
        console.log(
          "SYNC USER:",
          row.user_id
        );

        /*
        ----------------------------------
        CAMPAIGNS
        ----------------------------------
        */

        const campaignResponse =
  await syncMetaCampaigns({
    userId: row.user_id,
    pageId: row.page_id,
    pageName: row.page_name,
    accessToken:
      row.user_access_token,
  });

const campaigns =
  campaignResponse.campaigns || [];

console.log(
  "CAMPAIGNS FOUND:",
  campaigns.length
);
        /*
        ----------------------------------
        INSIGHTS
        ----------------------------------
        */

        for (const campaign of campaigns) {
  try {
    await syncCampaignInsights({
      userId: row.user_id,
      campaignId: null,
      metaCampaignId:
        campaign.metaCampaignId,
      accessToken:
        row.user_access_token,
    });

    await syncAudienceBreakdowns({
      userId: row.user_id,
      campaignId: null,
      metaCampaignId:
        campaign.metaCampaignId,
      accessToken:
        row.user_access_token,
    });

    await syncRegionBreakdowns({
      userId: row.user_id,
      campaignId: null,
      metaCampaignId:
        campaign.metaCampaignId,
      accessToken:
        row.user_access_token,
    });

    await syncPlatformBreakdowns({
      userId: row.user_id,
      campaignId: null,
      metaCampaignId:
        campaign.metaCampaignId,
      accessToken:
        row.user_access_token,
    });

  } catch (campaignError) {
    console.error(
      "CAMPAIGN INSIGHT ERROR:",
      campaign.metaCampaignId,
      campaignError.message
    );
  }
}
      } catch (userError) {
        console.error(
          "USER SYNC ERROR:",
          row.user_id,
          userError.message
        );
      }
    }

    console.log(
      "META CAMPAIGN SYNC JOB COMPLETED"
    );
  } catch (error) {
    console.error(
      "META CAMPAIGN JOB FAILED:",
      error.message
    );
  }

  console.log(
    "===================================="
  );
};

export default runCampaignSyncJob;