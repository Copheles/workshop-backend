import "dotenv/config";

import * as vehicleService from "../src/features/vehicle/vehicle.service";
import * as serviceCatalogService from "../src/features/service-catalog/service-catalog.service";
import * as jobCardService from "../src/features/job-card/job-card.service";
import * as checkoutService from "../src/features/checkout/checkout.service";
import { getProfitReport } from "../src/features/report/profit-report.service";
import { prisma } from "../src/db/client";
import type { AuthUser } from "../src/features/auth/auth.types";

const actor: AuthUser = {
  role: "admin",
  username: "admin",
};

async function main() {
  const customer = await prisma.customer.findFirst({
    where: { isActive: true, vehicles: { some: { isActive: true } } },
    include: { vehicles: { where: { isActive: true }, take: 1 } },
  });
  if (!customer?.vehicles[0]) {
    throw new Error("Seed a customer with a vehicle first");
  }

  const part = await prisma.product.findFirst({
    where: { isActive: true, type: "STOCK_CONTROL", stockQty: { gt: 0 } },
  });
  const labor = await prisma.serviceCatalog.findFirst({
    where: { isActive: true },
  });
  if (!part || !labor) {
    throw new Error("Seed spare parts and service catalog first");
  }

  const stockBefore = part.stockQty;

  console.log("1) Walk-in POS checkout...");
  const walkIn = await checkoutService.checkout(
    {
      customerId: customer.id,
      items: [
        {
          productId: part.id,
          quantity: 1,
          unitPrice: Number(part.sellingPrice),
          discount: 0,
        },
      ],
      paymentType: "CASH",
      paidAmount: Number(part.sellingPrice),
      orderDiscount: 0,
      deliveryFee: 0,
      taxAmount: 0,
      status: "COMPLETED",
    },
    actor,
  );
  console.log(`   invoice ${walkIn.invoiceNumber} net=${walkIn.netTotal}`);

  const partAfterSale = await prisma.product.findUniqueOrThrow({
    where: { id: part.id },
    select: { stockQty: true },
  });
  if (partAfterSale.stockQty !== stockBefore - 1) {
    throw new Error("Walk-in sale did not deduct stock");
  }

  console.log("2) Open job card + add labor/part...");
  const job = await jobCardService.createJobCard(
    {
      customerId: customer.id,
      vehicleId: customer.vehicles[0].id,
      complaint: "Brake squeal and oil change due",
      diagnosis: null,
      notes: "Smoke test job",
      odometerIn: customer.vehicles[0].odometer ?? 70000,
      status: "OPEN",
    },
    actor,
  );

  await jobCardService.addJobCardItem(
    job.id,
    {
      itemType: "LABOR",
      serviceCatalogId: labor.id,
      quantity: 1,
      discount: 0,
    },
    actor,
  );

  const stockBeforeJobPart = (
    await prisma.product.findUniqueOrThrow({
      where: { id: part.id },
      select: { stockQty: true },
    })
  ).stockQty;

  const withPart = await jobCardService.addJobCardItem(
    job.id,
    {
      itemType: "PART",
      productId: part.id,
      quantity: 1,
      discount: 0,
    },
    actor,
  );

  const stockAfterJobPart = (
    await prisma.product.findUniqueOrThrow({
      where: { id: part.id },
      select: { stockQty: true },
    })
  ).stockQty;
  if (stockAfterJobPart !== stockBeforeJobPart - 1) {
    throw new Error("Job part add did not deduct stock");
  }

  const laborLine = withPart.items.find((item) => item.itemType === "LABOR");
  if (!laborLine || laborLine.productId) {
    throw new Error("Labor job line should not reference a product");
  }

  console.log(`   job ${withPart.jobNumber} net=${withPart.netTotal}`);

  console.log("3) Invoice job card (no double stock out)...");
  const invoiced = await jobCardService.invoiceJobCard(
    job.id,
    {
      paymentType: "CASH",
      paidAmount: withPart.netTotal,
      status: "COMPLETED",
    },
    actor,
  );

  const stockAfterInvoice = (
    await prisma.product.findUniqueOrThrow({
      where: { id: part.id },
      select: { stockQty: true },
    })
  ).stockQty;
  if (stockAfterInvoice !== stockAfterJobPart) {
    throw new Error("Invoice incorrectly deducted stock again");
  }
  if (invoiced.jobCard.status !== "INVOICED" || !invoiced.order.invoiceNumber) {
    throw new Error("Invoice did not complete");
  }

  const orderItems = await prisma.orderItem.findMany({
    where: { orderId: invoiced.order.id },
    select: { lineType: true, productId: true, serviceCatalogId: true },
  });
  const laborOrderLine = orderItems.find((item) => item.lineType === "LABOR");
  if (!laborOrderLine?.serviceCatalogId || laborOrderLine.productId) {
    throw new Error("Invoiced labor line should use serviceCatalogId only");
  }

  console.log(
    `   order ${invoiced.order.invoiceNumber} status=${invoiced.jobCard.status}`,
  );

  console.log("4) Service history + profit report...");
  const history = await jobCardService.listJobCards({
    historyOnly: true,
    page: 1,
    limit: 10,
  });
  if (!history.items.some((item) => item.id === job.id)) {
    throw new Error("Invoiced job missing from history");
  }

  const vehicles = await vehicleService.listVehicles({
    isActive: true,
    page: 1,
    limit: 5,
  });
  const catalog = await serviceCatalogService.listServiceCatalog({
    isActive: true,
    page: 1,
    limit: 5,
  });
  const profit = await getProfitReport({});

  console.log(
    `   vehicles=${vehicles.meta.total} catalog=${catalog.meta.total} profit.net=${profit.netProfit}`,
  );
  console.log("\nSmoke test passed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
