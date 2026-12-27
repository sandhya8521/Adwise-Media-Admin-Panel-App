import pool from "../config/db.js";
import metaApi from "./MetaService.js";
import { ALLOWED_AD_ACCOUNT_IDS } from "../config/adAccountAllowlist.js";

export const syncMetaCampaigns = async ({userId, accessToken,}) => {
  try {console.log(`CAMPAIGN SYNC START FOR USER: ${userId}`);

  /*===================== STEP 1 GET ACTIVE FACEBOOK PAGES ===========================*/
const pageResult = await pool.query(` SELECT
    fp.page_id, fp.page_name, fa.id AS fb_account_id FROM facebook_pages fp
      INNER JOIN facebook_accounts fa ON fa.id = fp.fb_account_id
      WHERE fa.user_id = $1 AND fp.is_active = true`,
      [userId]
    );

  if (pageResult.rowCount === 0) {console.log("NO ACTIVE FACEBOOK PAGE FOUND");
    return {success: true, campaigns: [],};
    }
    let totalCampaigns = [];

/*=================================== LOOP ACTIVE PAGES ====================================*/
    for (const page of pageResult.rows) {console.log(`PROCESSING PAGE: ${page.page_name}`);

/*==================================== STEP 2 FIND AD ACCOUNTS ====================================*/
const adAccountResult = await pool.query(`SELECT
       ad_account_id, ad_account_name FROM facebook_ad_accounts
       WHERE fb_account_id = $1 AND ad_account_id = ANY($2::text[])`,
      [page.fb_account_id, ALLOWED_AD_ACCOUNT_IDS]);

      if (adAccountResult.rowCount === 0) {
        console.log(`NO ALLOWED AD ACCOUNT FOUND FOR PAGE ${page.page_name}`);
        continue;
      }

/*=================================== STEP 3 LOOP AD ACCOUNTS====================================*/

if (!accessToken) {console.error(`ACCESS TOKEN MISSING FOR USER ${userId}`);
  return {success: false, campaigns: [],};}
      for (const adAccount of adAccountResult.rows) {
        try {console.log(`FETCHING CAMPAIGNS FOR AD ACCOUNT: ${adAccount.ad_account_id}`);

/*==================================== PAGE ACCESS TOKEN ====================================*/

// Facebook paginates at `limit` per request (default here: 100) and
// returns a `paging.next` cursor URL when more results exist — without
// following it, any ad account with >100 campaigns silently loses the
// rest. Follow `paging.next` until it's absent.
let campaigns = [];
let nextUrl = `/act_${adAccount.ad_account_id}/campaigns`;
let nextParams = {access_token: accessToken, limit: 100,
  fields: ["id", "name", "status", "effective_status", "objective", "buying_type", "start_time",
    "stop_time", "created_time", "updated_time",].join(",")};

let pageCount = 0;
while (nextUrl && pageCount < 50) { // cap at 5000 campaigns/account as a safety net
  const response = await metaApi.get(nextUrl, nextParams ? {params: nextParams} : undefined);
  campaigns = campaigns.concat(response.data?.data || []);
  nextUrl = response.data?.paging?.next || null;
  nextParams = null; // paging.next is already a full URL with its own query string
  pageCount++;
}
console.log(`FOUND ${campaigns.length} CAMPAIGNS`);

  /*==================================== UPSERT CAMPAIGNS ====================================*/

for (const campaign of campaigns) {
  // new code add for campaign fetch architure correct ke liye step 3
 let ownerUserId = userId;
let actualPageId = null;
let actualPageName = null;

/*============================== CHECK IF CAMPAIGN ALREADY EXISTS ==================================*/

const existingCampaign = await pool.query(`SELECT
    owner_user_id, page_id, page_name FROM meta_campaigns
WHERE meta_campaign_id = $1 AND owner_user_id = $2 LIMIT 1`,
[campaign.id, userId]
);

if (existingCampaign.rowCount > 0 && existingCampaign.rows[0].page_id) {
    ownerUserId = existingCampaign.rows[0].owner_user_id;
    actualPageId = existingCampaign.rows[0].page_id;
    actualPageName = existingCampaign.rows[0].page_name;
    console.log(`USING STORED PAGE MAPPING : ${campaign.id}`);}
else {console.log(`DETECTING PAGE OWNERSHIP : ${campaign.id}`);
    try {const adsResponse = await metaApi.get(`/${campaign.id}/ads`,
    {params: {access_token: accessToken, fields: "id,name,creative", limit: 1,},});
      const firstAd = adsResponse.data?.data?.[0];
      if (firstAd?.creative?.id) {const creativeResponse = await metaApi.get(`/${firstAd.creative.id}`,
      {params: {access_token: accessToken, fields: "object_story_spec",},});
        actualPageId = creativeResponse.data ?.object_story_spec ?.page_id || null;}
        if (actualPageId) {
            const ownerResult = await pool.query(`SELECT
           fa.user_id, fp.page_id, fp.page_name FROM facebook_pages fp
           INNER JOIN facebook_accounts fa ON fa.id = fp.fb_account_id
            WHERE fp.page_id = $1 LIMIT 1`,
                [actualPageId]
                );
            if (ownerResult.rowCount > 0) {ownerUserId = ownerResult.rows[0].user_id;
                actualPageName = ownerResult.rows[0].page_name;
            } else {
                // Campaign's real Facebook Page isn't one of ours (a
                // different client's page under the same ad account/token)
                // — meta_campaigns.page_id has a FK to facebook_pages, so
                // saving it as-is would fail. Fall back to the connected
                // page below instead of dropping the campaign entirely.
                actualPageId = null;
            }}

    } catch (ownershipError) {
        console.error("OWNERSHIP DETECTION FAILED", campaign.id, ownershipError.message
        );}}

        if (!actualPageId) {actualPageId = page.page_id;}
       if (!actualPageName) {actualPageName = page.page_name;}
    // step 3 end
await pool.query(`INSERT INTO meta_campaigns
  (user_id, owner_user_id, meta_campaign_id, ad_account_id, campaign_name, objective,
   status, effective_status, buying_type, start_time, stop_time, created_time, updated_time, page_id,
   page_name, raw_data, synced_at)

    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW())
    ON CONFLICT (meta_campaign_id)
     DO UPDATE SET owner_user_id = EXCLUDED.owner_user_id, 
      ad_account_id =  EXCLUDED.ad_account_id,
      campaign_name = EXCLUDED.campaign_name,
       objective = EXCLUDED.objective,
       status = EXCLUDED.status,
       effective_status = EXCLUDED.effective_status,
       buying_type = EXCLUDED.buying_type,
       start_time = EXCLUDED.start_time,
       stop_time = EXCLUDED.stop_time,
       updated_time = EXCLUDED.updated_time,
       page_id = EXCLUDED.page_id,
       page_name = EXCLUDED.page_name,
      raw_data = EXCLUDED.raw_data,
      synced_at = NOW()`,

        [userId, ownerUserId, campaign.id, adAccount.ad_account_id, campaign.name, campaign.objective,
  campaign.status, campaign.effective_status, campaign.buying_type, campaign.start_time, campaign.stop_time,
  campaign.created_time, campaign.updated_time, actualPageId, actualPageName, campaign,]);

   totalCampaigns.push({metaCampaignId: campaign.id, campaignName: campaign.name,
  adAccountId: adAccount.ad_account_id,});}
        } catch (campaignError) {console.error(`CAMPAIGN FETCH FAILED FOR ACCOUNT ${adAccount.ad_account_id}`,
            campaignError.response?.data || campaignError.message
          );}}}
    console.log(`TOTAL CAMPAIGNS SYNCED: ${totalCampaigns.length}`);

    return {success: true, count: totalCampaigns.length, campaigns: totalCampaigns,};
  } catch (error) {
    console.error("META CAMPAIGN SYNC ERROR:",
      error.response?.data || error.message
    );
    throw error;
  }
};