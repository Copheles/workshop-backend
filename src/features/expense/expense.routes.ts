import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as expenseController from "~/features/expense/expense.controller";

const router = Router();

router.use(requireAuth);

router.post("/", expenseController.createExpense);
router.get("/", expenseController.listExpenses);
router.get("/:id", expenseController.getExpenseById);
router.patch("/:id", expenseController.updateExpense);
router.delete("/:id", expenseController.deleteExpense);

export default router;
