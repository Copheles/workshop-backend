import ExcelJS from "exceljs";
import {
  Availability,
  CategoryType,
  Prisma,
  ProductType,
} from "../../../generated/prisma/client";

import { prisma } from "~/db/client";
import { ValidationError } from "~/errors/http-errors";
import type { AuthUser } from "~/features/auth/auth.types";

type ImportInput = {
  buffer: Buffer;
  dryRun: boolean;
  actor: AuthUser;
};

type ExportInput = {
  search?: string;
  topCategoryId?: string;
  subCategoryId?: string;
  availability?: Availability;
  stockStatus?: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
};

type ParsedRow = {
  rowNumber: number;
  name: string;
  code: string;
  qty: number;
  unit: string | null;
  sellingPrice: number;
  discount: number;
  type: ProductType;
  availability: Availability;
  description: string | null;
  topCategoryName: string;
  subCategoryName: string;
  barcode: string | null;
  lastBoughtPrice: number | null;
  importNote: string | null;
};

type ImportSummary = {
  dryRun: boolean;
  totalRows: number;
  createdCategories: number;
  createdProducts: number;
  updatedProducts: number;
  stockMovementsCreated: number;
  skippedRows: number;
  errors: Record<string, string[]>;
  warnings: Record<string, string[]>;
};

const HEADER_ROW = 9;
const DATA_START_ROW = 10;
const EXPORT_HEADERS = [
  "No",
  "Name",
  "ItemCode",
  "Qty",
  "Unit",
  "Price",
  "Discounts",
  "Discounts ( % )",
  "Type",
  "Availability",
  "Tag",
  "Description",
  "Top Category",
  "Category",
  "BarCode",
  "Additional prices",
  "Last Bought Price",
  "Import Note",
  "Import Entry Type",
  "Suppliers",
];

function normalizeKey(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function textCell(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
    if ("result" in value) {
      return textCell(value.result as ExcelJS.CellValue);
    }
  }
  return String(value).trim();
}

function numberCell(value: ExcelJS.CellValue): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const raw = textCell(value).replace(/,/g, "");
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function optionalText(value: ExcelJS.CellValue): string | null {
  const text = textCell(value);
  return text.length > 0 ? text : null;
}

function rowHasAnyData(row: ExcelJS.Row): boolean {
  for (let col = 1; col <= EXPORT_HEADERS.length; col += 1) {
    if (textCell(row.getCell(col).value).length > 0) {
      return true;
    }
  }
  return false;
}

function mapType(raw: string): ProductType | null {
  const value = normalizeKey(raw);
  if (value === "quantity") {
    return ProductType.STOCK_CONTROL;
  }
  if (value === "in stock") {
    return ProductType.NO_STOCK_CONTROL;
  }
  return null;
}

function mapAvailability(raw: string): Availability | null {
  const value = raw.trim().toUpperCase();
  if (value === "AVAILABLE") {
    return Availability.AVAILABLE;
  }
  if (value === "OUT_OF_STOCK") {
    return Availability.UNAVAILABLE;
  }
  if (value === "UNAVAILABLE") {
    return Availability.UNAVAILABLE;
  }
  return null;
}

function unmapType(type: ProductType): string {
  return type === ProductType.NO_STOCK_CONTROL ? "In Stock" : "Quantity";
}

function unmapAvailability(availability: Availability): string {
  return availability === Availability.AVAILABLE ? "AVAILABLE" : "OUT_OF_STOCK";
}

function addRowMessage(messages: Record<string, string[]>, rowNumber: number, message: string): void {
  const key = `row ${rowNumber}`;
  messages[key] = [...(messages[key] ?? []), message];
}

function addError(errors: Record<string, string[]>, rowNumber: number, message: string): void {
  addRowMessage(errors, rowNumber, message);
}

function addWarning(warnings: Record<string, string[]>, rowNumber: number, message: string): void {
  addRowMessage(warnings, rowNumber, message);
}

