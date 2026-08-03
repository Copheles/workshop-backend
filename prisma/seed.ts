import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  Availability,
  CategoryType,
  ProductType,
  PrismaClient,
  StockMovementType,
} from "../generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run the seed script.");
}

const pool = new Pool({ connectionString: databaseUrl });
const prisma = new PrismaClient({
  adapter: new PrismaPg(pool),
});

type TierSeed = { minQuantity: number; unitPrice: number };

type ProductSeed = {
  code: string;
  name: string;
  barcode: string;
  sellingPrice: number;
  discount?: number;
  stockQty: number;
  buyPrice?: number;
  unit?: string;
  description?: string;
  topCategory: string;
  subCategory: string;
  wholesaleTiers?: TierSeed[];
};

type ServiceCatalogSeed = {
  code: string;
  name: string;
  sellingPrice: number;
  estimatedMinutes?: number;
  description?: string;
};

const TOP_CATEGORIES = ["Engine Parts", "Brakes & Suspension", "Fluids & Filters"] as const;

const SUB_CATEGORIES: Record<(typeof TOP_CATEGORIES)[number], string[]> = {
  "Engine Parts": ["Spark Plugs", "Belts & Hoses"],
  "Brakes & Suspension": ["Brake Pads", "Shock Absorbers"],
  "Fluids & Filters": ["Engine Oil", "Filters"],
};

const PRODUCTS: ProductSeed[] = [
  {
    code: "SPK-001",
    name: "Iridium Spark Plug (Set of 4)",
    barcode: "8901000000001",
    sellingPrice: 48_000,
    stockQty: 20,
    buyPrice: 32_000,
    topCategory: "Engine Parts",
    subCategory: "Spark Plugs",
    wholesaleTiers: [{ minQuantity: 5, unitPrice: 45_000 }],
  },
  {
    code: "BLT-001",
    name: "Timing Belt Kit",
    barcode: "8901000000002",
    sellingPrice: 185_000,
    stockQty: 8,
    buyPrice: 140_000,
    topCategory: "Engine Parts",
    subCategory: "Belts & Hoses",
  },
  {
    code: "BRK-001",
    name: "Front Brake Pad Set",
    barcode: "8901000000003",
    sellingPrice: 65_000,
    stockQty: 15,
    buyPrice: 42_000,
    topCategory: "Brakes & Suspension",
    subCategory: "Brake Pads",
    wholesaleTiers: [{ minQuantity: 4, unitPrice: 60_000 }],
  },
  {
    code: "BRK-002",
    name: "Rear Brake Pad Set",
    barcode: "8901000000004",
    sellingPrice: 55_000,
    stockQty: 12,
    buyPrice: 36_000,
    topCategory: "Brakes & Suspension",
    subCategory: "Brake Pads",
  },
  {
    code: "SHK-001",
    name: "Front Shock Absorber",
    barcode: "8901000000005",
    sellingPrice: 120_000,
    stockQty: 6,
    buyPrice: 85_000,
    topCategory: "Brakes & Suspension",
    subCategory: "Shock Absorbers",
  },
  {
    code: "OIL-001",
    name: "Synthetic Engine Oil 5W-30 4L",
    barcode: "8901000000006",
    sellingPrice: 42_000,
    stockQty: 40,
    buyPrice: 28_000,
    topCategory: "Fluids & Filters",
    subCategory: "Engine Oil",
    wholesaleTiers: [
      { minQuantity: 6, unitPrice: 40_000 },
      { minQuantity: 12, unitPrice: 38_000 },
    ],
  },
  {
    code: "FLT-001",
    name: "Oil Filter",
    barcode: "8901000000007",
    sellingPrice: 12_000,
    stockQty: 50,
    buyPrice: 6_500,
    topCategory: "Fluids & Filters",
    subCategory: "Filters",
  },
  {
    code: "FLT-002",
    name: "Air Filter",
    barcode: "8901000000008",
    sellingPrice: 18_000,
    stockQty: 30,
    buyPrice: 10_000,
    topCategory: "Fluids & Filters",
    subCategory: "Filters",
  },
];

