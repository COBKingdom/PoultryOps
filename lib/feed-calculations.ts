
import { FEED_TYPES, normalizeFeedType } from "@/lib/feed-types";

export const DEFAULT_FEED_BAG_WEIGHT_KG = 25;

export type FeedPurchaseRecord = {
  feed_type?: string | null;
  quantity_kg?: number | string | null;
  quantity_bags?: number | string | null;
  bag_weight_kg?: number | string | null;
  total_price?: number | string | null;
  cost?: number | string | null;
  bag_price?: number | string | null;
};

export type FeedConsumptionRecord = {
  feed_type?: string | null;
  quantity_kg?: number | string | null;
  flock_id?: string | null;
  feed_date?: string | null;
};

export type FeedStockBalance = {
  feedType: string;
  purchasedKg: number;
  consumedKg: number;
  balanceKg: number;
  availableKg: number;
  deficitKg: number;
  purchasedBags: number;
};

export type FeedStockCalculation = {
  totalPurchasedKg: number;
  totalConsumedKg: number;
  totalBalanceKg: number;
  totalAvailableKg: number;
  totalDeficitKg: number;
  totalPurchasedBags: number;
  feedTypes: FeedStockBalance[];
};

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function roundKg(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFeedLabel(value?: string | null): string {
  return normalizeFeedType(value || "");
}

/**
 * Resolve purchase quantity in KG.
 *
 * Existing records may have:
 * - quantity_kg populated
 * - only bag quantity and bag weight populated
 * - legacy records with incomplete bag details
 *
 * Never add KG and bag-derived quantity together.
 */
export function getPurchaseQuantityKg(
  record: FeedPurchaseRecord
): number {
  const quantityKg = toNumber(record.quantity_kg);

  if (quantityKg > 0) {
    return roundKg(quantityKg);
  }

  const bags = toNumber(record.quantity_bags);

  if (bags <= 0) {
    return 0;
  }

  const recordedWeight = toNumber(record.bag_weight_kg);

  const bagWeight =
    recordedWeight > 0
      ? recordedWeight
      : DEFAULT_FEED_BAG_WEIGHT_KG;

  return roundKg(bags * bagWeight);
}

/**
 * Resolve purchase bag quantity.
 *
 * If bag quantity was not stored, derive it from
 * the resolved KG quantity and bag weight.
 */
export function getPurchaseQuantityBags(
  record: FeedPurchaseRecord
): number {
  const bags = toNumber(record.quantity_bags);

  if (bags > 0) {
    return roundKg(bags);
  }

  const quantityKg = getPurchaseQuantityKg(record);

  const recordedWeight = toNumber(record.bag_weight_kg);

  const bagWeight =
    recordedWeight > 0
      ? recordedWeight
      : DEFAULT_FEED_BAG_WEIGHT_KG;

  return quantityKg > 0
    ? roundKg(quantityKg / bagWeight)
    : 0;
}

/**
 * Safely resolve purchase price.
 */
export function getPurchaseTotalPrice(
  record: FeedPurchaseRecord
): number {
  const totalPrice = toNumber(record.total_price);

  if (totalPrice > 0) {
    return roundKg(totalPrice);
  }

  return roundKg(toNumber(record.cost));
}

/**
 * Sum valid consumption quantities.
 */
export function sumFeedConsumption(
  records: FeedConsumptionRecord[]
): number {
  return roundKg(
    records.reduce((total, record) => {
      const quantity = toNumber(record.quantity_kg);

      return total + Math.max(0, quantity);
    }, 0)
  );
}

/**
 * Sum purchase quantities using the same legacy-safe
 * conversion rule throughout the application.
 */
export function sumFeedPurchases(
  records: FeedPurchaseRecord[]
): number {
  return roundKg(
    records.reduce(
      (total, record) =>
        total + getPurchaseQuantityKg(record),
      0
    )
  );
}

/**
 * Calculate feed stock by normalized feed type.
 *
 * Purchases are farm-level records.
 * Consumption may be farm-wide or filtered by flock
 * before being passed into this function.
 */
export function calculateFeedStock(
  purchases: FeedPurchaseRecord[],
  consumption: FeedConsumptionRecord[]
): FeedStockCalculation {
  const labels = new Set<string>(FEED_TYPES);

  for (const record of purchases) {
    labels.add(getFeedLabel(record.feed_type));
  }

  for (const record of consumption) {
    labels.add(getFeedLabel(record.feed_type));
  }

  const feedTypes: FeedStockBalance[] = [];

  for (const feedType of labels) {
    const matchingPurchases = purchases.filter(
      (record) => getFeedLabel(record.feed_type) === feedType
    );

    const matchingConsumption = consumption.filter(
      (record) => getFeedLabel(record.feed_type) === feedType
    );

    const purchasedKg = sumFeedPurchases(matchingPurchases);
    const consumedKg = sumFeedConsumption(matchingConsumption);

    const balanceKg = roundKg(purchasedKg - consumedKg);

    const purchasedBags = roundKg(
      matchingPurchases.reduce(
        (total, record) =>
          total + getPurchaseQuantityBags(record),
        0
      )
    );

    feedTypes.push({
      feedType,
      purchasedKg,
      consumedKg,
      balanceKg,
      availableKg: roundKg(Math.max(0, balanceKg)),
      deficitKg: roundKg(Math.max(0, -balanceKg)),
      purchasedBags,
    });
  }

  const totalPurchasedKg = roundKg(
    feedTypes.reduce((sum, item) => sum + item.purchasedKg, 0)
  );

  const totalConsumedKg = roundKg(
    feedTypes.reduce((sum, item) => sum + item.consumedKg, 0)
  );

  const totalBalanceKg = roundKg(
    totalPurchasedKg - totalConsumedKg
  );

  return {
    totalPurchasedKg,
    totalConsumedKg,
    totalBalanceKg,
    totalAvailableKg: roundKg(Math.max(0, totalBalanceKg)),
    totalDeficitKg: roundKg(Math.max(0, -totalBalanceKg)),
    totalPurchasedBags: roundKg(
      feedTypes.reduce((sum, item) => sum + item.purchasedBags, 0)
    ),
    feedTypes,
  };
}
