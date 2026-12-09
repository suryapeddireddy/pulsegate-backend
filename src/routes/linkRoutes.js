import { Router } from "express";
import {
  createLink,
  deactivateLink,
  getLinkStats,
  redirectLink,
} from "../controllers/linkController.js";

const router = Router();

router.post("/api/v1/links", createLink);
router.get("/api/v1/links/:code/stats", getLinkStats);
router.patch("/api/v1/links/:code/deactivate", deactivateLink);
router.get("/:code", redirectLink);

export default router;
