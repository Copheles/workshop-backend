export type WholesaleTierInput = {
  minQuantity: number;
  unitPrice: number;
};

export type ResolveUnitPriceResult = {
  unitPrice: number;
  tierMinQuantity: number | null;
};

export function resolveUnitPrice(
  retailPrice: number,
  tiers: WholesaleTierInput[],
  quantity: number,
): ResolveUnitPriceResult {
  if (!tiers.length || quantity < 2) {
    return { unitPrice: retailPrice, tierMinQuantity: null };
  }

  const sorted = [...tiers].sort((a, b) => b.minQuantity - a.minQuantity);
  for (const tier of sorted) {
    if (quantity >= tier.minQuantity) {
      return { unitPrice: tier.unitPrice, tierMinQuantity: tier.minQuantity };
    }
  }

  return { unitPrice: retailPrice, tierMinQuantity: null };
}

export function validateWholesaleTiers(tiers: WholesaleTierInput[]): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};
  const seen = new Set<number>();

  tiers.forEach((tier, index) => {
    const prefix = `wholesaleTiers[${index}]`;
    if (!Number.isInteger(tier.minQuantity) || tier.minQuantity < 2) {
      errors[`${prefix}.minQuantity`] = ["minQuantity must be an integer >= 2"];
    }
    if (tier.unitPrice < 0) {
      errors[`${prefix}.unitPrice`] = ["unitPrice must be >= 0"];
    }
    if (seen.has(tier.minQuantity)) {
      errors[`${prefix}.minQuantity`] = ["duplicate minQuantity"];
    }
    seen.add(tier.minQuantity);
  });

  return Object.keys(errors).length > 0 ? errors : null;
}
