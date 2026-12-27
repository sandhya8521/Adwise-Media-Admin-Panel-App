import express from "express";
import jwt from "jsonwebtoken";
import { resolveBusiness } from "../middlewares/businessMiddleware.js";

import {
  syncCampaigns,
  getCampaigns,
  getCampaignDetails,
  getCampaignSummary,
  getAudienceBreakdown,
  getTopStates,
  getPlatformBreakdown,
} from "../controllers/CampaignController.js";

const router = express.Router();

/*
=========================================
JWT AUTH MIDDLEWARE
=========================================
*/
const authenticate = (req, res, next) => {
  try {
    const token =
      req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    req.userId = decoded.id;

    next();
  } catch (error) {
    console.error(
      "CAMPAIGN AUTH ERROR:",
      error.message
    );

    return res.status(401).json({
      success: false,
      message: "Invalid token",
    });
  }
};

/*
=========================================
SYNC META CAMPAIGNS
Manual trigger
=========================================
POST /api/campaigns/sync
=========================================
*/
router.post(
  "/sync",
  authenticate,
  resolveBusiness,
  syncCampaigns
);

/*
=========================================
GET ALL CAMPAIGNS
=========================================
GET /api/campaigns
=========================================
*/
router.get(
  "/",
  authenticate,
  resolveBusiness,
  getCampaigns
);



router.get(
  "/summary",
  authenticate,
  resolveBusiness,
  getCampaignSummary
);

router.get(
  "/audience",
  authenticate,
  resolveBusiness,
  getAudienceBreakdown
);

router.get(
  "/states",
  authenticate,
  resolveBusiness,
  getTopStates
);

router.get(
  "/platforms",
  authenticate,
  resolveBusiness,
  getPlatformBreakdown
);

/*
=========================================
GET SINGLE CAMPAIGN DETAILS
=========================================
GET /api/campaigns/:campaignId
=========================================
*/

router.get(
  "/:campaignId",
  authenticate,
  resolveBusiness,
  getCampaignDetails
);

export default router;