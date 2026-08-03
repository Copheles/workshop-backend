import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as serviceCatalogController from "~/features/service-catalog/service-catalog.controller";

const router = Router();

router.use(requireAuth);

router.post("/", serviceCatalogController.createServiceCatalog);
router.get("/", serviceCatalogController.listServiceCatalog);
router.get("/:id", serviceCatalogController.getServiceCatalogById);
router.patch("/:id", serviceCatalogController.updateServiceCatalog);
router.delete("/:id", serviceCatalogController.deleteServiceCatalog);

export default router;
