import pool from "../config/db.js";
import metaApi from "./MetaService.js";
import { getSocketInstance } from "../config/Socket.js";
const META_TIMEOUT = 15000;
const MAX_META_RETRIES = 3;
const RETRY_DELAY = 2000;
const SYSTEM_TOKEN = process.env.META_SYSTEM_USER_TOKEN;
const Logger = {info(message, meta = {}) {
    console.log(JSON.stringify({level: "INFO", time: new Date().toISOString(),
        message, ...meta,}));},

  warn(message, meta = {}) {console.warn(JSON.stringify({level: "WARN",
        time: new Date().toISOString(), message, ...meta,}));},

  error(message, meta = {}) {console.error(JSON.stringify({level: "ERROR",
        time: new Date().toISOString(), message, ...meta,
      }));},};

/* ====================================== PERFORMANCE TIMER ============================================ */

class PerformanceTimer {constructor() {this.start = Date.now();}
  end(label) {const ms = Date.now() - this.start;
    Logger.info("PERFORMANCE", {step: label, duration_ms: ms,});
    return ms;
  }}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const safeString = (value) => {if (value === undefined || value === null) return null;
  const str = String(value).trim();
  return str.length ? str : null;
};

const safeDate = (value) => {
  try {if (!value) return new Date();
    return new Date(value);
  } catch {return new Date();}
};

/* ==================================== PHONE NORMALIZER =========================================== */

const normalizePhone = (phone) => {
  if (!phone) return null;

  let number = String(phone);
  number = number.replace(/\s+/g, "");
  number = number.replace(/-/g, "");
  number = number.replace(/\(/g, "");
  number = number.replace(/\)/g, "");

  if (number.startsWith("91") && !number.startsWith("+91")) {number = "+" + number;}
  return number;
};

/* ====================================== EMAIL NORMALIZER ========================================== */

const normalizeEmail = (email) => {
  if (!email) return null;
  return String(email).trim().toLowerCase();
};

/* ======================================== VALIDATE WEBHOOK PAYLOAD =============================== */

const validateWebhookPayload = ({payload, eventId,}) => {
  if (!eventId) {throw new Error("Missing event id");}
  if (!payload) {throw new Error("Missing payload");}
  if (!payload.value) {throw new Error("Missing webhook value");}
  if (!payload.value.leadgen_id) {throw new Error("Missing leadgen id");}
  if (!payload.value.page_id) {throw new Error("Missing page id");}
  return true;
};

/* =========================================== DUPLICATE EVENT CHECK =============================== */

const checkDuplicateEvent = async (client, eventId) => {
  const result = await client.query(`SELECT
        processed, processing_attempts FROM meta_webhook_logs
    WHERE event_id=$1 FOR UPDATE`,
    [eventId]
  );

  if (result.rowCount === 0) {return false;}
  return result.rows[0].processed === true;
};

/* ==================================== META REQUEST =============================================== */

const executeMetaRequest = async (endpoint, params = {}) => {
  let attempt = 0;
  while (attempt < MAX_META_RETRIES) {
    try {const response = await metaApi.get(endpoint, {timeout: META_TIMEOUT, params: {access_token: SYSTEM_TOKEN, ...params,},
        });
      return response.data;
    } catch (error) {

    attempt++;

    const status = error?.response?.status || 500;

    Logger.error("META GRAPH API FAILED", {
    endpoint,
    leadId: endpoint.replace("/", ""),
    attempt,
    status: error.response?.status,
    message: error.response?.data?.error?.message,
    code: error.response?.data?.error?.code,
    subcode: error.response?.data?.error?.error_subcode,
    type: error.response?.data?.error?.type,
    fbtrace: error.response?.data?.error?.fbtrace_id,
    response: error.response?.data,
});

    if (attempt >= MAX_META_RETRIES) {
        throw error;
    }

    await sleep(RETRY_DELAY * attempt);
}}};

