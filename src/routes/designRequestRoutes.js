import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import { resolveBusiness } from "../middlewares/businessMiddleware.js";
import {
  addDesignRequest,
  uploadDesignFile,
} from "../controllers/designRequestController.js";

const router = express.Router();

router.use(verifyToken);
router.post("/", resolveBusiness, addDesignRequest);
router.post(
  "/:id/files",
  express.raw({ type: "image/*", limit: "5mb" }),
  // Without this, a too large image would reach the general 500 handler.
  (err, req, res, next) =>
    err.type === "entity.too.large"
      ? res.status(413).json({ success: false, message: "Image must be less than 5 MB." })
      : next(err),
  uploadDesignFile
);

export default router;