function parseRows(worksheet: ExcelJS.Worksheet): {
  rows: ParsedRow[];
  skippedRows: number;
  errors: Record<string, string[]>;
  warnings: Record<string, string[]>;
} {
  const errors: Record<string, string[]> = {};
  const warnings: Record<string, string[]> = {};
  const rows: ParsedRow[] = [];
  let skippedRows = 0;
  const seenCodes = new Set<string>();
  const seenBarcodes = new Set<string>();

  for (let rowNumber = DATA_START_ROW; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    if (!rowHasAnyData(row)) {
      skippedRows += 1;
      continue;
    }

    const name = textCell(row.getCell(2).value);
    const code = textCell(row.getCell(3).value);
    if (normalizeKey(code).startsWith("total items")) {
      skippedRows += 1;
      continue;
    }
    const qty = numberCell(row.getCell(4).value);
    const unit = optionalText(row.getCell(5).value);
    const sellingPrice = numberCell(row.getCell(6).value);
    const discount = numberCell(row.getCell(7).value) ?? 0;
    const typeRaw = textCell(row.getCell(9).value);
    const availabilityRaw = textCell(row.getCell(10).value);
    const description = optionalText(row.getCell(12).value);
    const topCategoryName = textCell(row.getCell(13).value);
    const subCategoryName = textCell(row.getCell(14).value);
    const barcode = optionalText(row.getCell(15).value);
    const lastBoughtPrice = numberCell(row.getCell(17).value);
    const importNote = optionalText(row.getCell(18).value);

    if (!name) addError(errors, rowNumber, "Name is required");
    if (!code) addError(errors, rowNumber, "ItemCode is required");
    if (qty === null) addError(errors, rowNumber, "Qty is required and must be a number");
    if (qty !== null && !Number.isInteger(qty)) {
      addError(errors, rowNumber, "Qty must be an integer");
    }
    if (qty !== null && qty < 0) {
      addWarning(warnings, rowNumber, `Qty ${qty} is negative and will be imported as 0`);
    }
    if (sellingPrice === null) addError(errors, rowNumber, "Price is required and must be a number");
    if (sellingPrice !== null && sellingPrice < 0) addError(errors, rowNumber, "Price must be greater than or equal to 0");
    if (discount < 0) addError(errors, rowNumber, "Discounts must be greater than or equal to 0");
    if (lastBoughtPrice !== null && lastBoughtPrice < 0) {
      addError(errors, rowNumber, "Last Bought Price must be greater than or equal to 0");
    }
    if (!topCategoryName) addError(errors, rowNumber, "Top Category is required");
    if (!subCategoryName) addError(errors, rowNumber, "Category is required");

    const type = mapType(typeRaw);
    if (!type) addError(errors, rowNumber, 'Type must be "Quantity" or "In Stock"');
    const availability = mapAvailability(availabilityRaw);
    if (!availability) addError(errors, rowNumber, 'Availability must be "AVAILABLE" or "OUT_OF_STOCK"');

    const codeKey = normalizeKey(code);
    if (codeKey) {
      if (seenCodes.has(codeKey)) {
        addError(errors, rowNumber, `Duplicate ItemCode in file: ${code}`);
      }
      seenCodes.add(codeKey);
    }

    const barcodeKey = barcode ? normalizeKey(barcode) : "";
    if (barcodeKey) {
      if (seenBarcodes.has(barcodeKey)) {
        addError(errors, rowNumber, `Duplicate BarCode in file: ${barcode}`);
      }
      seenBarcodes.add(barcodeKey);
    }

    if (errors[`row ${rowNumber}`]) {
      continue;
    }

    rows.push({
      rowNumber,
      name,
      code,
      qty: Math.max(qty!, 0),
      unit,
      sellingPrice: sellingPrice!,
      discount,
      type: type!,
      availability: availability!,
      description,
      topCategoryName,
      subCategoryName,
      barcode,
      lastBoughtPrice,
      importNote,
    });
  }

  return { rows, skippedRows, errors, warnings };
}

