import express from "express";
import { getDesignTemplates } from "../controllers/designTemplateController.js";

const router = express.Router();

router.get("/design-templates", getDesignTemplates);

export default router;
