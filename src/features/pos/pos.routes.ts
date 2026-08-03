import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import { listProducts } from "~/features/pos/pos-product.controller";

const router = Router();

router.use(requireAuth);

router.get("/products", listProducts);

export default router;