async function readWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  return workbook;
}

async function parseImport(buffer: Buffer) {
  const workbook = await readWorkbook(buffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new ValidationError({ file: ["Workbook must contain at least one sheet"] });
  }

  const headerName = textCell(worksheet.getRow(HEADER_ROW).getCell(2).value);
  const headerCode = textCell(worksheet.getRow(HEADER_ROW).getCell(3).value);
  if (headerName !== "Name" || headerCode !== "ItemCode") {
    throw new ValidationError({
      file: [`Invalid stock report format. Header row must be row ${HEADER_ROW}.`],
    });
  }

  return parseRows(worksheet);
}

function buildProductWhere(input: ExportInput): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    ...(input.topCategoryId ? { topCategoryId: input.topCategoryId } : {}),
    ...(input.subCategoryId ? { subCategoryId: input.subCategoryId } : {}),
    ...(input.availability ? { availability: input.availability } : {}),
  };

  if (input.stockStatus === "OUT_OF_STOCK") {
    where.stockQty = { lte: 0 };
  } else if (input.stockStatus === "LOW_STOCK") {
    where.stockQty = { gt: 0, lte: 5 };
  } else if (input.stockStatus === "IN_STOCK") {
    where.stockQty = { gt: 5 };
  }

  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { code: { contains: input.search, mode: "insensitive" } },
      { barcode: { contains: input.search, mode: "insensitive" } },
      { description: { contains: input.search, mode: "insensitive" } },
    ];
  }

  return where;
}

async function findExistingData(rows: ParsedRow[]) {
  const codes = rows.map((row) => row.code);
  const barcodes = rows.flatMap((row) => (row.barcode ? [row.barcode] : []));
  const [products, barcodeProducts, categories] = await Promise.all([
    prisma.product.findMany({
      where: { code: { in: codes } },
      select: { id: true, code: true, barcode: true, stockQty: true },
    }),
    prisma.product.findMany({
      where: { barcode: { in: barcodes } },
      select: { id: true, code: true, barcode: true },
    }),
    prisma.category.findMany({
      select: { id: true, name: true, type: true, parentId: true },
    }),
  ]);

  return { products, barcodeProducts, categories };
}

async function validateImportRows(rows: ParsedRow[], errors: Record<string, string[]>): Promise<void> {
  const { products, barcodeProducts } = await findExistingData(rows);
  const productByCode = new Map(products.map((product) => [normalizeKey(product.code), product]));

  for (const row of rows) {
    if (!row.barcode) {
      continue;
    }
    const barcodeOwner = barcodeProducts.find((product) => product.barcode === row.barcode);
    const productBySameCode = productByCode.get(normalizeKey(row.code));
    if (barcodeOwner && barcodeOwner.id !== productBySameCode?.id) {
      addError(errors, row.rowNumber, `BarCode already belongs to another product: ${row.barcode}`);
    }
  }
}

