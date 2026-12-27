import { backfillMetaLeads } from "../services/BackFileMetaLeads.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

let isBackfillRunning = false;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FAILED_REPORT_FILE = path.join(
  __dirname,
  "../services/failed_backfill.json"
);
export const runBackfillMetaLeads = async (req, res) => {
  console.log("\n======================================================");
  console.log("BACKFILL API REQUEST RECEIVED");
  console.log("======================================================");

  console.log("Request Time:", new Date().toISOString());
  console.log("BACKFILL_SECRET exists:", !!process.env.BACKFILL_SECRET);

  const secret = req.headers["x-backfill-secret"];

  console.log(
    "Secret Match:",
    secret === process.env.BACKFILL_SECRET
  );

  console.log(
    "Backfill Already Running:",
    isBackfillRunning
  );

  /* ===========================================
     Authorization
  =========================================== */

  if (secret !== process.env.BACKFILL_SECRET) {
    console.error("BACKFILL REQUEST REJECTED (Unauthorized)");

    return res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }

  /* ===========================================
     Already Running
  =========================================== */

  if (isBackfillRunning) {
    console.warn("BACKFILL ALREADY RUNNING");

    return res.status(409).json({
      success: false,
      message: "Backfill already running.",
    });
  }

  isBackfillRunning = true;

  console.log("BACKFILL STATUS -> RUNNING");

  res.status(202).json({
    success: true,
    message: "Backfill started. Check App Runner Live Tail.",
  });

  /* ===========================================
     Run In Background
  =========================================== */

  setImmediate(async () => {
    const startedAt = Date.now();

    try {
      console.log("\n========================================");
      console.log("BACKFILL EXECUTION STARTED");
      console.log("========================================");

      await backfillMetaLeads();

      const totalTime = ((Date.now() - startedAt) / 1000).toFixed(2);

      console.log("\n========================================");
      console.log("BACKFILL COMPLETED SUCCESSFULLY");
      console.log(`Execution Time : ${totalTime} sec`);
      console.log("========================================");
    } catch (err) {
      console.error("\n========================================");
      console.error("BACKFILL FAILED");
      console.error("Message :", err.message);
      console.error("Stack :");
      console.error(err.stack);
      console.error("========================================");
    } finally {
      isBackfillRunning = false;

      console.log("BACKFILL STATUS -> IDLE");
      console.log("======================================================\n");
    }
  });
};

export const getBackfillFailedReport = async (req, res) => {
  try {
    const secret = req.headers["x-backfill-secret"];

    if (secret !== process.env.BACKFILL_SECRET) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!fs.existsSync(FAILED_REPORT_FILE)) {
      return res.status(404).json({
        success: false,
        message: "failed_backfill.json not found",
      });
    }

    const raw = fs.readFileSync(FAILED_REPORT_FILE, "utf8");
    const data = JSON.parse(raw);

    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};