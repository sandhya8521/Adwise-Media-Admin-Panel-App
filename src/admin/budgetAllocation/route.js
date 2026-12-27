import express from "express";
import {
  createBudgetAllocation,
  getBudgetAllocationContext
} from "./controller.js";
import { adminAuth } from "../../middlewares/adminAuth.js";

const router = express.Router();

/* =========================================================
   STEP 1: FETCH CUSTOMER + PAYMENT + CAMPAIGN CONTEXT
   (THIS FIXES SEARCH BUTTON)
========================================================= */
router.get(
  "/budget-allocation/context",
  adminAuth,
  getBudgetAllocationContext
);

/* =========================================================
   STEP 2: CREATE ALLOCATION (INSERT)
========================================================= */
router.post(
  "/budget-allocation",
  adminAuth,
  createBudgetAllocation
);

export default router;