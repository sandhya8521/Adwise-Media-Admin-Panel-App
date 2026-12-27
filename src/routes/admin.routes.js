import express from "express";
import { runBackfillMetaLeads, getBackfillFailedReport } from "../controllers/admin.controller.js"

const router = express.Router();

router.post("/backfill-meta-leads", runBackfillMetaLeads);

router.get(
  "/backfill-failed-report",
  getBackfillFailedReport
);

export default router;