function countPlannedSummary(
  rows: ParsedRow[],
  existingData: Awaited<ReturnType<typeof findExistingData>>,
  dryRun: boolean,
  stockMovementsCreated?: number,
): ImportSummary {
  const productByCode = new Map(existingData.products.map((product) => [normalizeKey(product.code), product]));
  const topCategoryKeys = new Set(
    existingData.categories
      .filter((category) => category.type === CategoryType.TOP)
      .map((category) => normalizeKey(category.name)),
  );
  const subCategoryKeys = new Set(
    existingData.categories
      .filter((category) => category.type === CategoryType.SUB)
      .map((category) => `${category.parentId ?? ""}:${normalizeKey(category.name)}`),
  );
  const plannedTopIdsByName = new Map<string, string>();
  let createdCategories = 0;
  let createdProducts = 0;
  let updatedProducts = 0;
  let plannedMovements = 0;

  for (const row of rows) {
    const topKey = normalizeKey(row.topCategoryName);
    if (!topCategoryKeys.has(topKey)) {
      topCategoryKeys.add(topKey);
      plannedTopIdsByName.set(topKey, `planned-top:${topKey}`);
      createdCategories += 1;
    }

    const existingTop = existingData.categories.find(
      (category) => category.type === CategoryType.TOP && normalizeKey(category.name) === topKey,
    );
    const parentKey = existingTop?.id ?? plannedTopIdsByName.get(topKey) ?? "";
    const subKey = `${parentKey}:${normalizeKey(row.subCategoryName)}`;
    if (!subCategoryKeys.has(subKey)) {
      subCategoryKeys.add(subKey);
      createdCategories += 1;
    }

    const existingProduct = productByCode.get(normalizeKey(row.code));
    if (existingProduct) {
      updatedProducts += 1;
      if (existingProduct.stockQty !== row.qty) {
        plannedMovements += 1;
      }
    } else {
      createdProducts += 1;
      if (row.qty > 0) {
        plannedMovements += 1;
      }
    }
  }

  return {
    dryRun,
    totalRows: rows.length,
    createdCategories,
    createdProducts,
    updatedProducts,
    stockMovementsCreated: stockMovementsCreated ?? plannedMovements,
    skippedRows: 0,
    errors: {},
    warnings: {},
  };
}

export async function importProductsExcel(input: ImportInput): Promise<ImportSummary> {
  const { rows, skippedRows, errors, warnings } = await parseImport(input.buffer);
  await validateImportRows(rows, errors);

  if (Object.keys(errors).length > 0) {
    const summary: ImportSummary = {
      dryRun: input.dryRun,
      totalRows: rows.length,
      createdCategories: 0,
      createdProducts: 0,
      updatedProducts: 0,
      stockMovementsCreated: 0,
      skippedRows,
      errors,
      warnings,
    };

    if (input.dryRun) {
      return summary;
    }
    throw new ValidationError(errors, "Excel import validation failed");
  }

  const existingData = await findExistingData(rows);
  if (input.dryRun) {
    return {
      ...countPlannedSummary(rows, existingData, true),
      skippedRows,
      warnings,
    };
  }

  return prisma.$transaction(async (tx) => {
    const allCategories = await tx.category.findMany({
      select: { id: true, name: true, type: true, parentId: true },
    });
    const topByName = new Map(
      allCategories
        .filter((category) => category.type === CategoryType.TOP)
        .map((category) => [normalizeKey(category.name), category]),
    );
    const subByParentAndName = new Map(
      allCategories
        .filter((category) => category.type === CategoryType.SUB)
        .map((category) => [`${category.parentId ?? ""}:${normalizeKey(category.name)}`, category]),
    );

    let createdCategories = 0;
    let createdProducts = 0;
    let updatedProducts = 0;
    let stockMovementsCreated = 0;

    for (const row of rows) {
      const topKey = normalizeKey(row.topCategoryName);
      let topCategory = topByName.get(topKey);
      if (!topCategory) {
        topCategory = await tx.category.create({
          data: { name: row.topCategoryName, type: CategoryType.TOP, parentId: null },
          select: { id: true, name: true, type: true, parentId: true },
        });
        topByName.set(topKey, topCategory);
        createdCategories += 1;
      }

      const subKey = `${topCategory.id}:${normalizeKey(row.subCategoryName)}`;
      let subCategory = subByParentAndName.get(subKey);
      if (!subCategory) {
        subCategory = await tx.category.create({
          data: {
            name: row.subCategoryName,
            type: CategoryType.SUB,
            parentId: topCategory.id,
          },
          select: { id: true, name: true, type: true, parentId: true },
        });
        subByParentAndName.set(subKey, subCategory);
        createdCategories += 1;
      }

      const existingProduct = await tx.product.findUnique({
        where: { code: row.code },
        select: { id: true, stockQty: true },
      });

      const productData = {
        name: row.name,
        code: row.code,
        barcode: row.barcode,
        sellingPrice: row.sellingPrice,
        discount: row.discount,
        unit: row.unit,
        description: row.description,
        type: row.type,
        availability: row.availability,
        topCategoryId: topCategory.id,
        subCategoryId: subCategory.id,
        isActive: true,
      };

      const product = existingProduct
        ? await tx.product.update({
            where: { id: existingProduct.id },
            data: productData,
            select: { id: true, stockQty: true },
          })
        : await tx.product.create({
            data: { ...productData, saleOrder: 0, stockQty: 0 },
            select: { id: true, stockQty: true },
          });

      if (existingProduct) {
        updatedProducts += 1;
      } else {
        createdProducts += 1;
      }

      const previousQty = product.stockQty;
      const difference = row.qty - previousQty;
      if (difference !== 0) {
        await tx.product.update({
          where: { id: product.id },
          data: { stockQty: row.qty },
          select: { id: true },
        });
        stockMovementsCreated += 1;
      }
    }

    return {
      dryRun: false,
      totalRows: rows.length,
      createdCategories,
      createdProducts,
      updatedProducts,
      stockMovementsCreated,
      skippedRows,
      errors: {},
      warnings,
    };
  });
}

