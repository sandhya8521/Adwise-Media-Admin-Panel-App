// backend/routes/facebookIntegrationRoutes.js

import express from "express";
import jwt from "jsonwebtoken";
import { resolveBusiness } from "../middlewares/businessMiddleware.js";
import { rowInBusiness } from "../utils/businessScope.js";
import {
  claimAppLogin,
  finishAppLogin,
  redeemAppLogin,
  startAppLogin,
} from "../services/FacebookAppLogin.js";
import axios from "axios";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHmac,
} from "node:crypto";

import pool from "../config/db.js";

import {
  ALLOWED_AD_ACCOUNT_IDS,
} from "../config/adAccountAllowlist.js";

const router = express.Router();

const version = "v23.0";

const graph = `https://graph.facebook.com/${version}`;

const random = () => randomBytes(32).toString("hex");

const cleanId = (id) => String(id).replace(/^act_/, "");

const allowed = new Set(
  Array.from(ALLOWED_AD_ACCOUNT_IDS, cleanId)
);

/* =========================
   FACEBOOK APPROVED PERMISSIONS
========================= */

const scopes = [
  "public_profile",
  "email",
  "pages_show_list",
  "pages_read_engagement",
  "business_management",
  "pages_manage_ads",
  "leads_retrieval",
  "ads_management",
  "ads_read",
];

// Enable after Meta approval
if (process.env.FB_REQUEST_PAGE_METADATA === "true") {
  scopes.push("pages_manage_metadata");
}

/* =========================
   Middleware: Authenticate JWT
========================= */

function authenticate(req, res, next) {
  try {
    const token =
      req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];

    const user = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (!user.id) {
      throw new Error("Invalid user");
    }

    req.userId = user.id;

  } catch {
    return res.status(401).json({
      message: "Invalid or missing login token",
    });
  }

  next();
}

/* =========================
   COOKIE CONFIGURATION
========================= */

function cookieOptions() {
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax",

    secure:
      process.env.NODE_ENV === "production" ||
      process.env.FACEBOOK_REDIRECT_URI?.startsWith(
        "https://"
      ) === true,
  };
}

function readCookie(req, name) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((c) => c.startsWith(name + "="))
    ?.slice(name.length + 1);
}

/* =========================
   TOKEN SECURITY
========================= */

function key(ref) {
  return createHmac(
    "sha256",
    process.env.FACEBOOK_APP_SECRET
  )
    .update("fb-connect:" + ref)
    .digest();
}

