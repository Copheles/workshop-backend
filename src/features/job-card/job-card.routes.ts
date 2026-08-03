import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as jobCardController from "~/features/job-card/job-card.controller";

const router = Router();

router.use(requireAuth);

router.post("/", jobCardController.createJobCard);
router.post("/intake", jobCardController.createJobCardIntake);
router.get("/", jobCardController.listJobCards);
router.get("/:id", jobCardController.getJobCardById);
router.patch("/:id", jobCardController.updateJobCard);
router.post("/:id/items", jobCardController.addJobCardItem);
router.patch("/:id/items/:itemId", jobCardController.updateJobCardItem);
router.delete("/:id/items/:itemId", jobCardController.removeJobCardItem);
router.post("/:id/invoice", jobCardController.invoiceJobCard);

export default router;
