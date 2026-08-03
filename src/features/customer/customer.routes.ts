import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as customerController from "~/features/customer/customer.controller";

const router = Router();

router.use(requireAuth);

router.post("/", customerController.createCustomer);
router.get("/", customerController.listCustomers);
router.get("/outstanding", customerController.listOutstandingCustomers);
router.get("/:id", customerController.getCustomerById);
router.patch("/:id", customerController.updateCustomer);
router.delete("/:id", customerController.deleteCustomer);

export default router;
