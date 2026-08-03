import { Router } from "express";

import { requireAuth } from "~/features/auth/require-auth";
import * as vehicleController from "~/features/vehicle/vehicle.controller";

const router = Router();

router.use(requireAuth);

router.post("/", vehicleController.createVehicle);
router.get("/", vehicleController.listVehicles);
router.get("/:id", vehicleController.getVehicleById);
router.patch("/:id", vehicleController.updateVehicle);
router.delete("/:id", vehicleController.deleteVehicle);

export default router;
