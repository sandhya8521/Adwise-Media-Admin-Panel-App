import express from "express";
import { createForm } from "../controllers/formsController.js";

const router = express.Router();

// ✅ form save AFTER payment
router.post("/create", createForm);

export default router;