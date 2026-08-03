import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as orderController from "~/features/order/order.controller";

const router = Router();

router.use(requireAuth);

router.get("/", orderController.listOrders);
router.get("/:id/receipt", orderController.getOrderReceipt);
router.get("/:id", orderController.getOrderById);
router.post("/:id/payments", orderController.addOrderPayment);
router.post("/:id/refunds", orderController.refundOrder);
router.patch("/:id/status", orderController.updateOrderStatus);

export default router;