/* ============================= FETCH LEAD FROM META =============================================== */

const fetchLeadFromMeta = async (leadId) => {
    Logger.info("FETCH META LEAD", {leadId,});
    return executeMetaRequest(`/${leadId}`);
  };

const resolveUser = async (client, pageId) => {
  Logger.info("RESOLVE USER START", {pageId,});
  if (!pageId) {throw new Error("Page id is required.");}
  const query = `SELECT
        fp.id                AS page_row_id,
        fp.page_id, fp.page_name,
        fa.id                AS facebook_account_id,
        fa.facebook_name, fa.user_id, fp.is_active FROM facebook_pages fp
    INNER JOIN facebook_accounts fa ON fa.id = fp.fb_account_id WHERE fp.page_id = $1
    ORDER BY fp.is_active DESC, fp.created_at ASC
    LIMIT 1
    FOR SHARE`;

  const { rows } = await client.query(query, [pageId]);
  if (rows.length === 0) {Logger.error("PAGE MAPPING NOT FOUND", {pageId,});
    throw new Error("Page mapping not found.");}

  const page = rows[0];
  if (!page.user_id) {Logger.error("USER NOT FOUND FOR PAGE", {pageId,});
    throw new Error("Owner user not found.");}
  Logger.info("USER RESOLVED", {userId: page.user_id, pageName: page.page_name, facebookAccount: page.facebook_name,});

  return {userId: page.user_id, pageId: page.page_id, pageName: page.page_name, pageRowId: page.page_row_id,
    facebookAccountId: page.facebook_account_id, facebookAccountName: page.facebook_name,};};

const buildDynamicFieldMap = (fieldData = []) => {
  Logger.info("BUILD DYNAMIC FIELD MAP");

  const FIELD_DICTIONARY = {
    full_name: ["full_name", "fullname", "name", "your_name", "customer_name", "contact_name", "lead_name", "applicant_name",],
    phone: ["phone", "phone_number", "mobile", "mobile_number", "contact_number", "contact", "telephone", "whatsapp", "whatsapp_number", "your_phone",],
    email: ["email", "email_address", "mail", "business_email", "your_email",],
    city: ["city", "town", "location_city",],
    state: ["state", "province", "region",],
    country: ["country", "nation",],
    zip_code: ["zip", "zipcode", "zip_code", "postal_code", "pincode", "pin_code",],
  };

  
  const lead = {full_name: null, phone: null, email: null, city: null, state: null, country: null, zip_code: null, custom_fields: {}, raw_fields: {},};

  /* ------------------------- LOOP META FIELD_DATA ---------------------------------------*/

  for (const field of fieldData) {
    const rawName = safeString(field?.name);
    if (!rawName) continue;
    const value = safeString(field?.values?.[0]);
    lead.raw_fields[rawName] = value;
    const normalizedKey = rawName
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_")
        .replace(/[^\w]/g, "");

    let matched = false;

    for (const [standardKey, aliases,] of Object.entries(FIELD_DICTIONARY)) {
      if (aliases.includes(normalizedKey)) {
        switch (standardKey) {
          case "phone": lead.phone = normalizePhone(value);
            break;
          case "email": lead.email = normalizeEmail(value);
            break;
          default:
            lead[standardKey] = value;
        }
        matched = true;
        break;
      }}

    if (!matched) {lead.custom_fields[rawName] = value;
    }}

  /*------------------------------------- FALLBACK NAME ----------------------------------------*/

  if (!lead.full_name && lead.custom_fields["Name"]) {
    lead.full_name = lead.custom_fields["Name"];
  }

  /* --------------------------------------------LOG SUMMARY -------------------------------------------*/
  
  Logger.info("FIELD MAP CREATED",
    {fullName: !!lead.full_name, phone: !!lead.phone, email: !!lead.email,
      customFields: Object.keys(lead.custom_fields).length,
    });
  return lead;
};

