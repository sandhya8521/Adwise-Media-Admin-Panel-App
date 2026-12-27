// Must be the first import — see src/config/loadEnv.js for why.
import "./src/config/loadEnv.js";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { setSocketInstance } from "./src/config/Socket.js"
import { Server } from "socket.io";
import http from "http";

// Users backend file import Here
import authRoutes from "./src/routes/authRoutes.js";
import dashboardRoutes from "./src/routes/dashboardRoutes.js";
import facebookRoutes from "./src/routes/facebookIntegrationRoutes.js"; 
import { verifyToken } from "./src/middlewares/authMiddleware.js";
import planRoutes from "./src/routes/planRoutes.js"
import paymentRoutes from './src/routes/paymentRoutes.js'
import formsRoutes from "./src/routes/formsRoutes.js"
import metaRoutes from "./src/routes/MetaRoutes.js"
import campaignRoutes from "./src/routes/CampaignRoutes.js";
import cron from "node-cron"; 
import runCampaignSyncJob from "./src/jobs/SyncCampaignsJob.js"; 
import {startPendingCampaignRepairWorker,} from "./src/services/ProcessMetaLead.js"
import { startWebhookWorker } from "./src/workers/WebhookWorker.js"
import adminRoutes from "./src/routes/admin.routes.js" // for backfileMetaLeads.js
import userRoutes from "./src/routes/userRoutes.js"
import businessRoutes from "./src/routes/businessRoutes.js"
import designTemplateRoutes from "./src/routes/designTemplateRoutes.js"
import designRequestRoutes from "./src/routes/designRequestRoutes.js"

// Admin backend File Import Here 

import budgetAllocationRoutes from "./src/admin/budgetAllocation/route.js"
import adminPanel from "./src/admin/panel/route.js"

const app = express();

const IS_PRODUCTION = process.env.NODE_ENV === "production";

// Trust the first hop (reverse proxy / load balancer) only in production,
// where one actually sits in front of this process. Enabling it in local
// dev (with no real proxy) would let any client spoof its own IP via the
// X-Forwarded-For header and dodge the rate limiters below.
if (IS_PRODUCTION) {
  app.set("trust proxy", 1);
}

// 🔒 Force HTTPS in production (defense against MITM — a plain HTTP hop
// can be intercepted/altered in transit; this closes that off at the
// application layer. The TLS termination itself still happens one layer
// up, at the load balancer / reverse proxy — this just refuses to serve
// a request that arrived over plain HTTP).
app.use((req, res, next) => {
  if (IS_PRODUCTION && req.headers["x-forwarded-proto"] === "http") {
    return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  }
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        connectSrc: [
          "'self'",
          "*.facebook.com",
          "*.fbcdn.net",
          "*.facebook.net",
          "*.fbsbx.com",
          "*.cdninstagram.com",
          "https://*.google-analytics.com",
          "https://*.doubleclick.net",
          "https://*.google.com",
          "https://*.google.co.in",   // ✅ ADD THIS
          "https://www.googleadservices.com", // ✅ ADD THIS
          "blob:",
          "ws://localhost:*",
          "wss://*.facebook.com:*"
        ],
      },
    },
    // Tells browsers to only ever reach this host over HTTPS for the next
    // 180 days, even if a user types/links a plain http:// URL — another
    // MITM mitigation (prevents SSL-stripping on the very first request).
    hsts: {
      maxAge: 15552000,
      includeSubDomains: true,
    },
  })
);

// 🔒 Rate limiting — brute-force and basic DDoS/abuse mitigation.
// Real volumetric DDoS protection has to happen upstream (Cloudflare/WAF/
// load balancer) since a single Node process can't absorb a large
// distributed flood; this protects against the much more common case of
// one client hammering an endpoint (credential stuffing, scraping, order
// spam, etc).
const standardLimiterOpts = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Please try again later." },
};

// Generous global ceiling on every request.
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  ...standardLimiterOpts,
});

// Tight limiter for login/auth endpoints — the actual brute-force surface.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  ...standardLimiterOpts,
});

// Payments — tight enough to block automated abuse, loose enough for a
// real user retrying a failed checkout a few times.
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  ...standardLimiterOpts,
});

// Before the global limit, which a busy team sharing one internet connection
// would hit. Wrong passwords have their own limit.
app.use("/admin", adminPanel);

app.use(globalLimiter);

const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// 🔹 Middleware
// Explicit body size caps — an unbounded body is an easy memory-exhaustion
// vector (a client can otherwise stream an arbitrarily large payload).
app.use(
  express.json({
    limit: "1mb",
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// 🔹 CORS configuration (FINAL FIX)
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "https://adwisemedia.in",
  FRONTEND_URL
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Server-to-server / Postman / CLI
      if (!origin) {
        return callback(null, true);
      }

      // Temporary allow Hoppscotch
      const temporaryOrigins = [
        "https://hoppscotch.io",
        "https://hoppscotch.com",
        "https://deploy-preview.hoppscotch.io",
      ];

      if (
        allowedOrigins.includes(origin) ||
        temporaryOrigins.includes(origin)
      ) {
        return callback(null, true);
      }

      console.error("Blocked CORS Origin:", origin);

      return callback(new Error("CORS not allowed"), false);
    },

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-backfill-secret",
      "X-Business-Id",
    ],

    optionsSuccessStatus: 204,
  })
);



