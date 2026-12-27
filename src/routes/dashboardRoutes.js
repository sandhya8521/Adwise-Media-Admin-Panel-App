// backend/src/routes/dashboardRoutes.js
import express from "express";
import { resolveBusiness } from "../middlewares/businessMiddleware.js";
import { verifyToken } from "../middlewares/authMiddleware.js" // ✅ fixed path

//new import for recent acvity
import {
  getRecentActivities,
} from "../controllers/RecentActivityController.js"

// new import for dashboard overview
import {
  getDashboardOverview,
  getPlatformSpend,
  getTopCampaigns,
  getCampaignPerformance,
  getLeads,
  getCampaignLeadsSummary,
  updateLead,
  getLeadActivitiesHistory,
} from "../controllers/DashboardController.js";


const router = express.Router();

// ✅ All dashboard routes require auth
router.use(verifyToken);
router.use(resolveBusiness);

// Overview
router.get(
  "/overview",
  getDashboardOverview
);

// Campaign performance
router.get(
  "/campaign-performance",
  getCampaignPerformance
);

// Top campaigns
router.get(
  "/top-campaigns",
  getTopCampaigns
);

// Recent activities
router.get(
  "/recent-activities",
  getRecentActivities
);

// Platform spend
router.get(
  "/platform-spend",
  getPlatformSpend
);


// Campaign Details by ID
router.get("/campaigns/:id", (req, res) => {
  res.status(200).json({ message: "Platform spend endpoint OK" });
});

//Leads route

router.get(
  "/leads",
  getLeads
);

// Campaign_Leads-Summary

router.get(
  "/campaign-leads-summary",
  getCampaignLeadsSummary
);

//leadDetailsPage.jsx file route last action status notes ke liye

router.patch(
  "/leads/:id",
  updateLead
);
//leadDetailsPage.jsx file route last action status notes ke liye
router.get(
  "/leads/:id/activity",
  getLeadActivitiesHistory
);

export default router;


