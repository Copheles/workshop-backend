import { Router } from "express";

import * as authController from "~/features/auth/auth.controller";
import { requireAuth } from "~/features/auth/require-auth";
import { loginLimiter } from "~/middleware/rate-limit";

const router = Router();

router.post("/login", loginLimiter, authController.login);
router.get("/me", requireAuth, authController.me);
router.post("/logout", authController.logout);

export default router;
