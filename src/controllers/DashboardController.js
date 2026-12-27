import crypto from "crypto";
import 
{ getDashboardOverviewData, 
  getPlatformSpendData,
  getTopCampaignsData,
  getCampaignPerformanceData,
  getLeadsData,
getCampaignLeadsSummaryData, updateLeadData, getLeadActivities,} from "../services/DashboardService.js";

export const getDashboardOverview = async (req, res) => {
  const requestId = req.headers["x-request-id"] || crypto.randomUUID?.();

  try {
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: invalid token payload",
        requestId,
      });
    }

    const data = await getDashboardOverviewData(userId, req.business);

    return res.status(200).json({
      success: true,
      data,
      requestId,
    });

  } catch (error) {
    // production-safe logging (no sensitive data exposure)
    console.error(`[DASHBOARD_OVERVIEW_ERROR] requestId=${requestId}`, {
      message: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      requestId,
    });
  }
};

// getPlatformSpend Controller 

export const getPlatformSpend = async (req, res) => {
  const requestId = req.headers["x-request-id"] || crypto.randomUUID();

  try {
    const userId = req.user?.id || req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: invalid token payload",
        requestId,
      });
    }

    const data = await getPlatformSpendData(userId, req.business);

    return res.status(200).json({
      success: true,
      data,
      requestId,
    });
  } catch (error) {
    console.error(`[PLATFORM_SPEND_ERROR] requestId=${requestId}`, {
      message: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      requestId,
    });
  }
};

/**
 * TOP CAMPAIGNS
 */
export const getTopCampaigns = async (req, res) => {
  const requestId = req.headers["x-request-id"] || crypto.randomUUID();

  try {
    // DEBUG LOG - API hit hui ya nahi
  console.log("===== TOP CAMPAIGNS API HIT =====");
    const userId = req.user?.id || req.user?.userId;
    // DEBUG LOG - userId check
console.log("TOP_CAMPAIGNS userId:", userId);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: invalid token payload",
        requestId,
      });
    }
// DEBUG LOG - service call start
console.log("Calling getTopCampaignsData...");
    const data = await getTopCampaignsData(userId, req.business);
// DEBUG LOG - service success
console.log("getTopCampaignsData Success");
console.log("Response Data:", data);
    return res.status(200).json({
      success: true,
      data,
      requestId,
    });
  } catch (error) {

  // DEBUG LOG 1 - Complete error object
  console.error("TOP_CAMPAIGNS_ERROR FULL:", error);

  // DEBUG LOG 2 - Error message + stack
  console.error(`[TOP_CAMPAIGNS_ERROR] requestId=${requestId}`, {
    message: error.message,
    stack: error.stack,
  });

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      requestId,
    });
  }
  
};


// Campaign Performance graph new code add 27/06/2026

/*
=========================================
CAMPAIGN PERFORMANCE
=========================================
*/

export const getCampaignPerformance = async (
  req,
  res
) => {

  const requestId =
    req.headers["x-request-id"] ||
    crypto.randomUUID();

  try {

    const userId =
      req.user?.id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Unauthorized: invalid token payload",
        requestId,
      });
    }

    const data =
      await getCampaignPerformanceData(
        userId,
        req.business
      );

    return res.status(200).json({
      success: true,
      data,
      requestId,
    });

  } catch (error) {

    console.error(
      `[CAMPAIGN_PERFORMANCE_ERROR] requestId=${requestId}`,
      {
        message: error.message,
        stack:
          process.env.NODE_ENV === "development"
            ? error.stack
            : undefined,
      }
    );

    return res.status(500).json({
      success: false,
      message:
        "Internal Server Error",
      requestId,
    });

  }

};



// =====================================================
// GET LEADS
// =====================================================

export const getLeads = async (req, res) => {
  const requestId =
    req.headers["x-request-id"] ||
    crypto.randomUUID();

  try {
    const userId =
      req.user?.id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Unauthorized: invalid token payload",
        requestId,
      });
    }

    const data = await getLeadsData(userId, req.business);

    return res.status(200).json({
      success: true,
      data,
      requestId,
    });
  } catch (error) {
    console.error(
      `[GET_LEADS_ERROR] requestId=${requestId}`,
      {
        message: error.message,
        stack:
          process.env.NODE_ENV === "development"
            ? error.stack
            : undefined,
      }
    );

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      requestId,
    });
  }
};

// CampaignLeadsSummaryData

export const getCampaignLeadsSummary = async (req, res) => {
  const requestId =
    req.headers["x-request-id"] ||
    crypto.randomUUID();

  try {
    const userId =
      req.user?.id ||
      req.user?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Unauthorized: invalid token payload",
        requestId,
      });
    }

    const data =
      await getCampaignLeadsSummaryData(
        userId,
        req.business
      );

    return res.status(200).json({
      success: true,
      data,
      requestId,
    });
  } catch (error) {
    console.error(
      `[CAMPAIGN_LEADS_SUMMARY_ERROR] requestId=${requestId}`,
      {
        message: error.message,
        stack:
          process.env.NODE_ENV === "development"
            ? error.stack
            : undefined,
      }
    );

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
      requestId,
    });
  }
};

// last action and status notes leaddetailspage.jsx controller code
export const updateLead = async (req, res, next) => {
  try {
    const { id } = req.params;

    const {
      status = null,
      notes = null,
    } = req.body;

    const userId = req.user.id;

    const lead = await updateLeadData({
      leadId: id,
      status,
      notes,
      userId,
    });

    return res.status(200).json({
      success: true,
      message: "Lead updated successfully.",
      data: lead,
    });
  } catch (error) {
    next(error);
  }
};

// =====================================================
// GET LEAD ACTIVITIES
// =====================================================

export const getLeadActivitiesHistory = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const ownerUserId =
      req.user?.id || req.user?.userId;

    const activities =
      await getLeadActivities({
        leadId: id,
        ownerUserId,
      });

    return res.status(200).json({
      success: true,
      data: activities,
    });
  } catch (error) {
    next(error);
  }
};