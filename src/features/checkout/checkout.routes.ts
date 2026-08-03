import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as checkoutController from "~/features/checkout/checkout.controller";

const router = Router();

router.use(requireAuth);

router.post("/", checkoutController.checkout);

export default router;