const SERVICE_CATALOG: ServiceCatalogSeed[] = [
  {
    code: "SVC-OIL",
    name: "Oil Change Service",
    sellingPrice: 25_000,
    estimatedMinutes: 45,
    description: "Drain/refill oil and replace oil filter labor",
  },
  {
    code: "SVC-BRK",
    name: "Brake Pad Replacement",
    sellingPrice: 40_000,
    estimatedMinutes: 90,
  },
  {
    code: "SVC-DIAG",
    name: "Engine Diagnostics",
    sellingPrice: 20_000,
    estimatedMinutes: 60,
  },
  {
    code: "SVC-TUNE",
    name: "Full Tune-Up",
    sellingPrice: 80_000,
    estimatedMinutes: 180,
  },
];

async function upsertTopCategory(name: string) {
  const existing = await prisma.category.findFirst({
    where: { name, type: CategoryType.TOP, parentId: null },
  });
  if (existing) return existing;

  return prisma.category.create({
    data: { name, type: CategoryType.TOP },
  });
}

async function upsertSubCategory(name: string, parentId: string) {
  const existing = await prisma.category.findFirst({
    where: { name, type: CategoryType.SUB, parentId },
  });
  if (existing) return existing;

  return prisma.category.create({
    data: { name, type: CategoryType.SUB, parentId },
  });
}

async function seedCategories() {
  const categoryMap = new Map<string, string>();

  for (const topName of TOP_CATEGORIES) {
    const top = await upsertTopCategory(topName);
    categoryMap.set(topName, top.id);

    for (const subName of SUB_CATEGORIES[topName]) {
      const sub = await upsertSubCategory(subName, top.id);
      categoryMap.set(`${topName}::${subName}`, sub.id);
    }
  }

  const laborTop = await upsertTopCategory("Labor Services");
  const laborSub = await upsertSubCategory("Workshop Labor", laborTop.id);
  categoryMap.set("Labor Services", laborTop.id);
  categoryMap.set("Labor Services::Workshop Labor", laborSub.id);

  return categoryMap;
}

async function seedProduct(
  product: ProductSeed,
  categoryMap: Map<string, string>,
) {
  const existing = await prisma.product.findUnique({
    where: { code: product.code },
    select: { id: true },
  });
  if (existing) {
    console.log(`  skip ${product.code} (already exists)`);
    return;
  }

  const topCategoryId = categoryMap.get(product.topCategory);
  const subCategoryId = categoryMap.get(
    `${product.topCategory}::${product.subCategory}`,
  );
  if (!topCategoryId || !subCategoryId) {
    throw new Error(`Missing category mapping for ${product.code}`);
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        name: product.name,
        code: product.code,
        barcode: product.barcode,
        sellingPrice: product.sellingPrice,
        discount: product.discount ?? 0,
        unit: product.unit ?? "pcs",
        description: product.description ?? null,
        type: ProductType.STOCK_CONTROL,
        availability: Availability.AVAILABLE,
        topCategoryId,
        subCategoryId,
        stockQty: product.stockQty,
        isActive: true,
        wholesaleTiers: product.wholesaleTiers?.length
          ? {
              create: product.wholesaleTiers.map((tier) => ({
                minQuantity: tier.minQuantity,
                unitPrice: tier.unitPrice,
              })),
            }
          : undefined,
      },
    });

    if (product.stockQty > 0) {
      await tx.stockMovement.create({
        data: {
          productId: created.id,
          type: StockMovementType.IN,
          quantity: product.stockQty,
          buyPrice: product.buyPrice ?? null,
          note: "Demo seed stock",
        },
      });
    }
  });

  console.log(`  + ${product.code} ${product.name}`);
}