/* =================================NORMALIZE LEAD ========================================================== */
const normalizeLead = (lead = {}, webhookValue = {}) => {
  Logger.info("NORMALIZE LEAD START", {leadId: lead?.id,});
  const fields = buildDynamicFieldMap(lead.field_data || []);
  const normalizedLead = {fbLeadId: safeString(lead.id),
    metaCampaignId: safeString(lead.campaign_id),
    pageId: safeString(lead.page_id) || safeString(webhookValue.page_id),
    formId: safeString(lead.form_id) || safeString(webhookValue.form_id),
    adId: safeString(lead.ad_id) || safeString(webhookValue.ad_id),
    adsetId: safeString(lead.adgroup_id) || safeString(webhookValue.adgroup_id),
    fullName: safeString(fields.full_name),
    email: normalizeEmail(fields.email),
    phone: normalizePhone(fields.phone),
    city: safeString(fields.city),
    state: safeString(fields.state),
    country: safeString(fields.country),
    zip: safeString(fields.zip_code),
    customFields: fields.custom_fields || {},
    rawFields: fields.raw_fields || {},
    rawLead: lead,
    createdTime: safeDate(lead.created_time),
  };

  Logger.info("LEAD NORMALIZED", {
    leadId: normalizedLead.fbLeadId, metaCampaignId: normalizedLead.metaCampaignId,
    adId: normalizedLead.adId, adsetId: normalizedLead.adsetId, pageId: normalizedLead.pageId,});
  return normalizedLead;
};

/* ================================= resolve Campaign =================================================== */
const resolveCampaign = async ({client, lead, pageId, userId,}) => {
  Logger.info("RESOLVE CAMPAIGN START", {leadId: lead.fbLeadId, metaCampaignId: lead.metaCampaignId, pageId, userId,});
  Logger.info("CAMPAIGN RESOLUTION INPUT", {metaCampaignId: lead.metaCampaignId, webhookAdId: lead.webhookAdId,
    webhookFormId: lead.webhookFormId, webhookAdsetId: lead.webhookAdsetId,});
  const unresolvedCampaign = {campaignId: null, metaCampaignId: lead.metaCampaignId || null,
    ownerUserId: null, campaignName: null, pageId, pageName: null, isResolved: false,
    resolutionStatus: "PENDING_CAMPAIGN_SYNC",};
  /* ======================= STEP 1 WEBHOOK AD -> META CAMPAIGN ID ================================= */
if (lead.webhookAdId) {Logger.info("FETCH CAMPAIGN USING WEBHOOK AD", {adId: lead.webhookAdId,});
    try {const adResponse = await executeMetaRequest(`/${lead.webhookAdId}`, {fields: "campaign_id"});
        if (adResponse?.campaign_id) {lead.metaCampaignId = String(adResponse.campaign_id);
            Logger.info("CAMPAIGN FOUND FROM WEBHOOK AD",
                {campaignId: lead.metaCampaignId,});}
    } catch (err) {
        Logger.warn("FAILED TO FETCH CAMPAIGN FROM AD",
            {message: err.message,});}}
            Logger.info("FINAL META CAMPAIGN ID", {metaCampaignId: lead.metaCampaignId,});
            
  if (lead.metaCampaignId) {
    const result = await client.query(`SELECT
      campaign_id, meta_campaign_id, owner_user_id, campaign_name, page_id, page_name FROM meta_campaigns
        WHERE meta_campaign_id = $1 AND owner_user_id = $2 AND page_id = $3 LIMIT 1`,
        [lead.metaCampaignId, userId, pageId]);
    if (result.rowCount) {const row = result.rows[0];
        Logger.info("CAMPAIGN RESOLVED USING META CAMPAIGN ID", {campaignId: row.campaign_id,
         metaCampaignId: row.meta_campaign_id, campaignName: row.campaign_name, ownerUserId: row.owner_user_id,});
        return {campaignId: row.campaign_id, metaCampaignId: row.meta_campaign_id, ownerUserId: row.owner_user_id,
         campaignName: row.campaign_name, pageId: row.page_id, pageName: row.page_name,
            isResolved: true, resolutionStatus: "RESOLVED",};}
    Logger.warn("META CAMPAIGN NOT SYNCED YET", {metaCampaignId: lead.metaCampaignId, userId, pageId,
    });}

  if (lead.campaignId) {const result = await client.query(
      `SELECT
          campaign_id, meta_campaign_id, owner_user_id, campaign_name, page_id, page_name
      FROM meta_campaigns WHERE campaign_id=$1 LIMIT 1`,
      [lead.campaignId]
    );

    if (result.rowCount) {const row = result.rows[0];
      Logger.info("CAMPAIGN RESOLVED USING INTERNAL UUID");
      return {campaignId: row.campaign_id, metaCampaignId: row.meta_campaign_id, ownerUserId: row.owner_user_id,
        campaignName: row.campaign_name, pageId: row.page_id, pageName: row.page_name, isResolved: true, resolutionStatus: "RESOLVED",
      };}}
  Logger.warn("CAMPAIGN NOT AVAILABLE. MARKING LEAD AS PENDING.", {fbLeadId: lead.fbLeadId,
    metaCampaignId: lead.metaCampaignId, pageId,});
    unresolvedCampaign.metaCampaignId = lead.metaCampaignId;
  return unresolvedCampaign;
};

