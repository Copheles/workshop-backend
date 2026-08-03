import express from "express";
import "express-async-errors";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import { env } from "~/config/env";
import { applyCors } from "~/middleware/cors";
import { csrfProtection } from "~/middleware/csrf";
import { apiLimiter } from "~/middleware/rate-limit";

import authRouter from "~/features/auth/auth.routes";
import categoryRouter from "~/features/category/category.routes";
import checkoutRouter from "~/features/checkout/checkout.routes";
import customerRouter from "~/features/customer/customer.routes";
import expenseRouter from "~/features/expense/expense.routes";
import jobCardRouter from "~/features/job-card/job-card.routes";
import orderRouter from "~/features/order/order.routes";
import posRouter from "~/features/pos/pos.routes";
import productRouter from "~/features/product/product.routes";
import reportRouter from "~/features/report/report.routes";
import serviceCatalogRouter from "~/features/service-catalog/service-catalog.routes";
import stockMovementRouter from "~/features/stock-movement/stock-movement.routes";
import supplierRouter from "~/features/supplier/supplier.routes";
import vehicleRouter from "~/features/vehicle/vehicle.routes";

import { HttpError } from "~/http-error";
import { HTTP_STATUS } from "~/constants/http-status";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  applyCors(app);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(csrfProtection);

  app.use("/auth", authRouter);
  app.use("/api", apiLimiter);
  app.use("/api/categories", categoryRouter);
  app.use("/api/checkout", checkoutRouter);
  app.use("/api/customers", customerRouter);
  app.use("/api/expenses", expenseRouter);
  app.use("/api/job-cards", jobCardRouter);
  app.use("/api/orders", orderRouter);
  app.use("/api/pos", posRouter);
  app.use("/api/products", productRouter);
  app.use("/api/reports", reportRouter);
  app.use("/api/service-catalog", serviceCatalogRouter);
  app.use("/api/stock-movements", stockMovementRouter);
  app.use("/api/suppliers", supplierRouter);
  app.use("/api/vehicles", vehicleRouter);

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof HttpError) {
      if (err.name === "ValidationError" && err.details && typeof err.details === "object") {
        const details = err.details as { errors?: unknown };
        if (details.errors && typeof details.errors === "object") {
          res.status(err.status).json({ message: err.message, errors: details.errors });
          return;
        }
      }
      res.status(err.status).json({ message: err.message });
      return;
    }
    console.error(err);
    res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({ message: "Internal server error" });
  });

  return app;
}
