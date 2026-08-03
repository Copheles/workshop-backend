import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as categoryController from "~/features/category/category.controller";

const router = Router();

router.use(requireAuth);

router.post("/", categoryController.createCategory);
router.get("/", categoryController.listCategories);
router.get("/:id", categoryController.getCategoryById);
router.patch("/:id", categoryController.updateCategory);
router.delete("/:id", categoryController.deleteCategory);

export default router;
