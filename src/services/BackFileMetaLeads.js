import pool from "../config/db.js";
import metaApi from "./MetaService.js"
import fs from "fs";
import path from "path";
import process from "process";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCRIPT_NAME = "BackfillMetaLeads";
const VERSION = "1.0.0";
const DB_VALIDATION_TABLES = ["meta_leads", "meta_campaigns", "meta_webhook_logs", "facebook_pages", "facebook_accounts",];

const REQUIRED_ENV_VARS = ["META_SYSTEM_USER_TOKEN", "META_GRAPH_VERSION",];

const REQUIRED_LEAD_COLUMNS = ["fb_lead_id", "meta_campaign_id", "campaign_id", "ad_id", "adset_id", "page_id", "form_id",];

const META_TIMEOUT = 15000;

const MAX_GRAPH_RETRIES = 3;

const GRAPH_RETRY_DELAY = 2000;

const DEFAULT_BATCH_SIZE = 100;

const MAX_CONCURRENT_GRAPH_REQUESTS = 5;

const FAILED_REPORT_FILE = path.join(
  __dirname,
  "failed_backfill.json"
);

const RESUME_FILE = path.join(
  __dirname,
  "backfill_resume.json"
);

const SYSTEM_TOKEN = process.env.META_SYSTEM_USER_TOKEN;

const state = {startedAt: Date.now(), shuttingDown: false, currentBatch: 0, processed: 0, updated: 0, skipped: 0,
  failed: 0, graphCalls: 0, graphFailures: 0, totalLeads: 0, failedLeads: [], adCache: new Map(),
  pageCache: new Map(), campaignCache: new Map(), ownerCache: new Map(), resumeData: null,
 currentLeadId: null, batchStartedAt: null, client: null,};

const Logger = {info(message, meta = {}) {
    console.log(JSON.stringify({level: "INFO", script: SCRIPT_NAME, time: new Date().toISOString(),
        message, ...meta,}));},

  warn(message, meta = {}) {console.warn(JSON.stringify({
        level: "WARN", script: SCRIPT_NAME, time: new Date().toISOString(), message, ...meta,
      }));},

  error(message, meta = {}) {console.error(JSON.stringify({
        level: "ERROR", script: SCRIPT_NAME, time: new Date().toISOString(), message, ...meta,
      }));},

  success(message, meta = {}) {console.log(JSON.stringify({
        level: "SUCCESS", script: SCRIPT_NAME, time: new Date().toISOString(), message, ...meta,
      }));},};

/* ===================================== PERFORMANCE TIMER =========================================== */

class PerformanceTimer {constructor() {this.startTime = process.hrtime.bigint();}
  elapsedMs() {const diff = process.hrtime.bigint() - this.startTime;
    return Number(diff) / 1000000;
  }
  elapsedSeconds() {return this.elapsedMs() / 1000;
  }}

/* ======================================== HELPERS ============================================== */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const formatDuration = (ms) => {
const totalSeconds = Math.floor(ms / 1000);
const hours = Math.floor(totalSeconds / 3600);
const minutes = Math.floor((totalSeconds % 3600) / 60);
const seconds = totalSeconds % 60;
return `${hours}h ${minutes}m ${seconds}s`;
};
const isEmpty = (value) => {return (value === null || value === undefined || value === "" || value === "null");}
  const isValidUUID = (value) => {
  if (isEmpty(value)) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );};

const isValidString = (value) => {
  return (typeof value === "string" && value.trim() !== "");};
const safeString = (value) => {
  if (value === null || value === undefined) {return null;}
  const str = String(value).trim();
  return str === "" ? null : str;
};

function addFailedLead(data) {state.failed++; state.failedLeads.push({...data, time: new Date().toISOString(),});
}

function writeFailedReport() {
  try {fs.writeFileSync(FAILED_REPORT_FILE, JSON.stringify(state.failedLeads, null, 2
      ));

    Logger.success("Failed report generated.",
      {file: FAILED_REPORT_FILE,});
  } catch (error) {
    Logger.error("Unable to generate failed report.",
      {error: error.message,});}}
/* ==================================== ENVIRONMENT VALIDATION ====================================== */

const validateEnvironment = () => {
  Logger.info("Validating environment variables...");
  const missing = [];

  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key]) {missing.push(key);
    }}

  if (missing.length > 0) {throw new Error(`Missing environment variables: ${missing.join(", ")}`);}
  Logger.success("Environment validation completed.");
};

/* ==================================== DATABASE VALIDATION =========================================== */

