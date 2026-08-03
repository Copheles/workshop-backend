import { Router } from "express";

import { requireAdmin } from "~/features/admin/require-admin";
import { requireAuth } from "~/features/auth/require-auth";
import * as stockMovementController from "~/features/stock-movement/stock-movement.controller";

const router = Router();

router.use(requireAuth);

/** Staff cannot add/remove stock outside sale/refund; use product create for initial stock. */
router.post("/", requireAdmin, stockMovementController.createStockMovement);
router.get("/", stockMovementController.listStockMovements);
router.get("/:id", stockMovementController.getStockMovementById);

export default router;
