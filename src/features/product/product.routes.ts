import { Router } from "express";
import multer from "multer";

import { requireAdmin } from "~/features/admin/require-admin";
import { requireAuth } from "~/features/auth/require-auth";
import * as productController from "~/features/product/product.controller";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const validMimeTypes = [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "application/octet-stream",
    ];
    const validName = file.originalname.toLowerCase().endsWith(".xlsx");
    if (validName || validMimeTypes.includes(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only .xlsx files are allowed"));
  },
});

router.use(requireAuth);

router.post("/", productController.createProduct);
router.post(
  "/import-excel",
  requireAdmin,
  upload.single("file"),
  productController.importProductsExcel,
);
router.get("/export-excel", productController.exportProductsExcel);
router.get("/", productController.listProducts);
router.get("/:id", productController.getProductById);
router.patch("/:id", requireAdmin, productController.updateProduct);
router.delete("/:id", requireAdmin, productController.deleteProduct);

export default router;