function seal(token, ref) {
  const iv = randomBytes(12);

  const cipher = createCipheriv(
    "aes-256-gcm",
    key(ref),
    iv
  );

  const data = Buffer.from(
    JSON.stringify({
      token,
      expires: Date.now() + 300000,
    })
  );

  return Buffer.concat([
    iv,
    cipher.update(data),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64url");
}

function unseal(value, ref) {
  if (
    typeof ref !== "string" ||
    !/^[a-f0-9]{64}$/.test(ref) ||
    !value
  ) {
    throw new Error("Invalid Facebook login");
  }

  const buf = Buffer.from(value, "base64url");

  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(ref),
    buf.subarray(0, 12)
  );

  decipher.setAuthTag(buf.subarray(-16));

  const obj = JSON.parse(
    Buffer.concat([
      decipher.update(buf.subarray(12, -16)),
      decipher.final(),
    ]).toString()
  );

  if (!obj.token || obj.expires <= Date.now()) {
    throw new Error("Facebook login expired");
  }

  return obj.token;
}

/* =========================
   SAFE ERROR LOGS
========================= */

function report(label, err) {
  const e = err.response?.data?.error;

  console.error(label, {
    status: err.response?.status,
    code: e?.code ?? err.code,
    subcode: e?.error_subcode,
    trace: e?.fbtrace_id,
  });
}

/* =========================
   FACEBOOK API OPTIONS
========================= */

function options(token, params) {
  return {
    headers: {
      Authorization: "Bearer " + token,
    },
    params,
    timeout: 15000,
  };
}

/* =========================
   FACEBOOK PAGINATION
   FETCH ALL AVAILABLE DATA
========================= */

async function list(token, edge, fields) {
  const rows = [];

  const seen = new Set();

  let after;

  for (;;) {
    const { data } = await axios.get(
      graph + "/me/" + edge,

      options(token, {
        fields,
        limit: 100,
        after,
      })
    );

    if (!Array.isArray(data?.data)) {
      throw new Error("Invalid Graph API response");
    }

    rows.push(...data.data);

    if (!data.paging?.next) {
      return rows;
    }

    after = data.paging.cursors?.after;

    if (
      !after ||
      seen.has(after) ||
      seen.size >= 100
    ) {
      throw new Error("Invalid Facebook pagination");
    }

    seen.add(after);
  }
}

function facebookLoginUrl(state) {
  return (
    "https://www.facebook.com/" +
    version +
    "/dialog/oauth?" +
    new URLSearchParams({
      client_id: process.env.FACEBOOK_APP_ID,
      redirect_uri: process.env.FACEBOOK_REDIRECT_URI,
      response_type: "code",
      scope: scopes.join(","),
      auth_type: "rerequest",
      state,
    })
  );
}

async function exchangeCode(code) {
  const { data } = await axios.get(graph + "/oauth/access_token", {
    params: {
      client_id: process.env.FACEBOOK_APP_ID,
      client_secret: process.env.FACEBOOK_APP_SECRET,
      redirect_uri: process.env.FACEBOOK_REDIRECT_URI,
      code,
    },
    timeout: 15000,
  });

  if (!data.access_token) {
    throw new Error("Facebook access token not received");
  }

  return data.access_token;
}

/** Ends an app login by sending the browser back to the app. */
async function finishInApp(res, state, code) {
  const params = new URLSearchParams({ state });

  try {
    if (typeof code !== "string" || !code) {
      params.set("error", "cancelled");
    } else {
      params.set(
        "login_code",
        await finishAppLogin(state, await exchangeCode(code), seal)
      );
    }
  } catch (err) {
    report("Facebook app callback error", err);
    params.set("error", "failed");
  }

  return res.redirect("motto06facebook://oauth/callback?" + params);
}

/* =========================
   STEP 1
   Redirect to Facebook Login
========================= */

router.get("/auth/facebook", (req, res) => {
  const env = process.env;

  if (
    !env.FACEBOOK_APP_ID ||
    !env.FACEBOOK_APP_SECRET ||
    !env.FACEBOOK_REDIRECT_URI ||
    !env.FRONTEND_URL ||
    !env.JWT_SECRET
  ) {
    return res.status(500).json({
      message: "Missing Facebook or login configuration",
    });
  }

  const state = random();

  res.set("Cache-Control", "no-store");

  res.cookie("fb_state", state, {
    ...cookieOptions(),
    maxAge: 600000,
  });


  console.log(
    "FB APPROVED SCOPES REQUESTED:",
    scopes
  );

  return res.redirect(facebookLoginUrl(state));
});

/* =========================
   STEP 1 (MOBILE APP)
   Start Facebook Login
========================= */

router.post(
  "/auth/facebook/start",
  authenticate,
  async (req, res) => {
    const env = process.env;

    if (
      !env.FACEBOOK_APP_ID ||
      !env.FACEBOOK_APP_SECRET ||
      !env.FACEBOOK_REDIRECT_URI
    ) {
      return res.status(500).json({
        success: false,
        message: "Missing Facebook configuration",
      });
    }

    try {
      const { state, verifier } = await startAppLogin(req.userId);

      res.set("Cache-Control", "no-store");

      return res.json({
        success: true,
        login_url: facebookLoginUrl(state),
        verifier,
        state,
      });
    } catch (err) {
      report("Facebook app login start error", err);

      return res.status(500).json({
        success: false,
        message: "Unable to start Facebook login",
      });
    }
  }
);

/* =========================
   STEP 2
   FACEBOOK CALLBACK
========================= */

router.get(
  "/auth/facebook/callback",
  async (req, res) => {
    res.set("Cache-Control", "no-store");

    res.set("Referrer-Policy", "no-referrer");

    const { state, code } = req.query;

    try {
      if (typeof state === "string" && (await claimAppLogin(state))) {
        return await finishInApp(res, state, code);
      }
    } catch (err) {
      report("Facebook app login lookup error", err);

      return res.status(500).send(
        "Facebook login failed. Please try again."
      );
    }

    if (
      !state ||
      state !== readCookie(req, "fb_state")
    ) {
      return res.status(400).send(
        "Login state expired. Restart Facebook login."
      );
    }

    res.clearCookie(
      "fb_state",
      cookieOptions()
    );

    if (typeof code !== "string" || !code) {
      return res.status(400).send(
        "Facebook login cancelled"
      );
    }

    try {
      const token = await exchangeCode(code);

      // Temporary login reference

      const ref = random();

      res.cookie(
        "fb_pending",

        seal(token, ref),

        {
          ...cookieOptions(),

          maxAge: 300000,
        }
      );

      const redirectUrl = new URL(
        process.env.FRONTEND_URL.replace(
          /\/$/,
          ""
        ) + "/dashboard/integrations"
      );

      // Frontend receives temporary reference

      redirectUrl.searchParams.set(
        "access_token",
        ref
      );

      console.log("FACEBOOK LOGIN SUCCESS");

      return res.redirect(
        redirectUrl.toString()
      );

    } catch (err) {
      report("Facebook callback error", err);

      return res.status(502).send(
        "Facebook authentication failed. Please reconnect."
      );
    }
  }
);

/* =========================
   DATABASE SAVE FUNCTION
========================= */

async function save(
  userId,
  user,
  token,
  pages,
  ads,
  business
) {
  const db = await pool.connect();

  async function upsert(sql, args) {
    const result = await db.query(sql, args);

    if (!result.rows.length) {
      throw Object.assign(
        new Error("Facebook account conflict"),
        {
          code: "FB_LINK_CONFLICT",
        }
      );
    }

    return result.rows[0];
  }

  try {
    await db.query("BEGIN");

    /* =========================
       SAVE FACEBOOK ACCOUNT
    ========================= */

    const account = await upsert(
      `
      INSERT INTO facebook_accounts (
        user_id,
        facebook_user_id,
        facebook_name,
        user_access_token,
        facebook_ad_account_id
      )

      VALUES ($1, $2, $3, $4, $5)

      ON CONFLICT (facebook_user_id)

      DO UPDATE SET

        facebook_name =
          EXCLUDED.facebook_name,

        user_access_token =
          EXCLUDED.user_access_token,

        facebook_ad_account_id =
          EXCLUDED.facebook_ad_account_id,

        updated_at = CURRENT_TIMESTAMP

      WHERE facebook_accounts.user_id =
        EXCLUDED.user_id

      RETURNING id
      `,

      [
        userId,
        user.id,
        user.name,
        token,

        ads.length
          ? cleanId(ads[0].id)
          : null,
      ]
    );

    const fbAccountId = account.id;

    /* =========================
       SAVE MULTIPLE AD ACCOUNTS
    ========================= */

    // An ad account follows the user's latest Facebook login. One held by a
    // different user stays there; it must not block the Pages below.
    for (const ad of ads) {
      await db.query(
        `
        INSERT INTO facebook_ad_accounts (
          fb_account_id,
          ad_account_id,
          ad_account_name,
          account_status
        )

        VALUES ($1, $2, $3, $4)

        ON CONFLICT (ad_account_id)

        DO UPDATE SET

          fb_account_id =
            EXCLUDED.fb_account_id,

          ad_account_name =
            EXCLUDED.ad_account_name,

          account_status =
            EXCLUDED.account_status,

          updated_at = CURRENT_TIMESTAMP

        WHERE facebook_ad_accounts.fb_account_id IS NULL
          OR facebook_ad_accounts.fb_account_id IN (
            SELECT id FROM facebook_accounts WHERE user_id = $5
          )
        `,

        [
          fbAccountId,

          cleanId(ad.id),

          ad.name,

          ad.account_status,

          userId,
        ]
      );
    }

    /* =========================
       SAVE FACEBOOK PAGES
    ========================= */

    // Pages linked to another of this user's businesses, and Pages linked to a
    // different user. Neither stops the remaining Pages from connecting.
    const otherPages = [];
    const blockedPages = [];

    for (const page of pages) {
      const { rows: [saved] } = await db.query(
        `
        INSERT INTO facebook_pages (
          fb_account_id,
          page_id,
          page_name,
          page_access_token,
          is_active,
          business_id
        )

        VALUES ($1, $2, $3, $4, true, $5)

        ON CONFLICT (page_id)

        DO UPDATE SET

          fb_account_id =
            EXCLUDED.fb_account_id,

          page_name =
            EXCLUDED.page_name,

          page_access_token =
            EXCLUDED.page_access_token,

          updated_at = CURRENT_TIMESTAMP,

          is_active = true,

          -- A connected Page stays with its business. Disconnect it there
          -- first to move it to another one.
          business_id = CASE
            WHEN facebook_pages.is_active THEN facebook_pages.business_id
            ELSE EXCLUDED.business_id
          END

        WHERE facebook_pages.fb_account_id IS NULL
          OR facebook_pages.fb_account_id IN (
            SELECT id FROM facebook_accounts WHERE user_id = $6
          )

        RETURNING page_id, business_id
        `,

        [
          fbAccountId,
          page.id,
          page.name,
          page.access_token,
          business.id,
          userId,
        ]
      );

      if (!saved) {
        blockedPages.push(page.id);
      } else if ((saved.business_id ?? business.defaultId) !== business.id) {
        otherPages.push(page.id);
      }
    }

    if (blockedPages.length === pages.length) {
      throw Object.assign(
        new Error("Facebook Pages linked to another user"),
        { code: "FB_LINK_CONFLICT" }
      );
    }

    await db.query("COMMIT");

    console.log(
      "FACEBOOK DATABASE SAVE SUCCESS"
    );

    return { otherPages, blockedPages };

  } catch (err) {
    await db.query("ROLLBACK");

    throw err;

  } finally {
    db.release();
  }
}

/* =========================
   STEP 3
   CONNECT FACEBOOK
========================= */

router.post(
  "/connect",
  authenticate,
  resolveBusiness,
  async (req, res) => {
    let token;

    try {
      const loginCode = req.body?.login_code;

      token = loginCode
        ? unseal(
            await redeemAppLogin(
              req.userId,
              loginCode,
              req.body.verifier
            ),
            loginCode
          )
        : unseal(
            readCookie(req, "fb_pending"),

            req.body?.access_token
          );

    } catch {
      return res.status(400).json({
        success: false,

        code: "FB_LOGIN_EXPIRED",

        message:
          "Facebook login expired. Please connect again.",
      });
    }

    try {
      /* =========================
         1. GET FACEBOOK USER
      ========================= */

      const { data: user } = await axios.get(
        graph + "/me",

        options(token, {
          fields: "id,name",
        })
      );

      console.log("FB USER ID:", user.id);

      /* =========================
         2. CHECK PERMISSIONS
      ========================= */

      const permissions = await list(
        token,
        "permissions",
        "permission,status"
      );

      const grants = new Set(
        permissions
          .filter(
            (p) => p.status === "granted"
          )
          .map((p) => p.permission)
      );

      console.log(
        "FB GRANTED PERMISSIONS:",
        [...grants]
      );

      const missingPermissions = [
        "pages_show_list",
        "business_management",
      ].filter((p) => !grants.has(p));

      console.log(
        "FB MISSING PERMISSIONS:",
        missingPermissions
      );

      if (!grants.has("pages_show_list")) {
        return res.status(403).json({
          success: false,

          code: "FB_PAGE_PERMISSION",

          missingPermissions,

          message:
            "Grant pages_show_list and select the client Page during Facebook login.",
        });
      }

      /* =========================
         3. FETCH ALL FACEBOOK PAGES
      ========================= */

      const found = await list(
        token,

        "accounts",

        "id,name,access_token,tasks"
      );

      const pages = found.filter(
        (page) =>
          page.id && page.access_token
      );

      console.log(
        "TOTAL FACEBOOK PAGES:",
        found.length
      );

      console.log(
        "USABLE FACEBOOK PAGES:",
        pages.length
      );

      console.log(
        "FB PAGE DETAILS:",

        found.map((page) => ({
          id: page.id,

          name: page.name,

          tasks: page.tasks,

          hasPageToken: Boolean(
            page.access_token
          ),
        }))
      );

      /* =========================
         NO PAGE FOUND HANDLING
      ========================= */

      if (!pages.length) {
        return res.status(403).json({
          success: false,

          code: found.length
            ? "FB_PAGE_TOKEN_MISSING"
            : "FB_NO_PAGES",

          missingPermissions,

          message: found.length
            ? "Pages returned without usable Page tokens. Check assigned Page tasks."

            : missingPermissions.length
            ? "Grant business_management and reconnect the client Page."

            : "No Pages returned. Check the selected Page and your role in its Business Portfolio.",
        });
      }

      const warnings = [];

      if (missingPermissions.length) {
        warnings.push(
          "Business Pages may be missing. Grant business_management."
        );
      }

      if (pages.length < found.length) {
        warnings.push(
          "Skipped Pages without usable Page tokens."
        );
      }

      /* =========================
         4. FETCH MULTIPLE AD ACCOUNTS
      ========================= */

      const allAdAccounts = await list(
        token,

        "adaccounts",

        "id,name,account_status"
      );

      const ads = allAdAccounts.filter(
        (account) =>
          allowed.has(cleanId(account.id))
      );

      console.log(
        "TOTAL AD ACCOUNTS:",
        allAdAccounts.length
      );

      console.log(
        "ALLOWED AD ACCOUNTS:",
        ads.length
      );

      if (!ads.length) {
        warnings.push(
          "No allowed ad account found."
        );
      }

      /* =========================
         5. SAVE DATABASE
      ========================= */

      const saved = await save(
        req.userId,
        user,
        token,
        pages,
        ads,
        req.business
      );
      const otherPages = new Set(saved.otherPages);
      const blockedPages = new Set(saved.blockedPages);

      if (blockedPages.size) {
        warnings.push(
          "Already linked to a different AdWise account: " +
            pages
              .filter((page) => blockedPages.has(page.id))
              .map((page) => page.name)
              .join(", ")
        );
      }

      if (otherPages.size) {
        warnings.push(
          "Already linked to another of your businesses: " +
            pages
              .filter((page) => otherPages.has(page.id))
              .map((page) => page.name)
              .join(", ") +
            ". Disconnect there first to use it here."
        );
      }

      res.clearCookie(
        "fb_pending",
        cookieOptions()
      );

      /* =========================
         6. META LEAD WEBHOOK
      ========================= */

      const subscribed = new Set();

      if (
        !grants.has("pages_manage_metadata")
      ) {
        console.log(
          "pages_manage_metadata permission missing"
        );

        warnings.push(
          "Lead webhook subscription skipped. pages_manage_metadata was not granted."
        );

      } else {
        for (const page of pages) {
          if (blockedPages.has(page.id)) continue;

          try {
            const { data } = await axios.post(
              graph +
                "/" +
                page.id +
                "/subscribed_apps",

              null,

              options(page.access_token, {
                subscribed_fields: "leadgen",
              })
            );

            if (!data?.success) {
              throw new Error(
                "Subscription declined"
              );
            }

            subscribed.add(page.id);

            console.log(
              "PAGE SUBSCRIBED:",
              page.id
            );

          } catch (err) {
            report(
              "PAGE SUBSCRIPTION FAILED",
              err
            );

            warnings.push(
              "Lead webhook subscription failed for Page " +
                page.id
            );
          }
        }
      }

      /* =========================
         SUCCESS RESPONSE
      ========================= */

      return res.json({
        success: true,

        message:
          "Facebook account and pages connected successfully",

        totalPages: pages.length,

        totalAdAccounts: ads.length,

        pages: pages.filter(
          ({ id }) => !otherPages.has(id) && !blockedPages.has(id)
        ).map(
          ({ id, name, tasks }) => ({
            id,

            name,

            tasks,

            subscribedNow:
              subscribed.has(id),
          })
        ),

        warnings,

        missingPermissions,
      });

    } catch (err) {
      report("Facebook connect error", err);

      if (err.code === "FB_LINK_CONFLICT") {
        return res.status(409).json({
          success: false,

          code: err.code,

          message:
            "Facebook account, ad account or Page already linked elsewhere. No changes saved.",
        });
      }

      const e = err.response?.data?.error;

      if (e) {
        return res.status(502).json({
          success: false,

          message:
            "Facebook request failed. Check token and permissions.",

          graphCode: e.code,

          graphSubcode: e.error_subcode,

          trace: e.fbtrace_id,
        });
      }

      return res.status(500).json({
        success: false,

        message:
          "Failed to connect Facebook account",
      });
    }
  }
);

/* =========================
   STEP 4
   GET CONNECTED PAGES
========================= */

router.get(
  "/pages",
  authenticate,
  resolveBusiness,
  async (req, res) => {
    try {
      const result = await pool.query(
        `
        SELECT

          fp.fb_account_id,
          fp.page_id,
          fp.page_name,
          fp.is_active,

          fa.id,
          fa.facebook_user_id,
          fa.facebook_name,
          fa.facebook_ad_account_id

        FROM facebook_pages fp

        JOIN facebook_accounts fa

          ON fa.id = fp.fb_account_id

        WHERE fa.user_id = $1

        AND fp.is_active = true

        AND ${rowInBusiness("fp", "$2", "$3")}

        ORDER BY fp.page_name
        `,

        [req.userId, req.business.id, req.business.defaultId]
      );

      return res.json({
        success: true,

        pages: result.rows,
      });

    } catch (err) {
      report("Facebook pages error", err);

      return res.status(500).json({
        success: false,

        message:
          "Failed to fetch Facebook pages",
      });
    }
  }
);

/* =========================
   STEP 5
   DISCONNECT FACEBOOK PAGE
========================= */

/**
 * Once a Facebook login has no connected Page left, remove the app from it.
 * Otherwise Facebook remembers the old Page selection and the next login
 * returns the same Pages without offering new ones.
 */
async function revokeIfUnused(fbAccountId) {
  const { rows: [account] } = await pool.query(
    `
    SELECT facebook_user_id, user_access_token
    FROM facebook_accounts fa
    WHERE fa.id = $1
      AND fa.user_access_token IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM facebook_pages fp
        WHERE fp.fb_account_id = fa.id AND fp.is_active = true
      )
    `,
    [fbAccountId]
  );

  if (!account) return;

  await axios.delete(
    graph + "/" + account.facebook_user_id + "/permissions",
    options(account.user_access_token)
  );
}

router.post(
  "/disconnect",
  authenticate,
  async (req, res) => {
    const { page_id } = req.body;

    if (!page_id) {
      return res.status(400).json({
        message: "Page ID required",
      });
    }

    try {
      const result = await pool.query(
        `
        UPDATE facebook_pages

        SET

          is_active = false,

          updated_at = CURRENT_TIMESTAMP

        WHERE page_id = $1

        AND fb_account_id IN (

          SELECT id

          FROM facebook_accounts

          WHERE user_id = $2

        )

        RETURNING fb_account_id
        `,

        [page_id, req.userId]
      );

      if (!result.rowCount) {
        return res.status(404).json({
          success: false,

          message: "Page not found",
        });
      }

      // The Page is already disconnected here; an expired token must not turn
      // that into an error.
      try {
        await revokeIfUnused(result.rows[0].fb_account_id);
      } catch (err) {
        report("Facebook permission revoke failed", err);
      }

      return res.json({
        success: true,

        message:
          "Page disconnected successfully",
      });

    } catch (err) {
      report("Facebook disconnect error", err);

      return res.status(500).json({
        success: false,

        message:
          "Failed to disconnect page",
      });
    }
  }
);

export default router;