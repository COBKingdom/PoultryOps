
/**
 * PoultryOps Central Feed Classification
 *
 * Used by:
 * - Feed Consumption
 * - Feed Inventory
 * - Feed Stock Reconciliation
 * - Historical Data
 * - Migration and Import
 */

export const FEED_TYPES = [
  "Starter",
  "Grower",
  "Finisher",
  "Layer Mash",
  "Broiler Starter",
  "Broiler Grower",
  "Broiler Finisher",
  "Concentrate",
  "Supplement",
  "Other",
] as const;

export type FeedType = (typeof FEED_TYPES)[number];

/**
 * Historical names mapped to standard names.
 *
 * Matching is case-insensitive.
 *
 * This does not modify existing database records.
 */
const FEED_TYPE_ALIASES: Record<string, FeedType> = {
  "starter feed": "Starter",
  "grower feed": "Grower",
  "finisher feed": "Finisher",
  "layer mash feed": "Layer Mash",
  "broiler starter feed": "Broiler Starter",
  "broiler grower feed": "Broiler Grower",
  "broiler finisher feed": "Broiler Finisher",
  "concentrate feed": "Concentrate",
  "supplement feed": "Supplement",
  "other feed": "Other",
};

/**
 * Convert any recognised feed classification
 * into the standard PoultryOps classification.
 *
 * Unknown historical values are preserved.
 */
export function normalizeFeedType(
  value: unknown
): string {
  const original = String(value ?? "").trim();

  if (!original) return "Other";

  const normalized = original
    .toLowerCase()
    .replace(/\s+/g, " ");

  const alias = FEED_TYPE_ALIASES[normalized];

  if (alias) return alias;

  const standard = FEED_TYPES.find(
    (type) => type.toLowerCase() === normalized
  );

  return standard || original;
}

/**
 * Return dropdown options.
 *
 * Preserve an unknown historical value when
 * editing an existing record.
 */
export function getFeedTypeOptions(
  currentValue?: unknown
): string[] {
  const normalized = currentValue
    ? normalizeFeedType(currentValue)
    : "";

  const options: string[] = [...FEED_TYPES];

  if (
    normalized &&
    !options.includes(normalized as FeedType)
  ) {
    options.push(normalized as FeedType);
  }

  return options;
}
