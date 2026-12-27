import express from "express";
import { getPlans, getPlanPackages, getPlanSettings } from "../controllers/planController.js"
const router = express.Router();

router.get("/plans", getPlans);
router.get("/plan-settings", getPlanSettings);
router.get("/plans/:plan_key/packages", getPlanPackages);

export default router;