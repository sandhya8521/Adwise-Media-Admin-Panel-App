import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { addBusiness, getBusinesses } from "../controllers/businessController.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", getBusinesses);
router.post("/", addBusiness);

export default router;
