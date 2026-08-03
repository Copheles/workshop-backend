import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import { cashSummary } from "~/features/report/cash-summary.controller";
import { inventoryBalance } from "~/features/report/inventory-balance.controller";
import { profitReport } from "~/features/report/profit-report.controller";
import { salesReport } from "~/features/report/sales-report.controller";

const router = Router();

router.use(requireAuth);

router.get("/cash-summary", cashSummary);
router.get("/inventory-balance", inventoryBalance);
router.get("/profit", profitReport);
router.get("/sales", salesReport);

export default router;