async function seedServiceCatalog() {
  for (const service of SERVICE_CATALOG) {
    const existing = await prisma.serviceCatalog.findUnique({
      where: { code: service.code },
      select: { id: true },
    });
    if (existing) {
      console.log(`  skip ${service.code} (already exists)`);
      continue;
    }

    await prisma.serviceCatalog.create({
      data: {
        name: service.name,
        code: service.code,
        sellingPrice: service.sellingPrice,
        description: service.description ?? null,
        estimatedMinutes: service.estimatedMinutes ?? null,
        isActive: true,
      },
    });

    console.log(`  + ${service.code} ${service.name}`);
  }
}

async function seedCustomersAndVehicles() {
  const customers = [
    {
      name: "U Aung Kyaw",
      phone: "09-421234567",
      address: "Yangon",
      vehicles: [
        {
          plateNumber: "YGN-1A/1234",
          make: "Toyota",
          model: "Vios",
          year: 2018,
          color: "White",
          odometer: 72000,
        },
        {
          plateNumber: "YGN-2B/5678",
          make: "Honda",
          model: "City",
          year: 2020,
          color: "Silver",
          odometer: 45000,
        },
      ],
    },
    {
      name: "Daw Hla Hla",
      phone: "09-432345678",
      address: "Mandalay",
      vehicles: [
        {
          plateNumber: "MDY-3C/9012",
          make: "Suzuki",
          model: "Swift",
          year: 2019,
          color: "Red",
          odometer: 58000,
        },
      ],
    },
    {
      name: "Walk-in Customer",
      phone: null,
      address: null,
      vehicles: [] as Array<{
        plateNumber: string;
        make: string;
        model: string;
        year: number;
        color: string;
        odometer: number;
      }>,
    },
  ];

  for (const customer of customers) {
    let existing = await prisma.customer.findFirst({
      where: { name: customer.name },
    });
    if (!existing) {
      existing = await prisma.customer.create({
        data: {
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
        },
      });
      console.log(`  + customer ${customer.name}`);
    } else {
      console.log(`  skip customer ${customer.name}`);
    }

    for (const vehicle of customer.vehicles) {
      const plate = vehicle.plateNumber.toUpperCase();
      const existingVehicle = await prisma.vehicle.findUnique({
        where: { plateNumber: plate },
        select: { id: true },
      });
      if (existingVehicle) {
        console.log(`  skip vehicle ${plate}`);
        continue;
      }

      await prisma.vehicle.create({
        data: {
          customerId: existing.id,
          plateNumber: plate,
          make: vehicle.make,
          model: vehicle.model,
          year: vehicle.year,
          color: vehicle.color,
          odometer: vehicle.odometer,
          isActive: true,
        },
      });
      console.log(`  + vehicle ${plate}`);
    }
  }
}

async function seedSuppliers() {
  const suppliers = [
    { name: "Yangon Auto Parts", phone: "01-234567", address: "Yangon" },
    { name: "Mandalay Lubricants", phone: "02-345678" },
  ];

  for (const supplier of suppliers) {
    const existing = await prisma.supplier.findFirst({
      where: { name: supplier.name },
    });
    if (existing) continue;

    await prisma.supplier.create({ data: supplier });
    console.log(`  + supplier ${supplier.name}`);
  }
}

async function main() {
  console.log("Seeding car workshop demo data...\n");

  console.log("Categories");
  const categoryMap = await seedCategories();

  console.log("\nSpare Parts");
  for (const product of PRODUCTS) {
    await seedProduct(product, categoryMap);
  }

  console.log("\nService Catalog");
  await seedServiceCatalog();

  console.log("\nCustomers & Vehicles");
  await seedCustomersAndVehicles();

  console.log("\nSuppliers");
  await seedSuppliers();

  console.log("\nDone. Use Sale for walk-in parts and Job Cards for repairs.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