/* =================================== BUILD LEAD OBJECT ============================================== */

const buildLeadObject = ({userId, ownerUserId, lead, campaign,}) => {
  Logger.info("BUILD LEAD OBJECT", {leadId: lead.fbLeadId, ownerUserId, resolution: campaign.resolutionStatus,});
  return {user_id: userId, owner_user_id: campaign.ownerUserId || null, campaign_id: campaign.campaignId || null,
    meta_campaign_id: campaign.metaCampaignId || lead.metaCampaignId || null, campaign_name: campaign.campaignName || null,
    campaign_resolution_status: campaign.resolutionStatus, fb_lead_id: lead.fbLeadId, page_id: campaign.pageId || lead.pageId,
    page_name: campaign.pageName || null, form_id: lead.formId, ad_id: lead.adId, 
    adset_id: lead.adsetId, full_name: lead.fullName, email: lead.email, phone: lead.phone,
    city: lead.city, state: lead.state, country: lead.country, zip_code: lead.zip, custom_fields: lead.customFields,
    raw_data: lead.rawLead, created_time: lead.createdTime, synced_at: new Date(),
  };};

/* ============================== INSERT LEAD TRANSACTION ============================================ */

const insertLeadTransaction = async ({client, leadObject, eventId,}) => {
  Logger.info("DATABASE TRANSACTION START", {leadId: leadObject.fb_lead_id,});
  try {const duplicate = await client.query(
      `SELECT id
      FROM meta_leads WHERE fb_lead_id=$1
      LIMIT 1 FOR UPDATE`,
      [leadObject.fb_lead_id]
    );

    if (duplicate.rowCount > 0) {
      Logger.warn("DUPLICATE LEAD FOUND", {fbLeadId: leadObject.fb_lead_id,});
      await client.query(`UPDATE meta_webhook_logs
        SET
            processed = TRUE, processed_at = NOW(), user_id = $1, error_message = NULL WHERE event_id=$2`,
        [leadObject.user_id, eventId,]);
      return {inserted: false, duplicate: true,};}
    await client.query(`INSERT INTO meta_leads
      (user_id, owner_user_id, campaign_id, meta_campaign_id, fb_lead_id, page_id, form_id, ad_id, adset_id,
          full_name, email, phone, city, state, country, zip_code, raw_data, campaign_resolution_status,
          resolved_at, repair_attempts, created_time, synced_at)
      VALUES
      ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,NOW())`,
      [leadObject.user_id, leadObject.owner_user_id, leadObject.campaign_id, leadObject.meta_campaign_id,
         leadObject.fb_lead_id, leadObject.page_id, leadObject.form_id, leadObject.ad_id, leadObject.adset_id,
        leadObject.full_name, leadObject.email, leadObject.phone, leadObject.city, leadObject.state,
        leadObject.country, leadObject.zip_code, leadObject.raw_data, leadObject.campaign_resolution_status,
        leadObject.campaign_resolution_status === "RESOLVED" ? new Date() : null, 0,
        leadObject.created_time,]);
    Logger.info("LEAD INSERTED SUCCESSFULLY", {
      fbLeadId: leadObject.fb_lead_id, campaign: leadObject.meta_campaign_id, resolution: leadObject.campaign_resolution_status,});
    return {inserted: true, duplicate: false,
    };}

  catch (error) {Logger.error("LEAD INSERT FAILED", {
      fbLeadId: leadObject.fb_lead_id, message: error.message,});
    throw error;
  }
};

