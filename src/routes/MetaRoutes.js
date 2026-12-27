import express from "express";
import * as metaController from "../controllers/MetaController.js"
const router = express.Router();
router.get(
  "/webhook",
  metaController.verifyWebhook
);

router.post(
  "/webhook",
  metaController.receiveWebhook
);

export default router;