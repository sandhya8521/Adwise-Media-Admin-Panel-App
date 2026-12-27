import express from "express";
import { resolveBusiness } from "../middlewares/businessMiddleware.js";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { getMyProfile, updateMyProfile } from "../controllers/userController.js";

const router = express.Router();

router.use(verifyToken);
router.use(resolveBusiness);

router.get("/me", getMyProfile);
router.put("/me", updateMyProfile);

export default router;