/* =============================== UPDATE WEBHOOK STATUS ============================================ */

const updateWebhookStatus = async (client,
  {eventId, processed = false, userId = null, errorMessage = null, incrementAttempt = false,}) => {
  if (!eventId) {throw new Error("Webhook event id is required.");}

  const updates = [];
  const values = [];
  let index = 1;
  updates.push(`processed = $${index++}`);
  values.push(processed);
  if (processed) {updates.push(`processed_at = NOW()`);}

  if (userId) {updates.push(`user_id = $${index++}`);
    values.push(userId);}

  if (errorMessage !== undefined) {updates.push(`error_message = $${index++}`);
    values.push(errorMessage);}

  if (incrementAttempt) {updates.push(`processing_attempts = processing_attempts + 1`);}

  values.push(eventId);

  const query = `UPDATE meta_webhook_logs
      SET
          ${updates.join(",")}
      WHERE event_id = $${index}
  `;

  await client.query(query, values);
  Logger.info("WEBHOOK STATUS UPDATED",
    {eventId, processed, userId, incrementAttempt,
    });};

/* ============================== PENDING CAMPAIGN REPAIR WORKER ===================================== */

const REPAIR_BATCH_SIZE = 100;
const REPAIR_INTERVAL = 60 * 1000; // 1 minute
let repairWorkerRunning = false;
export const runPendingCampaignRepairWorker = async () => {
  if (repairWorkerRunning) {Logger.warn("REPAIR WORKER ALREADY RUNNING");
    return;}
  repairWorkerRunning = true;
  let client;
  try {client = await pool.connect();
    Logger.info("REPAIR WORKER START");
    const pendingResult = await client.query(
      `SELECT
          id, fb_lead_id, meta_campaign_id
      FROM meta_leads WHERE campaign_resolution_status='PENDING_CAMPAIGN_SYNC'
      ORDER BY created_time ASC LIMIT $1 FOR UPDATE SKIP LOCKED`,
      [REPAIR_BATCH_SIZE]
    );
    if (!pendingResult.rowCount) {
      Logger.info("NO PENDING LEADS FOUND");
      return;
    }
    Logger.info("PENDING LEADS FOUND", {total: pendingResult.rowCount,});
    let repaired = 0;
    for (const lead of pendingResult.rows) {
      try {const campaignResult = await client.query(
          `SELECT campaign_id, owner_user_id FROM meta_campaigns WHERE meta_campaign_id=$1 LIMIT 1`,
          [lead.meta_campaign_id]
        );
        if (!campaignResult.rowCount) {await client.query(
            `UPDATE meta_leads
            SET repair_attempts = repair_attempts + 1, updated_at = NOW() WHERE id=$1`,
            [lead.id]
          );
          continue;
        }
        const campaign = campaignResult.rows[0];
        await client.query(`UPDATE meta_leads
          SET campaign_id=$1, owner_user_id=$2, campaign_resolution_status='RESOLVED', resolved_at=NOW(), updated_at=NOW() WHERE id=$3`,
          [campaign.campaign_id, campaign.owner_user_id, lead.id,]
        );
        repaired++;
        Logger.info("LEAD REPAIRED", {fbLeadId: lead.fb_lead_id, campaignId: campaign.campaign_id,});
      } catch (error) {
        Logger.error("LEAD REPAIR FAILED", {fbLeadId: lead.fb_lead_id, message: error.message,});
      }}
    Logger.info("REPAIR WORKER COMPLETED", {scanned: pendingResult.rowCount, repaired,});
  } catch (error) {Logger.error("REPAIR WORKER FAILED", {message: error.message,});} finally {
    if (client) client.release();
    repairWorkerRunning = false;
  }};

