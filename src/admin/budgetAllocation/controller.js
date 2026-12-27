import {
  createBudgetAllocationService,
  getBudgetAllocationContextService
} from "./service.js";

/* =========================================================
   1. CREATE ALLOCATION (INSERT)
========================================================= */

export const createBudgetAllocation = async (req, res) => {
  try {
    const {
      payment_id,
      user_id,
      platforms,
      meta_campaign_id
    } = req.body;

    // basic validation
    if (!payment_id || !user_id || !Array.isArray(platforms)) {
      return res.status(400).json({
        success: false,
        message: "payment_id, user_id and platforms are required"
      });
    }

    if (platforms.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one platform allocation required"
      });
    }

    const result = await createBudgetAllocationService({
      payment_id,
      user_id,
      platforms,
      meta_campaign_id
    });

    return res.status(201).json({
      success: true,
      message: "Budget allocation saved successfully",
      data: result
    });

  } catch (error) {
    console.error("CREATE_BUDGET_ALLOCATION_ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error"
    });
  }
};

/* =========================================================
   2. FETCH CONTEXT (THIS FIXES YOUR SEARCH BUTTON)
   STEP 1 API → FRONTEND SEARCH MOBILE NUMBER
========================================================= */

export const getBudgetAllocationContext = async (req, res) => {
  try {
    console.log("======================================");
console.log("GET BUDGET CONTEXT API HIT");
console.log("Query Params:", req.query);
console.log("======================================");
    const { mobile } = req.query;
console.log("Searching Mobile:", mobile);
    if (!mobile) {
      return res.status(400).json({
        success: false,
        message: "Mobile number is required"
      });
    }

    const data = await getBudgetAllocationContextService(mobile);
console.log("Service Response:");
console.dir(data, { depth: null });
    if (!data) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Context fetched successfully",
      data
    });

  } catch (error) {

  console.log("======================================");
  console.log("FETCH CONTEXT ERROR");
  console.log("======================================");

  console.error("Error Message:", error.message);
  console.error("Error Stack:");
  console.error(error.stack);

  return res.status(500).json({
    success: false,
    message: error.message
  });

}
};