const validateDatabase = async () => {
  Logger.info("Validating database...");

  const client = await pool.connect();
  try {for (const table of DB_VALIDATION_TABLES) {
      const result = await client.query(
        `SELECT EXISTS
        (SELECT 1 FROM information_schema.tables WHERE table_name = $1) AS exists;`,
        [table]
      );

      if (!result.rows[0].exists) {throw new Error(`Missing table : ${table}`
        );}}

    const columnResult = await client.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name='meta_leads';`);

    const existingColumns = columnResult.rows.map((row) => row.column_name);

    for (const column of REQUIRED_LEAD_COLUMNS) {
      if (!existingColumns.includes(column)) {
        throw new Error(`Missing column : meta_leads.${column}`
        );}}

    Logger.success("Database validation completed.");
  } finally {client.release();}};

/* ======================================== GRAPH API VALIDATION======================================= */

const validateGraphAPI = async () => {Logger.info("Validating Graph API...");
    try {await metaApi.get("/me", {timeout: META_TIMEOUT,
        params: {access_token: SYSTEM_TOKEN, },});

      Logger.success("Graph API validation completed.");
    } catch (error) {
      throw new Error(`Graph API validation failed : ${error?.response?.data?.error ?.message || error.message
        }`);}};

/* ============================================== BOOTSTRAP ========================================== */

const bootstrap = async () => {Logger.info(`${SCRIPT_NAME} v${VERSION}`);
    validateEnvironment();
    await validateDatabase();
    await validateGraphAPI();
    Logger.success("Foundation initialized successfully.");
  };

  /* =============================== PART-2A META LEAD REPOSITORY ================================= */
const MetaLeadRepository = (() => {
  
  const SQL = {GET_PENDING_LEADS: `SELECT
          id, user_id,fb_lead_id, campaign_id, meta_campaign_id, page_id, form_id, ad_id, adset_id,
          raw_data, created_time
          FROM meta_leads
         WHERE
          meta_campaign_id IS NULL OR campaign_id IS NULL OR ad_id IS NULL
          OR adset_id IS NULL OR page_id IS NULL OR form_id IS NULL
      ORDER BY created_time ASC
      LIMIT $1
      OFFSET $2;
    `,

    GET_BY_FB_LEAD_ID: `
      SELECT *
      FROM meta_leads
      WHERE fb_lead_id = $1
      LIMIT 1;
    `,

    UPDATE_MAPPING: `
      UPDATE meta_leads
      SET
          campaign_id       = COALESCE($2,campaign_id),
          meta_campaign_id  = COALESCE($3,meta_campaign_id),
          page_id           = COALESCE($4,page_id),
          form_id           = COALESCE($5,form_id),
          ad_id             = COALESCE($6,ad_id),
          adset_id          = COALESCE($7,adset_id),
          updated_at        = NOW()
      WHERE id = $1
      RETURNING *;
    `,

    UPDATE_RAW_DATA: `
      UPDATE meta_leads
      SET
          raw_data=$2,
          updated_at=NOW()
      WHERE id=$1;
    `,
    MARK_SKIPPED: `
      UPDATE meta_leads
      SET
          updated_at=NOW()
      WHERE id=$1;
    `,

    INSERT_LEAD: `
      INSERT INTO meta_leads
      (user_id, fb_lead_id, campaign_id, meta_campaign_id, page_id, form_id, ad_id, adset_id, full_name,
          email, phone, city, state, country, zip_code, raw_data, created_time)
      VALUES( $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      ON CONFLICT (fb_lead_id)
      DO NOTHING
      RETURNING *;
    `,

    COUNT_PENDING: `
      SELECT COUNT(*)::INTEGER total
      FROM meta_leads
      WHERE
          meta_campaign_id IS NULL 
          OR 
          campaign_id IS NULL
          OR
          ad_id IS NULL
          OR
          adset_id IS NULL
          OR
          page_id IS NULL
          OR
          form_id IS NULL;
    `,
  };

  
  async function countPending(client) {
    const { rows } = await client.query(SQL.COUNT_PENDING);
    return rows[0].total;
  }

  async function getPendingLeads(client, batchSize,offset) {
    const { rows } = await client.query(SQL.GET_PENDING_LEADS,[batchSize,offset,]);
    return rows;
  }

  async function getByFacebookLeadId(client, fbLeadId) {
    const { rows } = await client.query(SQL.GET_BY_FB_LEAD_ID,[fbLeadId]);
    return rows[0] || null;
  }

  async function insertLead(client, lead) {
    const { rows } =
      await client.query(
        SQL.INSERT_LEAD,
        [lead.user_id, lead.fb_lead_id, lead.campaign_id, lead.meta_campaign_id, lead.page_id,
          lead.form_id, lead.ad_id, lead.adset_id, lead.full_name, lead.email, lead.phone,
          lead.city, lead.state, lead.country, lead.zip_code, lead.raw_data, lead.created_time,]);
    return rows[0] || null;
  }

  async function updateLeadMapping(client,lead) {
    const { rows } =
      await client.query(
        SQL.UPDATE_MAPPING,
        [lead.id, lead.campaign_id, lead.meta_campaign_id, lead.page_id, lead.form_id, lead.ad_id, lead.adset_id,]);
    return rows[0] || null;
  }

  async function saveRawLead(client,leadId,rawData) {
    await client.query(
      SQL.UPDATE_RAW_DATA,
      [leadId,rawData,]);}

  async function markSkipped(client,leadId) {
    await client.query(
      SQL.MARK_SKIPPED,
      [leadId]
    );
  }

  async function markFailed(lead,reason) {
    Logger.warn("Lead skipped",
      {fbLeadId: lead.fb_lead_id, reason,}
    );

    addFailedLead({fbLeadId: lead.fb_lead_id,
      leadId: lead.id, reason,});}

  return {SQL,
    countPending, getPendingLeads, getByFacebookLeadId, insertLead, updateLeadMapping, saveRawLead,
    markSkipped, markFailed,};})();

/* ===================================== WEBHOOK REPOSITORY =========================================== */

const WebhookRepository = (() => {
  const SQL = {
    GET_EVENT: `SELECT
          id, event_id, event_type, source_page_id, payload, user_id, processed, processed_at, processing_attempts,
          error_message
      FROM meta_webhook_logs
      WHERE event_id = $1
      LIMIT 1;
    `,
    LOCK_EVENT: `SELECT id, processed, processing_attempts FROM meta_webhook_logs
      WHERE event_id = $1
      FOR UPDATE;
    `,

    MARK_SUCCESS: `UPDATE meta_webhook_logs
      SET processed = TRUE, processed_at = NOW(),
       user_id = $2, error_message = NULL WHERE event_id = $1
      RETURNING *;
    `,

    MARK_FAILURE: `UPDATE meta_webhook_logs
      SET processing_attempts = processing_attempts + 1,
          error_message = $2 WHERE event_id = $1
      RETURNING *;
    `,

    RESET_ERROR: `UPDATE meta_webhook_logs
      SET error_message = NULL
      WHERE event_id = $1;
    `,

    DELETE_EVENT: `DELETE FROM meta_webhook_logs WHERE event_id = $1;`,

    COUNT_FAILED: `SELECT COUNT(*)::INTEGER AS total FROM meta_webhook_logs
  WHERE processed = FALSE AND processing_attempts > 0;`,

GET_BY_FB_LEAD_ID: `SELECT id, event_id, event_type, source_page_id, payload, user_id, processed, processed_at, processing_attempts, error_message
  FROM meta_webhook_logs WHERE payload -> 'value' ->> 'leadgen_id' = $1 ORDER BY id DESC LIMIT 1;`  
  };

  async function getWebhook(client, eventId) {
      const { rows } = await client.query(SQL.GET_EVENT, [eventId]);
      return rows[0] || null;
  }

  async function lockEvent(client, eventId) {
      const { rows } = await client.query(SQL.LOCK_EVENT, [eventId]);
      return rows[0] || null;
  }

  async function markSuccess(client, eventId, userId) {
      const { rows } = await client.query(SQL.MARK_SUCCESS,[eventId, userId]);
      return rows[0] || null;
  }

  async function markFailure(client, eventId, error) {
      const { rows } = await client.query( SQL.MARK_FAILURE, [eventId, error]);
      return rows[0] || null;
  }

  async function incrementAttempts(client, eventId, reason) {
      return markFailure(client, eventId, reason);}

  async function resetError(client, eventId) {
      await client.query(SQL.RESET_ERROR, [eventId]);}

  async function deleteEvent(client, eventId) {
      await client.query(SQL.DELETE_EVENT, [eventId]);}

  async function countFailed(client) {
      const { rows } = await client.query(SQL.COUNT_FAILED);
      return rows[0].total;}

  async function findByLeadId(fbLeadId) {const { rows } = await pool.query(SQL.GET_BY_FB_LEAD_ID, [fbLeadId]);
  return rows[0] || null;}   

  return {
      SQL, getWebhook, findByLeadId, lockEvent, markSuccess, markFailure, incrementAttempts, resetError, deleteEvent, countFailed};
})();

/* ======================================= CampaignRepository ========================================== */

const CampaignRepository = {async findByMetaCampaignId(metaCampaignId) {
    if (!isValidString(metaCampaignId)) {
      return null;
    }

    const result = await pool.query(
      `
      SELECT
          id, user_id, owner_user_id, campaign_id, meta_campaign_id, campaign_name, page_id, page_name,
          ad_account_id, status, objective, raw_data FROM meta_campaigns
      WHERE meta_campaign_id = $1
      LIMIT 1
      `,
      [metaCampaignId]
    );
    return result.rows[0] || null;
  },

  async findByCampaignId(campaignId) {
    if (!isValidUUID(campaignId)) {return null;}

    const result = await pool.query(
      `
      SELECT
          id, user_id, owner_user_id, campaign_id, meta_campaign_id, campaign_name, page_id, page_name,
          ad_account_id, status, objective, raw_data FROM meta_campaigns
      WHERE campaign_id = $1
      LIMIT 1
      `,
      [campaignId]
    );
    return result.rows[0] || null;
  },

  async findLatestCampaignByPage(pageId) {
    if (!isValidString(pageId)) {return null;}

    const result = await pool.query(
      `
      SELECT
          id, user_id, owner_user_id, campaign_id, meta_campaign_id, campaign_name, page_id,
          page_name, ad_account_id, status, objective, raw_data
      FROM meta_campaigns
      WHERE page_id = $1
      ORDER BY updated_time DESC NULLS LAST
      LIMIT 1
      `,
      [pageId]
    );
    return result.rows[0] || null;
  },

  async findByAdId(adId) {if (!isValidString(adId)) {return null;}

    const result = await pool.query(
      `
      SELECT
          id, user_id, owner_user_id, campaign_id, meta_campaign_id, campaign_name, page_id,
          page_name, ad_account_id, raw_data FROM meta_campaigns
      WHERE raw_data ->> 'ad_id' = $1
      LIMIT 1
      `,
      [adId]
    );
    return result.rows[0] || null;
  },

  async resolveOwner(metaCampaignId, pageId) {
    let campaign = null;
    if (metaCampaignId) {
      campaign = await this.findByMetaCampaignId(metaCampaignId);}

    if (!campaign && pageId) {campaign = await this.findLatestCampaignByPage(pageId);}

    if (!campaign) {return null;}

    return {ownerUserId: campaign.owner_user_id,
      campaignId: campaign.campaign_id,
      metaCampaignId: campaign.meta_campaign_id,
      pageId: campaign.page_id,
      campaignName: campaign.campaign_name,
      campaign,
    };
  },
};
/* ========================================== FACEBOOK REPOSITORY ===================================== */

const FacebookRepository = (() => {
  const SQL = {
    GET_PAGE: `
      SELECT
          fp.page_id, fp.page_name, fp.fb_account_id, fa.user_id, fa.facebook_name
      FROM facebook_pages fp
      INNER JOIN facebook_accounts fa
      ON fa.id = fp.fb_account_id
      WHERE fp.page_id = $1
      LIMIT 1;
    `,

    GET_PAGE_LOCK: `
      SELECT fp.page_id, fp.page_name, fp.fb_account_id, fa.user_id FROM facebook_pages fp
      INNER JOIN facebook_accounts fa
      ON fa.id = fp.fb_account_id
      WHERE fp.page_id = $1
      FOR UPDATE;
    `,

    GET_ACCOUNT: `SELECT
           id, user_id, facebook_name, facebook_user_id FROM facebook_accounts
      WHERE id = $1
      LIMIT 1;
    `,

    GET_PAGES_BY_USER: `SELECT
          page_id, page_name, fb_account_id
      FROM facebook_pages
      WHERE fb_account_id = $1
      ORDER BY page_name ASC;
    `,

    COUNT_PAGES: `SELECT COUNT(*)::INTEGER total FROM facebook_pages;`};

  async function getPage(client, pageId) {if (!isValidString(pageId)) {return null;}
      const { rows } = await client.query(SQL.GET_PAGE, [pageId]); return rows[0] || null;}

  async function lockPage(client, pageId) {if (!isValidString(pageId)) {return null;}
      const { rows } = await client.query(SQL.GET_PAGE_LOCK, [pageId]); return rows[0] || null;}

  async function getFacebookAccount(client, fbAccountId) {
      const { rows } = await client.query(SQL.GET_ACCOUNT, [fbAccountId]); return rows[0] || null;}

  async function getPagesByFacebookAccount(client, fbAccountId) {
      const { rows } = await client.query(SQL.GET_PAGES_BY_USER, [fbAccountId]); return rows;}

  async function resolveUserFromPage(client, pageId) {
      const page = await getPage(client, pageId); if (!page) {return null;}
      return {
          userId: page.user_id,
          pageId: page.page_id,
          pageName: page.page_name,
          facebookAccountId: page.fb_account_id,
          facebookName: page.facebook_name
      };
  }

  async function countPages(client) {
      const { rows } = await client.query(SQL.COUNT_PAGES); return rows[0].total;}
  return {SQL, getPage, lockPage, getFacebookAccount, getPagesByFacebookAccount, resolveUserFromPage, countPages};
})();

/* ====================================== PART-3 AD CACHE BUILDER ===================================== */

const AD_CACHE_BATCH_SIZE = 500;
const AD_GRAPH_BATCH_SIZE = 50;
const MAX_AD_CONCURRENCY = MAX_CONCURRENT_GRAPH_REQUESTS;
const AD_CACHE_RETRY_LIMIT = 3;
const AD_CACHE_RETRY_DELAY = 2000;

const AdCacheState = {
  startedAt: Date.now(), completedAt: null, running: false, batches: 0, currentBatch: 0,
  totalWebhookRows: 0, totalUniqueAds: 0, processedAds: 0, cachedAds: 0, skippedAds: 0, failedAds: 0,
  graphRequests: 0, graphFailures: 0, cacheHits: 0, cacheMiss: 0, retryCount: 0, errors: []};

const AdMemoryCache = {
  ads: new Map(),
  clear() {this.ads.clear();},
  has(adId) {return this.ads.has(adId);},
  get(adId) {return this.ads.get(adId);},
  set(adId, value) {this.ads.set(adId, value);},
  size() {return this.ads.size;}
};

const CacheManager = {get(adId) {if (!adId) {return null;}
    const value = AdMemoryCache.get(adId);
    if (value) {AdCacheState.cacheHits++; return value;}
    AdCacheState.cacheMiss++;
    return null;
  },

  put(adId, value) {if (!adId || !value) {return;}
    AdMemoryCache.set(adId, value);
    AdCacheState.cachedAds++;
  },
  clear() {AdMemoryCache.clear();}

};
const AdMetrics = {
  start() {AdCacheState.running = true;
    AdCacheState.startedAt = Date.now();},
  finish() {AdCacheState.running = false;
    AdCacheState.completedAt = Date.now();},
  duration() {if (!AdCacheState.completedAt) {
      return ( Date.now() - AdCacheState.startedAt);
    }
    return (AdCacheState.completedAt - AdCacheState.startedAt);
  },
  report() {Logger.success("AD CACHE BUILD COMPLETE",{
        duration_ms: this.duration(), totalWebhookRows: AdCacheState.totalWebhookRows,
        uniqueAds: AdCacheState.totalUniqueAds, processedAds: AdCacheState.processedAds,
        cachedAds: AdCacheState.cachedAds, skippedAds: AdCacheState.skippedAds,
        failedAds: AdCacheState.failedAds, graphRequests: AdCacheState.graphRequests,
        graphFailures: AdCacheState.graphFailures, cacheHits: AdCacheState.cacheHits,
        cacheMiss: AdCacheState.cacheMiss});}};

const createConcurrencyLimiter = (limit = MAX_AD_CONCURRENCY) => {
  let active = 0;
  const queue = [];
  const next = () => {if (active >= limit || queue.length === 0) {return;}
    const job = queue.shift();
    active++;
    Promise.resolve(job.fn())
      .then(job.resolve)
      .catch(job.reject)
      .finally(() => {
        active--;
        next();
      });
  };
  return {run(fn) {
      return new Promise((resolve, reject) => {
          queue.push({fn, resolve, reject});
          next();});},
    activeJobs() {return active;},
    waitingJobs() {return queue.length;}};};

const AdLimiter =
  createConcurrencyLimiter();
const WebhookScanner = (() => {
  const SQL = {
    COUNT_WEBHOOKS: `SELECT COUNT(*)::BIGINT total FROM meta_webhook_logs
      WHERE payload IS NOT NULL;`,
    READ_BATCH: `SELECT id, event_id, payload FROM meta_webhook_logs
      WHERE payload IS NOT NULL
      ORDER BY id ASC
      LIMIT $1
      OFFSET $2;`};

  async function count() {const { rows } = await pool.query(SQL.COUNT_WEBHOOKS);
    return Number(rows[0]?.total || 0);}

  async function readBatch(offset) {
    const { rows } = await pool.query(
        SQL.READ_BATCH, [AD_CACHE_BATCH_SIZE, offset]);
    return rows;}
  return {count, readBatch};})();

/* ==================================== UNIQUE AD EXTRACTION ====================================== */

const extractUniqueAdIds = (webhookRows) => {
  const uniqueAds = new Set();
  for (const row of webhookRows) {
    try {const payload = row.payload;
      if (!payload) {continue;}
      const adId = safeString(payload?.value?.ad_id);
      if (!adId) {AdCacheState.skippedAds++; continue;}
      uniqueAds.add(adId);
    }
    catch (error) {AdCacheState.failedAds++;
      AdCacheState.errors.push({webhookId: row.id,
        error: error.message});}}
  return [...uniqueAds];};

/* =============================== WEBHOOK BATCH ITERATOR ======================================= */

const iterateWebhookBatches = async (callback) => {
    const totalRows = await WebhookScanner.count();
    AdCacheState.totalWebhookRows = totalRows;
    Logger.info("WEBHOOK SCAN START", {totalRows, batchSize: AD_CACHE_BATCH_SIZE});
    let offset = 0;
    while (offset < totalRows) {
      AdCacheState.currentBatch++;
      Logger.info("READING WEBHOOK BATCH",{
          batch: AdCacheState.currentBatch, offset});

      const rows = await WebhookScanner.readBatch(offset);
      if (rows.length === 0) {
        break;
      }

      const uniqueAds = extractUniqueAdIds(rows);
      AdCacheState.totalUniqueAds += uniqueAds.length;
      await callback({batchNumber: AdCacheState.currentBatch, rows, uniqueAds});
      offset += AD_CACHE_BATCH_SIZE; AdCacheState.batches++;}
    Logger.success("WEBHOOK SCAN COMPLETE",{batches: AdCacheState.batches,
        totalRows: AdCacheState.totalWebhookRows, uniqueAds: AdCacheState.totalUniqueAds});};
  
/*============================= GRAPH REQUEST ==============================================*/

const executeAdGraphRequest = async (adId) => {let attempt = 0;
  while (attempt < AD_CACHE_RETRY_LIMIT) {
    try {AdCacheState.graphRequests++;
      const response = await metaApi.get(`/${adId}`,
          {timeout: META_TIMEOUT, params: {access_token: SYSTEM_TOKEN,
          fields: ["id", "campaign{id,name}", "adset{id,name}", "creative{id,object_story_spec}", "tracking_specs"].join(",")
            }});
      return response.data;
    } catch (error) {attempt++;
      AdCacheState.retryCount++;
      const status = error?.response?.status || 500;
      Logger.warn("GRAPH REQUEST FAILED",{adId, attempt, status});
      if (attempt >= AD_CACHE_RETRY_LIMIT) {AdCacheState.graphFailures++;
        throw error;}
      await sleep(AD_CACHE_RETRY_DELAY * attempt);}}};

/*=================================== BUILD CACHE RECORD =============================================*/

const buildAdCacheRecord = (graph) => {
  const pageId = safeString(graph?.creative ?.object_story_spec ?.page_id);
  return {adId: safeString(graph?.id),
    metaCampaignId: safeString(graph?.campaign?.id),
    campaignName: safeString(graph?.campaign?.name),
    adsetId: safeString(graph?.adset?.id),
    adsetName: safeString(graph?.adset?.name),
    pageId,
    creativeId: safeString(graph?.creative?.id)
  };};

const fetchSingleAd = async (adId) => {
    const existing = CacheManager.get(adId);
    if (existing) {return existing;}
    const timer = new PerformanceTimer();
    const graph = await executeAdGraphRequest(adId);
    const record = buildAdCacheRecord(graph);
    CacheManager.put(adId, record);
    AdCacheState.processedAds++;
    Logger.info("AD FETCHED",{adId, campaign: record.metaCampaignId, duration_ms: timer.elapsedMs()
      });
    return record;
};

const fetchAdBatch = async (adIds) => {
    const jobs = adIds.map((adId) => AdLimiter.run(async () => {
              try { return await fetchSingleAd(adId);}
              catch (error) {
                addFailedLead({adId, stage: "GRAPH", reason: error.message});
                return null;
              }}));
    return Promise.all(jobs);};

/*==================================== CACHE BUILDER ========================================*/

const buildAdCache = async (uniqueAds) => {
    Logger.info("BUILDING AD CACHE", {ads: uniqueAds.length});
    for (let i = 0; i < uniqueAds.length; i += AD_GRAPH_BATCH_SIZE) {
      const batch = uniqueAds.slice(i, i + AD_GRAPH_BATCH_SIZE);
      await fetchAdBatch(batch);
      Logger.info("CACHE PROGRESS",{processed:
            Math.min(i + AD_GRAPH_BATCH_SIZE, uniqueAds.length),
          total: uniqueAds.length, cacheSize: AdMemoryCache.size()});}
    Logger.success("AD CACHE READY",{
        cacheSize: AdMemoryCache.size()});};

  /* ================================= CACHE VALIDATION ========================================= */

const validateAdCache = () => {Logger.info("VALIDATING AD CACHE");
  let invalidRecords = 0;
  for (const [adId, record] of AdMemoryCache.ads.entries()) {
    if (!record || !record.adId) {invalidRecords++; continue;}
    if (!record.metaCampaignId && !record.pageId) {invalidRecords++;}
  }
  Logger.success("CACHE VALIDATION COMPLETE", {cacheSize: AdMemoryCache.size(), invalidRecords});
  return invalidRecords === 0;
};

const printAdCacheStatistics = () => {Logger.info("AD CACHE SUMMARY",{
      totalAds: AdCacheState.totalAds, processedAds: AdCacheState.processedAds,
      cacheSize: AdMemoryCache.size(), graphRequests: AdCacheState.graphRequests,
      graphFailures: AdCacheState.graphFailures, retries: AdCacheState.retryCount
    });};

const buildMemoryCache = async () => {Logger.info("START BUILD MEMORY CACHE");
  await iterateWebhookBatches(async ({ uniqueAds }) => {await buildAdCache(uniqueAds);});
  validateAdCache();
  printAdCacheStatistics();
  Logger.success("MEMORY CACHE READY", {cache: AdMemoryCache.size(),});};

/* ================================ FINAL ORCHESTRATION ============================================== */

const runAdCacheBuilder = async (client) => {
    const timer = new PerformanceTimer();
    Logger.info("========================================");
    Logger.info("AD CACHE BUILDER START");
    try {await buildMemoryCache(client);
      Logger.success("AD CACHE BUILDER COMPLETED",{duration_ms: timer.elapsedMs(), cache: AdMemoryCache.size()
        });}
    catch (error) {
      Logger.error("AD CACHE BUILDER FAILED",{message: error.message}
      );
      throw error;
    }
    Logger.info("========================================");};

/* ============================== PART-4A LEAD REPAIR REPOSITORY ==================================== */
const LeadRepairRepository = {async countRepairableLeads() {
    const query = `SELECT COUNT(*)::BIGINT AS total FROM meta_leads
      WHERE(meta_campaign_id IS NULL OR meta_campaign_id = '' OR ad_id IS NULL OR ad_id = ''
              OR page_id IS NULL OR page_id = '' OR form_id IS NULL OR form_id = '')`;
    const { rows } = await pool.query(query);
    return Number(rows[0]?.total || 0);},

  async readLeadBatch({cursorCreatedTime = null, cursorId = null, batchSize = DEFAULT_BATCH_SIZE,}) {
    const values = [];
    let whereClause = `(meta_campaign_id IS NULL OR meta_campaign_id = '' OR ad_id IS NULL
          OR ad_id = '' OR page_id IS NULL OR page_id = '' OR form_id IS NULL OR form_id = '')`;
    if (cursorCreatedTime && cursorId) {
      values.push(cursorCreatedTime, cursorId);
      whereClause += `AND(created_time, id)>($1,$2)`;}
    values.push(batchSize);
    const limitParam = values.length;
    const query = `SELECT id, user_id, fb_lead_id, meta_campaign_id, campaign_id, ad_id,
          adset_id, page_id, form_id, raw_data, created_time FROM meta_leads
      WHERE ${whereClause}
      ORDER BY created_time ASC, id ASC
      LIMIT $${limitParam}`;

    const result = await pool.query(query, values);
    return result.rows;
  }
};

const CursorManager = {createNextCursor(rows) {
    if (!rows.length) {return null;}
    const last = rows[rows.length - 1];
    return {created_time: last.created_time, id: last.id};}};

const BatchLoader = {async *loadRepairBatches() {
    let cursor = null;
    let batchNumber = 0;
    if (state.resumeData?.lastLeadId) {
    cursor = {created_time: state.resumeData.batchCreatedTime, id: state.resumeData.lastLeadId,};
    Logger.info("RESUMING FROM LAST CURSOR", {lastLeadId: cursor.id,});}
    while (true) { const rows = await LeadRepairRepository.readLeadBatch({
            cursorCreatedTime: cursor?.created_time, cursorId: cursor?.id, batchSize: DEFAULT_BATCH_SIZE,});
      if (rows.length === 0) {Logger.success("NO MORE LEADS TO REPAIR"); break;}
      batchNumber++;
      state.currentBatch = batchNumber;
      Logger.info("LEAD BATCH LOADED",{
          batch: batchNumber, size: rows.length});
      cursor = CursorManager.createNextCursor(rows);
      state.currentLeadId = cursor?.id || null;
      state.currentCreatedTime = cursor?.created_time || null;
      yield rows;
    }}};

const startLeadRepairPipeline = async () => {
    state.totalLeads = await LeadRepairRepository.countRepairableLeads();
    Logger.info("REPAIR PIPELINE STARTED",{
        totalRepairable: state.totalLeads, batchSize: DEFAULT_BATCH_SIZE
      });
    return BatchLoader.loadRepairBatches();
  };

  /* ================================ WEBHOOK MERGE =============================================== */

const WebhookMergeService = {async loadWebhook(fbLeadId) {
    if (!fbLeadId) {return null;}
    const webhook = await WebhookRepository.findByLeadId(fbLeadId);
    if (!webhook) {Logger.warn("WEBHOOK NOT FOUND",{fbLeadId}
      );
      return null;
    }
    return webhook;
  },

  buildWebhookContext(webhook) {
    if (!webhook) {return {};}
    const value = webhook.payload?.value || {};
    return {adId: safeString(value.ad_id),
      adsetId: safeString(value.adgroup_id),
      formId: safeString(value.form_id),
      pageId: safeString(value.page_id),
      createdTime: value.created_time || null};
  }};

const CacheMergeService = {loadAdCache(adId) {
    if (!adId) {return null;}
    return CacheManager.get(adId);},

  buildCacheContext(cache) {
    if (!cache) {return {};}
    return {metaCampaignId: safeString(cache.metaCampaignId),
      campaignName: safeString(cache.campaignName),
      pageId: safeString(cache.pageId),
      creativeId: safeString(cache.creativeId),
      adsetId: safeString(cache.adsetId),
      adsetName: safeString(cache.adsetName)
    };}};

const buildMergeContext = async (lead) => {
    const webhook = await WebhookMergeService.loadWebhook(lead.fb_lead_id);
    const webhookContext = WebhookMergeService.buildWebhookContext(webhook);
    const cache = CacheMergeService.loadAdCache(webhookContext.adId);
    const cacheContext = CacheMergeService.buildCacheContext(cache);
    return {lead, webhook, cache, webhookContext, cacheContext};
  };

  /* =============================== NORMALIZE REPAIR DATA ========================================== */

const RepairNormalizer = {normalizeMetaCampaignId(value) {return safeString(value);},
  normalizeCampaignId(value) {if (!isValidUUID(value)) {return null;}
    return value;
  },
  normalizeAdId(value) {return safeString(value);},
  normalizeAdsetId(value) {return safeString(value);},
  normalizePageId(value) {return safeString(value);},
  normalizeFormId(value) {return safeString(value);}
};

/* ====================================== BUILD REPAIR OBJECT ====================================== */

const buildRepairObject = async (mergeContext) => {
    const {lead, webhookContext, cacheContext} = mergeContext;
    const repairObject = {id: lead.id, fbLeadId: lead.fb_lead_id, userId: lead.user_id,
      metaCampaignId: RepairNormalizer.normalizeMetaCampaignId(
            lead.meta_campaign_id || cacheContext.metaCampaignId),
      campaignId: RepairNormalizer.normalizeCampaignId(lead.campaign_id),
      adId: RepairNormalizer.normalizeAdId(lead.ad_id || webhookContext.adId),
      adsetId: RepairNormalizer.normalizeAdsetId(lead.adset_id || webhookContext.adsetId),
      pageId: RepairNormalizer.normalizePageId(lead.page_id || webhookContext.pageId || cacheContext.pageId),
      formId: RepairNormalizer.normalizeFormId(lead.form_id || webhookContext.formId),
      campaignName: cacheContext.campaignName || null,
      repaired: false
    };

    repairObject.repaired = (repairObject.metaCampaignId !== lead.meta_campaign_id ||
      repairObject.adId !== lead.ad_id || repairObject.adsetId !== lead.adset_id ||
      repairObject.pageId !== lead.page_id || repairObject.formId !== lead.form_id
    );
    return repairObject;
  };

const validateRepairObject = (repairObject) => {
    if (!repairObject.fbLeadId) {return false;}
    if (!repairObject.userId) {return false;}
    return true;
  };

const normalizeLeadForRepair = async (lead) => {
    const mergeContext = await buildMergeContext(lead);
    const repairObject = await buildRepairObject(mergeContext);
    if (!validateRepairObject(repairObject)) {
      addFailedLead({leadId: lead.id,
        fbLeadId: lead.fb_lead_id, reason: "INVALID_REPAIR_OBJECT"
      });
      return null;
    }
    return repairObject;
  };
  
const buildUpdatePayload = (repairObject) => {
  if (!repairObject) {return null;}
  if (!repairObject.repaired) {state.skipped++;
    return null;
  }
  return {id: repairObject.id, metaCampaignId: repairObject.metaCampaignId,
    campaignId: repairObject.campaignId, adId: repairObject.adId, adsetId: repairObject.adsetId,
    pageId: repairObject.pageId, formId: repairObject.formId};};

const buildBatchUpdatePayload = async (leads) => {
    const updates = [];
    for (const lead of leads) {state.processed++;
      const repairObject = await normalizeLeadForRepair(lead);
      if (!repairObject) {continue;}
      const payload = buildUpdatePayload(repairObject);
      if (!payload) {continue;}
      updates.push(payload);}
    return updates;
  };

const Statistics = {batchStarted() {state.batchStartedAt = Date.now();},
  batchFinished(updateCount) {
    const duration = Date.now() - state.batchStartedAt;
    Logger.info("BATCH FINISHED",{batch: state.currentBatch, repaired: updateCount,
        skipped: state.skipped, failed: state.failed, duration_ms: duration});},
  finalSummary() {Logger.success("BACKFILL SUMMARY",{
        processed: state.processed, repaired: state.updated, skipped: state.skipped,
        failed: state.failed, graphCalls: state.graphCalls, graphFailures: state.graphFailures,
        totalRepairable: state.totalLeads, runtime: formatDuration(Date.now() - state.startedAt)
});}};

const prepareRepairUpdates = async function* ()  {
    const iterator = await startLeadRepairPipeline();
    for await (const batch of iterator) {
      Statistics.batchStarted();
      const payloads = await buildBatchUpdatePayload(batch);
      yield payloads;
      Statistics.batchFinished(payloads.length);}
    Statistics.finalSummary();
  };

  /* ============================= PART-5 CAMPAIGN RESOLVER ======================================== */

const CampaignResolver = {async fromCache(repairObject) {
    if (repairObject.metaCampaignId && state.campaignCache.has(repairObject.metaCampaignId)) {
      return state.campaignCache.get(repairObject.metaCampaignId);}
    return null;
  },
  async fromMetaCampaignId(metaCampaignId) {
    if (!isValidString(metaCampaignId)) {return null;}
    const result = await pool.query(`SELECT
            id, campaign_id, meta_campaign_id, owner_user_id, page_id, campaign_name FROM meta_campaigns
        WHERE meta_campaign_id = $1 LIMIT 1`,
        [metaCampaignId]
      );
    if (result.rowCount === 0) {return null;}
    return result.rows[0];},

  async fromCampaignId(campaignId) {
    if (!isValidUUID(campaignId)) {return null;}
    const result = await pool.query(
        `SELECT
            id, campaign_id, meta_campaign_id, owner_user_id, page_id, campaign_name FROM meta_campaigns
        WHERE campaign_id = $1 LIMIT 1 `,
        [campaignId]
      );
    if (result.rowCount === 0) {return null;}
    return result.rows[0];
  }};

const validateResolvedCampaign = (campaign) => {
    if (!campaign) {return false;}
    if (!campaign.owner_user_id) {return false;}
    if (!campaign.meta_campaign_id) {return false;}
    return true;
  };

const resolveCampaign = async (repairObject) => {
    let campaign = await CampaignResolver.fromCache(repairObject);
    if (!campaign) {campaign = await CampaignResolver.fromMetaCampaignId(repairObject.metaCampaignId);}
    if (!campaign) {campaign = await CampaignResolver.fromCampaignId(repairObject.campaignId);}
    if (!validateResolvedCampaign(campaign)) {addFailedLead({
        leadId: repairObject.id, fbLeadId: repairObject.fbLeadId, reason: "CAMPAIGN_NOT_FOUND"});
      return null;
    }
    Logger.info("CAMPAIGN RESOLVED",{
        leadId: repairObject.id, campaign: campaign.meta_campaign_id, owner: campaign.owner_user_id
      });
    return campaign;
  };
  
const OwnerResolver = {async fromPage(pageId) {
    if (!isValidString(pageId)) {return null;}
    if (state.ownerCache.has(pageId)) {return state.ownerCache.get(pageId);}
    const result = await pool.query(
        `SELECT fa.user_id, fp.page_id, fp.page_name
        FROM facebook_pages fp
        INNER JOIN facebook_accounts fa ON fa.id = fp.fb_account_id
        WHERE fp.page_id = $1
        LIMIT 1`,
        [pageId]
      );
    if (result.rowCount === 0) {return null;}
    const owner = result.rows[0];
    state.ownerCache.set(pageId, owner);
    return owner;
  },

  fromCampaign(campaign) {
    if (!campaign) {return null;}
    if (!campaign.owner_user_id) {return null;}
    return {userId: campaign.owner_user_id, pageId: campaign.page_id, source: "campaign"
    };}};

const validateOwnerResolution = (campaignOwner, pageOwner) => {
  if (campaignOwner && pageOwner && campaignOwner.userId !== pageOwner.user_id) {
    Logger.warn("OWNER MISMATCH",
      {campaignOwner: campaignOwner.userId, pageOwner: pageOwner.user_id});
    return false;
  }
  return true;
};

const resolveOwner = async (repairObject, campaign) => {
  const campaignOwner = OwnerResolver.fromCampaign(campaign);
  const pageOwner = await OwnerResolver.fromPage(repairObject.pageId || campaign?.page_id );

  if (!validateOwnerResolution(campaignOwner, pageOwner)) {
    addFailedLead({leadId: repairObject.id, fbLeadId: repairObject.fbLeadId, reason: "OWNER_MISMATCH"
    });
    return null;
  }

  const ownerUserId = campaignOwner?.userId || pageOwner?.user_id || repairObject.userId ||
      null;
  if (!ownerUserId) {addFailedLead({leadId: repairObject.id, fbLeadId: repairObject.fbLeadId, reason: "OWNER_NOT_FOUND"
    });
    return null;
  }
  Logger.info("OWNER RESOLVED",
    {leadId: repairObject.id, ownerUserId, source:
        campaignOwner ? "campaign" : pageOwner ? "page" : "lead"});
  return {ownerUserId,pageId: pageOwner?.page_id || campaign?.page_id || repairObject.pageId,
    pageName: pageOwner?.page_name || null};};

const ProductionSafety = {validateTenant(repairObject, campaign, owner) {
    if (!owner) {return {valid: false, reason: "OWNER_NOT_FOUND",};}
    if (campaign && campaign.owner_user_id && owner.ownerUserId && campaign.owner_user_id !== owner.ownerUserId) {
      return {valid: false, reason: "CROSS_TENANT_DETECTED",};}
    return {valid: true,};},

  validateCampaign(repairObject, campaign) {
    if (!campaign) {return {valid: false, reason: "CAMPAIGN_NOT_FOUND",};}
    if (repairObject.metaCampaignId && campaign.meta_campaign_id && repairObject.metaCampaignId !== campaign.meta_campaign_id) {
      return {valid: false, reason:"META_CAMPAIGN_MISMATCH",};}
    if (repairObject.campaignId && campaign.campaign_id && repairObject.campaignId !== campaign.campaign_id) {
      return {valid: false, reason: "CAMPAIGN_UUID_MISMATCH",};}
    return {valid: true,};},

  validatePage(repairObject, campaign, owner) {
    const expectedPage = campaign?.page_id || owner?.pageId || null;
    if (!expectedPage) {return {valid: true,};}
    if (repairObject.pageId && repairObject.pageId !== expectedPage) {
      return {valid: false, reason: "PAGE_MISMATCH",};}
    return {valid: true,};},

  validateOwner(repairObject, owner) {
    if (!owner) {return {valid: false, reason:"OWNER_NOT_FOUND",};}
    if (repairObject.userId && owner.ownerUserId && repairObject.userId !== owner.ownerUserId) {
      Logger.warn("USER OWNER CHANGED",{leadId: repairObject.id, oldUser: repairObject.userId,
          newUser: owner.ownerUserId,});}
    return {valid: true,};}};

const validateRepairPayload =(repairObject, campaign, owner) => {
  const validations = [ProductionSafety.validateTenant(repairObject, campaign, owner),
    ProductionSafety.validateCampaign(repairObject, campaign),
    ProductionSafety.validatePage(repairObject, campaign, owner),
    ProductionSafety.validateOwner(repairObject, owner)];
  for (const result of validations) {
    if (!result.valid) {addFailedLead({leadId: repairObject.id, fbLeadId: repairObject.fbLeadId, reason: result.reason,
      });
      Logger.warn("REPAIR REJECTED",
        {leadId: repairObject.id, reason: result.reason,
        });
      return false;
    }}
  Logger.info("PRODUCTION SAFETY PASSED",
    {leadId: repairObject.id, fbLeadId: repairObject.fbLeadId,});
  return true;
};

const buildFinalRepairPayload = async (repairObject) => {
  const campaign = await resolveCampaign(repairObject);
  if (!campaign) {return null;}
  const owner = await resolveOwner(repairObject, campaign);
  if (!owner) {return null;}
  const safe = validateRepairPayload(repairObject, campaign,owner);
  if (!safe) {return null;}
  return {id: repairObject.id, fbLeadId: repairObject.fbLeadId,
    userId: owner.ownerUserId, ownerUserId: owner.ownerUserId,
    campaignId: campaign.campaign_id, metaCampaignId: campaign.meta_campaign_id, campaignName: campaign.campaign_name,
    pageId: owner.pageId, pageName: owner.pageName,
    adId: repairObject.adId, adsetId: repairObject.adsetId, formId: repairObject.formId,
    repairedAt: new Date(), source: "BACKFILL"};};

const resolveRepairBatch = async (updates) => {
  const finalUpdates = [];
  for (const repairObject of updates) {
    const payload = await buildFinalRepairPayload(repairObject);
    if (!payload) {continue;}
    finalUpdates.push(payload);}
  Logger.info("FINAL RESOLUTION COMPLETE",
    {batch: state.currentBatch, resolved: finalUpdates.length, skipped: state.skipped, failed: state.failed
    });
  return finalUpdates;
};

const RepairStatistics = {beforeUpdate(payloads) {
    Logger.info("DB UPDATE READY",
      {batch: state.currentBatch, payloads: payloads.length, processed: state.processed,
        repaired: state.updated, skipped: state.skipped, failed: state.failed
      });}};

/* ========================== PART-6 DATABASE UPDATE ENGINE ============================ */

const MAX_DB_RETRIES = 3;
const DEADLOCK_ERRORS = ["40P01", "40001",];
const shouldRetryDatabaseError = (error) => {return DEADLOCK_ERRORS.includes(error?.code);};
const updateSingleLead = async (client, payload) => {const result = await client.query(`UPDATE meta_leads
    SET user_id = $2, campaign_id = $3, meta_campaign_id = $4, page_id = $5, ad_id = $6, adset_id = $7,
        form_id = $8, updated_at = NOW() WHERE id = $1 RETURNING id`,
    [payload.id, payload.userId, payload.campaignId, payload.metaCampaignId, payload.pageId, payload.adId, payload.adsetId, payload.formId,]);
     return result.rowCount;};

     const executeBulkUpdate = async (client, payloads) => {for (const payload of payloads) {
    const updated = await updateSingleLead(client, payload);
    if (updated > 0) {state.updated++;} else {state.skipped++;
      Logger.warn("Lead update skipped", {leadId: payload.id,});}}};

/* =========================================== DATABASE TRANSACTION ================================== */

const executeDatabaseTransaction = async (payloads) => {
  if (payloads.length === 0) {
    Logger.warn("NO PAYLOAD AVAILABLE FOR UPDATE");
    return;
  }
  let attempt = 0;
  while (attempt < MAX_DB_RETRIES) {
    const client = await pool.connect();
    state.client = client;
    try {attempt++;
      Logger.info("DATABASE TRANSACTION START",
        {batch: state.currentBatch, attempt, records: payloads.length,});
      await client.query("BEGIN");
      await executeBulkUpdate(client, payloads);
      await client.query("COMMIT");
      Logger.success("DATABASE COMMIT SUCCESS",
        {batch: state.currentBatch, updated: payloads.length,});
      client.release();
      state.client = null;
      return;
    } catch (error) {await client.query("ROLLBACK");
      client.release();
      state.client = null;
      Logger.error("DATABASE ROLLBACK",
        {batch: state.currentBatch, attempt, error: error.message, code: error.code,});
      if (shouldRetryDatabaseError(error) && attempt < MAX_DB_RETRIES) {
        Logger.warn("RETRY DATABASE TRANSACTION",
          {nextAttempt: attempt + 1,});
        await sleep(attempt * 1500);
        continue;
      }
      throw error;
    }}};

const updateRepairBatch = async (updates) => {
  const timer = new PerformanceTimer();
  RepairStatistics.beforeUpdate(updates);
  await executeDatabaseTransaction(updates);
  Logger.success("BATCH UPDATE COMPLETE",
    {batch: state.currentBatch, updated: state.updated, duration: timer.elapsedMs(),
    });};

const ResumeEngine = {load() {
    try {
      if (!fs.existsSync(RESUME_FILE) ) {
        Logger.info("NO RESUME FILE FOUND");
        state.resumeData = null;
        return null;
      }
      const raw = fs.readFileSync(RESUME_FILE, "utf8");
      const data = JSON.parse(raw);
      state.resumeData = data;
      Logger.success("RESUME FILE LOADED",
        {batch: data.batch, processed: data.processed, updated: data.updated, failed: data.failed, 
          lastLeadId: data.lastLeadId, batchCreatedTime: data.batchCreatedTime}
      );
      return data;
    } catch (error) {
      Logger.error("LOAD RESUME FAILED",
        {error: error.message});
      state.resumeData = null;
      return null;
    }
  },
  save() {
    try {
      const payload = {version: VERSION,
        savedAt: new Date().toISOString(), batch: state.currentBatch,
        processed: state.processed, updated: state.updated, skipped: state.skipped, failed: state.failed, graphCalls: state.graphCalls,
        graphFailures: state.graphFailures, lastLeadId: state.currentLeadId, batchCreatedTime: state.currentCreatedTime,};
      fs.writeFileSync(RESUME_FILE, JSON.stringify(payload, null, 2));
      state.resumeData = payload;
      Logger.info("RESUME SAVED",
        {batch: payload.batch, processed: payload.processed, lastLeadId: payload.lastLeadId
        });
    } catch (error) {
      Logger.error("SAVE RESUME FAILED",
        {error: error.message
        });}},
  clear() {
    try {
      if (fs.existsSync(RESUME_FILE)) {
        fs.unlinkSync(RESUME_FILE);}
      state.resumeData = null;
      Logger.success("RESUME FILE REMOVED");
    } catch (error) {
      Logger.error("REMOVE RESUME FAILED",
        {error: error.message}
      );}}};

const loadResumeState = () => {return ResumeEngine.load();};
const saveResumeState = () => {ResumeEngine.save();};
const clearResumeState = () => {ResumeEngine.clear();};

/* ==============================PART-6 BATCH RUNNER =========================================== */

const BatchRunner = {async run() {
    Logger.info("==========================================");
    Logger.info("BACKFILL BATCH RUNNER START");
    const timer = new PerformanceTimer();
    let batchNumber = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    try {await buildMemoryCache();
      const iterator = prepareRepairUpdates();
      for await (const repairBatch of iterator) {
        if (state.shuttingDown) {Logger.warn("Shutdown requested. Batch loop stopped.");
          break;
        }
        batchNumber++;
        state.currentBatch = batchNumber;
        Logger.info("------------------------------------------");
        Logger.info("PROCESSING BATCH",
          {batch: batchNumber, repairObjects: repairBatch.length,});
        const finalPayloads = await resolveRepairBatch(repairBatch);
        if (finalPayloads.length === 0) {
          Logger.warn("Batch skipped. Nothing to update.",
            {batch: batchNumber,});
          continue;}
        await updateRepairBatch(finalPayloads);
        saveResumeState();
        totalUpdated = state.updated;
        totalSkipped = state.skipped;
        totalFailed = state.failed;
        const progress = state.totalLeads === 0 ? 100 : Number(
                ((state.processed / state.totalLeads) * 100).toFixed(2));
        Logger.success("BATCH COMPLETE",
          {batch: batchNumber, processed: state.processed, updated: totalUpdated,
            skipped: totalSkipped, failed: totalFailed, progress: `${progress}%`,
          });}

      Logger.success("BACKFILL RUNNER COMPLETED",
        {batches: batchNumber, processed: state.processed,
          updated: totalUpdated, skipped: totalSkipped, failed: totalFailed, duration: timer.elapsedSeconds(),
        }); 
      } catch (error) {
      Logger.error("BATCH RUNNER FAILED",
        {batch: batchNumber, error: error.message,});
      saveResumeState();
      throw error;
    }},};

/* ============================ PART-6D ===================================
   MAIN()
   Bootstrap
   Shutdown
   SIGINT
   SIGTERM
   Final Summary
========================================================================== */

const printFinalSummary = () => {
  Logger.success("========================================");

  Logger.success("BACKFILL COMPLETED", {
    processed: state.processed, updated: state.updated, skipped: state.skipped, failed: state.failed,
    graphCalls: AdCacheState.graphRequests, graphFailures: AdCacheState.graphFailures, cacheSize: AdMemoryCache.size(),
    duration: formatDuration(Date.now() - state.startedAt),
  });

  Logger.success("========================================");
};

const shutdownBackfill = async () => {
  try {saveResumeState();} catch {}
  try {writeFailedReport();} catch {}
  try {printFinalSummary();} catch {}
};

process.on("SIGINT", async () => {Logger.warn("SIGINT RECEIVED");
  state.shuttingDown = true;
  await shutdownBackfill();
  process.exit(0);
});

process.on("SIGTERM", async () => {Logger.warn("SIGTERM RECEIVED");
  state.shuttingDown = true;
  await shutdownBackfill();
  process.exit(0);
});

const runBackfillMetaLeads = async () => {
  const timer = new PerformanceTimer();
  Logger.info("========================================");
  Logger.info("BACKFILL META LEADS START");
  Logger.info("========================================");

  try {await bootstrap();
    loadResumeState();
    try {await BatchRunner.run();
       clearResumeState();
    } finally {}
    Logger.success("BACKFILL FINISHED", {duration_ms: timer.elapsedMs(),});
  } catch (error) {
    Logger.error("BACKFILL FAILED", {message: error.message, stack: error.stack,});
    addFailedLead({stage: "MAIN", reason: error.message,});
    throw error;
  } finally {
    await shutdownBackfill();
    Logger.info("========================================");
    Logger.info("BACKFILL META LEADS END");
    Logger.info("========================================");

  }
};
export { runBackfillMetaLeads as backfillMetaLeads };
if (process.argv[1] && process.argv[1].endsWith("BackfillMetaLeads.js")) {
  runBackfillMetaLeads().then(() => {process.exit(0);}).catch(() => {process.exit(1);});
}