/* == MAIN PROCESSOR START VALIDATE USER RESOLUTION META FETCH NORMALIZATION CAMPAIGN RESOLUTION ====== */

export const processMetaLead = async ({payload, eventId,}) => {
  const timer = new PerformanceTimer();
  Logger.info("==================================================");
  Logger.info("PROCESS META LEAD START", {eventId,});
  let client = null;
  let transactionStarted = false;
  let leadObject = null;
  try {validateWebhookPayload({payload, eventId,});
    const leadId = payload.value.leadgen_id;
    const pageId = payload.value.page_id;
    Logger.info("WEBHOOK VALIDATED",
      {leadId, pageId,});
    client = await pool.connect();
    Logger.info("DATABASE CONNECTION ACQUIRED");
    const alreadyProcessed = await checkDuplicateEvent(client, eventId);
    if (alreadyProcessed) {Logger.warn("DUPLICATE EVENT DETECTED", {eventId,});
      return;
    }

    const userContext = await resolveUser(client, pageId);
    Logger.info("USER RESOLVED", {userId: userContext.userId, ownerUserId: userContext.ownerUserId, pageId: userContext.pageId,});

    const metaLead = await fetchLeadFromMeta(leadId);
    Logger.info("META LEAD FETCHED", {fbLeadId: metaLead.id,});

    /* ============================= NORMALIZE LEAD ======================================= */

   const normalizedLead = normalizeLead(metaLead, payload.value);
    Logger.info("LEAD NORMALIZED",
      {fullName: normalizedLead.fullName, phone: normalizedLead.phone, email: normalizedLead.email,}
    );

    /* =============================== new code for fix ================================*/
    const webhookRow = await client.query(`SELECT payload FROM meta_webhook_logs
       WHERE event_id=$1 LIMIT 1`, [eventId]);
     if(webhookRow.rowCount){ const webhookPayload = webhookRow.rows[0].payload;
    normalizedLead.webhookAdId = webhookPayload?.value?.ad_id || null;
    normalizedLead.webhookAdsetId = webhookPayload?.value?.adgroup_id || null;
    normalizedLead.webhookFormId = webhookPayload?.value?.form_id || null;
}
    /* ================================ RESOLVE CAMPAIGN ========================================= */
    const campaignContext = await resolveCampaign({
    client, lead: normalizedLead, pageId: userContext.pageId, userId: userContext.userId,
  });

    Logger.info("CAMPAIGN RESOLVED", {metaCampaignId: campaignContext.metaCampaignId,
        campaignId: campaignContext.campaignId, ownerUserId: campaignContext.ownerUserId,});
     leadObject = buildLeadObject({ userId: userContext.userId, ownerUserId: campaignContext.ownerUserId,
    lead: normalizedLead, campaign: campaignContext,});
    Logger.info("FINAL LEAD OBJECT CREATED", {fbLeadId: leadObject.fb_lead_id, userId: leadObject.user_id,
        ownerUserId: leadObject.owner_user_id, metaCampaignId: leadObject.meta_campaign_id,});
    timer.end("PROCESS_META_LEAD_PART_21A");
    Logger.info("STARTING DATABASE TRANSACTION",
      {eventId,});

    await client.query("BEGIN");
    transactionStarted = true;

    const insertedLead = await insertLeadTransaction({client, eventId, leadObject,});

      Logger.info("LEAD INSERTED SUCCESSFULLY", {fbLeadId: leadObject.fb_lead_id, leadDbId: insertedLead?.id || null,});

      await client.query(`UPDATE meta_webhook_logs
        SET processed = TRUE, processed_at = NOW(), processing_attempts = processing_attempts + 1, 
            user_id = $1, error_message = NULL WHERE event_id = $2`,
        [leadObject.user_id, eventId,]
      );

      Logger.info("WEBHOOK LOG UPDATED",
        {eventId,}
      );

      await client.query("COMMIT");
      transactionStarted = false;
      Logger.info("DATABASE COMMIT SUCCESSFUL",
        { eventId,}
      );

      timer.end("DATABASE_TRANSACTION");

    try {await emitSocketEvent({userId: leadObject.user_id, leadObject,});
      Logger.info("SOCKET EVENT COMPLETED",
        {fbLeadId: leadObject.fb_lead_id,});

    } catch (socketError) {
      Logger.warn("SOCKET EVENT FAILED",
        {message: socketError.message, fbLeadId: leadObject.fb_lead_id,}
      );}

    const totalDuration = timer.end("PROCESS_META_LEAD_TOTAL");
    Logger.info("PROCESS META LEAD SUCCESS", {eventId, fbLeadId: leadObject.fb_lead_id, userId: leadObject.user_id,
        ownerUserId: leadObject.owner_user_id, campaignId: leadObject.meta_campaign_id, totalDuration,}
    );

    return {success: true, eventId, fbLeadId: leadObject.fb_lead_id, duration: totalDuration,};

  } catch (error) {Logger.error("PROCESS META LEAD FAILED",
      {eventId, message: error.message, stack: process.env.NODE_ENV === "development" ? error.stack : undefined,});

    /* =========================== SAFE ROLLBACK ==================================== */

    if (transactionStarted) {try {await client.query("ROLLBACK");
    transactionStarted = false;
    Logger.warn("ROLLBACK COMPLETED",
      {eventId,}
    );

  } catch (rollbackError) {
    Logger.error("ROLLBACK FAILED",
      {eventId, message: rollbackError.message,
      }
    );}}

  /* ==========================UPDATE WEBHOOK FAILURE ==================================== */

    try {await updateWebhookStatus(client,
  {eventId, processed: false, userId: leadObject?.user_id || null,
    errorMessage: error.message, incrementAttempt: true,}
);
      Logger.warn("WEBHOOK FAILURE UPDATED",
        {eventId,});
    } catch (webhookError) {
      Logger.error("WEBHOOK FAILURE UPDATE FAILED",
        {eventId, message: webhookError.message,
        });}
    throw error;
  } finally {

    /* ========================= RELEASE DATABASE CONNECTION ============================== */

    try {if (client) {client.release();
  Logger.info("DATABASE CONNECTION RELEASED",
    {eventId,}
  );}
    } catch (releaseError) {
      Logger.error("DATABASE RELEASE FAILED", {eventId, message: releaseError.message,});}
    Logger.info("PROCESS META LEAD FINISHED", {eventId, finishedAt: new Date().toISOString(),});
    Logger.info("========================================");}};

/* =============================== START REPAIR WORKER ============================================= */

let repairWorkerStarted = false;
export const startPendingCampaignRepairWorker = () => {
  if (repairWorkerStarted) {return;}
  repairWorkerStarted = true;
  Logger.info("STARTING PENDING CAMPAIGN REPAIR WORKER");
  runPendingCampaignRepairWorker();
  setInterval(runPendingCampaignRepairWorker, REPAIR_INTERVAL);
};
      

      