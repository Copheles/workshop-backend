import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as supplierController from "~/features/supplier/supplier.controller";

const router = Router();

router.use(requireAuth);

router.post("/", supplierController.createSupplier);
router.get("/", supplierController.listSuppliers);
router.get("/:id", supplierController.getSupplierById);
router.patch("/:id", supplierController.updateSupplier);
router.delete("/:id", supplierController.deleteSupplier);

export default router;