// 🔹 Health check route (ADD THIS - IMPORTANT FOR AWS ALB)
app.get("/", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Backend is running fine",
  });
});

// 🔹 Routes
console.log("🔥 Registering auth routes");
app.use("/api/auth", authLimiter, authRoutes);

// ✅ FACEBOOK ROUTES ADD
app.use("/api/facebook", facebookRoutes);

// meta routes add
console.log("🚀 META ROUTES ABOUT TO MOUNT");
app.use("/api/meta", metaRoutes);
console.log("🚀 META ROUTES MOUNTED");

// Campaign Route Add 

app.use("/api/campaigns", campaignRoutes);

//Payment Plan Routes Add

app.use("/api", planRoutes);

// design templates catalog (public, like plans)

app.use("/api", designTemplateRoutes);

// payment Razorpay route

app.use("/api/payments", paymentLimiter, paymentRoutes);

// form section routes

app.use("/api/forms", formsRoutes);

// user profile routes (billing details / business page)

app.use("/api/users", userRoutes);

// businesses owned by the account (business switcher)

app.use("/api/businesses", businessRoutes);

// what the customer wants for the ad image
app.use("/api/design-requests", designRequestRoutes);

// 🔹 Dashboard routes (protected)
app.use("/dashboard", verifyToken, dashboardRoutes);

// Admin Route section congfiure Here 

app.use("/api/admin", budgetAllocationRoutes);

// BackfileMetaLeads keliye temporay set route
app.use("/internal", adminRoutes);

// 🔹 Optional test route
app.get("/api/test-protected", verifyToken, (req, res) => {
  res.json({
    message: "Secure Data OK ✅",
    user: req.user,
  });
});

// 🔹 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// 🔹 Error handler
app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({ message: "Internal Server Error" });
});

// add extra line in server.js file for meta intergration


const server = http.createServer(app);

// 🔒 Connection timeouts — mitigates slow-loris style attacks, where a
// client opens a connection and trickles data (or none) to hold a worker
// slot open indefinitely.
server.requestTimeout = 60_000; // abort a request that takes >60s to arrive
server.headersTimeout = 65_000; // must exceed requestTimeout
server.keepAliveTimeout = 15_000; // drop idle keep-alive sockets quickly

const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL,
    credentials: true,
  },
});

setSocketInstance(io);

io.on("connection", (socket) => {
  console.log("Socket Connected:", socket.id);

  socket.on("joinRoom", (userId) => {
    socket.join(userId);
  });

  socket.on("disconnect", () => {
    console.log("Socket Disconnected");
  });
});
// end

// add extra line for cron job
let isCampaignSyncRunning = false;
//end 

/*
=========================================
META CAMPAIGN AUTO SYNC
Every 5 Minutes
=========================================
*/

cron.schedule(
  "*/5 * * * *",
  async () => {
    if (isCampaignSyncRunning) {
      console.log(
        "CAMPAIGN SYNC ALREADY RUNNING - SKIPPED"
      );

      return;
    }

    isCampaignSyncRunning = true;

    console.log(
      "STARTING META CAMPAIGN CRON"
    );

    try {
      await runCampaignSyncJob();

      console.log(
        "META CAMPAIGN CRON COMPLETED"
      );
    } catch (error) {
      console.error(
        "META CAMPAIGN CRON FAILED:",
        error.message
      );
    } finally {
      isCampaignSyncRunning = false;
    }
  }
);

// end campgaign related cron job setup



// 🔹 Start server // remove app to server
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Allowed origins:`, allowedOrigins);

  // add extra line of code for campaign related code 

  setTimeout(async () => {
  if (isCampaignSyncRunning) {
    console.log(
      "INITIAL CAMPAIGN SYNC SKIPPED - ALREADY RUNNING"
    );

    return;
  }

  isCampaignSyncRunning = true;

  try {
    console.log(
      "INITIAL CAMPAIGN SYNC START"
    );

    await runCampaignSyncJob();

    console.log(
      "INITIAL CAMPAIGN SYNC COMPLETE"
    );
  } catch (error) {
    console.error(
      "INITIAL CAMPAIGN SYNC FAILED:",
      error.message
    );
  } finally {
    isCampaignSyncRunning = false;
  }
}, 30000);
// ✅ START BACKGROUND REPAIR WORKER
  startPendingCampaignRepairWorker();
  // ✅ START WEBHOOK QUEUE WORKER (consumes meta-webhooks jobs queued by receiveWebhook)
  startWebhookWorker();
});