export async function exportProductsExcel(input: ExportInput): Promise<Buffer> {
  const products = await prisma.product.findMany({
    where: buildProductWhere(input),
    orderBy: [{ topCategory: { name: "asc" } }, { subCategory: { name: "asc" } }, { name: "asc" }],
    select: {
      name: true,
      code: true,
      stockQty: true,
      unit: true,
      sellingPrice: true,
      discount: true,
      type: true,
      availability: true,
      description: true,
      barcode: true,
      topCategory: { select: { name: true } },
      subCategory: { select: { name: true } },
    },
  });

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Stock Report");

  worksheet.getCell("A1").value = "TARA SYSTEM : Report generated Time :";
  worksheet.getCell("B1").value = new Date().toString();
  worksheet.getCell("L1").value = "Note:*";
  worksheet.getCell("M1").value = "Discount(%) is ignored when importing, use only discount instead.";
  worksheet.getCell("M2").value = 'Item type cannot be None. Valid "Type" are Quantity and In Stock.';
  worksheet.getCell("M4").value = 'Item code and barcode cells must be "text" type, and must not include ".":';
  worksheet.getCell("M5").value = "Item quantity,price and discount cells must be number only.";
  worksheet.getCell("M6").value = 'Valid "Availability" are AVAILABLE and OUT_OF_STOCK.';
  worksheet.getCell("M7").value = '"Last Bought Price" must be number only.';

  worksheet.getRow(HEADER_ROW).values = EXPORT_HEADERS;
  worksheet.getRow(HEADER_ROW).font = { bold: true };
  worksheet.getRow(HEADER_ROW).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E7EB" },
  };

  products.forEach((product, index) => {
    const row = worksheet.getRow(DATA_START_ROW + index);
    row.values = [
      index + 1,
      product.name,
      product.code,
      product.stockQty,
      product.unit ?? "",
      Number(product.sellingPrice),
      Number(product.discount),
      0,
      unmapType(product.type),
      unmapAvailability(product.availability),
      "",
      product.description ?? "",
      product.topCategory.name,
      product.subCategory.name,
      product.barcode ?? "",
      "",
      "",
      "",
      "",
      "",
    ];
    row.getCell(3).numFmt = "@";
    row.getCell(15).numFmt = "@";
  });

  worksheet.columns = [
    { width: 8 },
    { width: 32 },
    { width: 16 },
    { width: 10 },
    { width: 10 },
    { width: 14 },
    { width: 12 },
    { width: 16 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 28 },
    { width: 20 },
    { width: 24 },
    { width: 18 },
    { width: 28 },
    { width: 18 },
    { width: 24 },
    { width: 18 },
    { width: 18 },
  ];
  worksheet.views = [{ state: "frozen", ySplit: HEADER_ROW }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
