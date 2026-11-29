
import { supabase } from "@/lib/supabase";

import {
  DEFAULT_FEED_BAG_WEIGHT_KG,
  getPurchaseQuantityKg,
  getPurchaseQuantityBags,
  getPurchaseTotalPrice,
  sumFeedPurchases,
} from "@/lib/feed-calculations";

import { normalizeFeedType } from "@/lib/feed-types";

const DEFAULT_BAG_WEIGHT_KG = DEFAULT_FEED_BAG_WEIGHT_KG;
const PAGE_SIZE = 1000;

export type FeedStockInput = {
  farm_id: string;
  purchase_date: string;
  feed_type: string;

  quantity_bags: number;
  bag_weight_kg?: number;

  bag_price: number;
  total_price: number;
  quantity_kg: number;

  supplier: string;
  created_by: string;
};

type FeedStockUpdate = {
  purchase_date: string;
  feed_type: string;

  quantity_bags: number;
  bag_weight_kg: number;

  bag_price: number;
  total_price: number;

  quantity_kg: number;
  supplier: string;
};

function toFiniteNumber(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function roundNumber(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function resolveBagWeight(value: unknown): number {
  const weight = toFiniteNumber(value);

  return weight > 0 ? weight : DEFAULT_BAG_WEIGHT_KG;
}

function calculatePurchaseValues(input: {
  quantity_bags: unknown;
  bag_weight_kg: unknown;
  bag_price: unknown;
}) {
  const bags = toFiniteNumber(input.quantity_bags);
  const bagWeight = resolveBagWeight(input.bag_weight_kg);
  const bagPrice = toFiniteNumber(input.bag_price);

  if (
    bags <= 0 ||
    bagPrice < 0 ||
    !Number.isFinite(bags * bagWeight) ||
    !Number.isFinite(bags * bagPrice)
  ) {
    throw new Error("Invalid feed purchase quantities or prices.");
  }

  const quantityKg = roundNumber(bags * bagWeight);
  const totalPrice = roundNumber(bags * bagPrice);

  return {
    quantityBags: bags,
    bagWeightKg: bagWeight,
    bagPrice,
    quantityKg,
    totalPrice,
    unitPrice: quantityKg > 0 ? totalPrice / quantityKg : 0,
  };
}

/**
 * Create a new feed inventory purchase.
 *
 * All purchase quantities are calculated from:
 *
 * Bags × bag weight = total KG
 * Bags × bag price = total purchase cost
 *
 * The calculated values are stored consistently
 * in both current and legacy database fields.
 */
export async function createFeedStock(record: FeedStockInput) {
  if (!record.farm_id || !record.created_by || !record.purchase_date) {
    throw new Error("Missing required feed purchase information.");
  }

  const values = calculatePurchaseValues({
    quantity_bags: record.quantity_bags,
    bag_weight_kg: record.bag_weight_kg,
    bag_price: record.bag_price,
  });

  const { data, error } = await supabase
    .from("feed_inventory")
    .insert({
      farm_id: record.farm_id,
      purchase_date: record.purchase_date,
      feed_type: normalizeFeedType(record.feed_type),

      quantity_bags: values.quantityBags,
      bag_weight_kg: values.bagWeightKg,
      bag_price: values.bagPrice,

      total_price: values.totalPrice,
      quantity_kg: values.quantityKg,

      // Legacy compatibility: price per KG.
      unit_price: values.unitPrice,

      // Legacy compatibility: total purchase cost.
      cost: values.totalPrice,

      supplier: record.supplier?.trim() || null,
      created_by: record.created_by,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Load every feed purchase belonging to a farm.
 *
 * Results are fetched in batches so older purchases
 * are not silently excluded by the Supabase row limit.
 */
export async function getFeedInventory(farmId: string) {
  if (!farmId) {
    return [];
  }

  const allRecords: any[] = [];
  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from("feed_inventory")
      .select(`
        *,
        profiles (
          full_name,
          email
        )
      `)
      .eq("farm_id", farmId)
      .order("purchase_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, end);

    if (error) {
      throw error;
    }

    const batch = data || [];

    allRecords.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    start += PAGE_SIZE;
  }

  return allRecords;
}

/**
 * Get total feed purchased in KG.
 *
 * Uses the same calculation engine as the inventory
 * summary and purchase detail displays.
 *
 * Historical records without quantity_kg are resolved
 * using bags × recorded bag weight, falling back to 25 kg.
 */
export async function getTotalFeedPurchased(farmId: string) {
  if (!farmId) {
    return 0;
  }

  const allRecords: any[] = [];
  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from("feed_inventory")
      .select("quantity_kg, quantity_bags, bag_weight_kg")
      .eq("farm_id", farmId)
      .order("id", { ascending: true })
      .range(start, end);

    if (error) {
      throw error;
    }

    const batch = data || [];

    allRecords.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    start += PAGE_SIZE;
  }

  return sumFeedPurchases(allRecords);
}

/**
 * Convert a feed purchase into the standard
 * PoultryOps purchasing model.
 *
 * Supports:
 * - New bag-based purchase records.
 * - Historical KG-based records.
 * - Records with missing legacy bag details.
 * - Legacy cost and price fields.
 *
 * This function does not modify stored records.
 */
export function getFeedPurchaseDetails(record: any) {
  const safeRecord = record || {};

  const bagWeight = resolveBagWeight(safeRecord.bag_weight_kg);

  const quantityKg = getPurchaseQuantityKg(safeRecord);
  const quantityBags = getPurchaseQuantityBags(safeRecord);
  const totalPrice = getPurchaseTotalPrice(safeRecord);

  let bagPrice = toFiniteNumber(safeRecord.bag_price);

  if (bagPrice <= 0 && quantityBags > 0 && totalPrice > 0) {
    bagPrice = totalPrice / quantityBags;
  }

  return {
    quantityBags: roundNumber(quantityBags),
    bagWeightKg: bagWeight,
    quantityKg: roundNumber(quantityKg),
    bagPrice: roundNumber(bagPrice),
    totalPrice: roundNumber(totalPrice),
  };
}

/**
 * Update an existing feed purchase.
 *
 * farm_id and created_by are deliberately preserved.
 * The original farm association and recorder are not changed.
 */
export async function updateFeedStock(
  id: string,
  updates: FeedStockUpdate
) {
  if (!id || !updates.purchase_date || !updates.feed_type) {
    throw new Error("Missing required feed purchase information.");
  }

  const values = calculatePurchaseValues({
    quantity_bags: updates.quantity_bags,
    bag_weight_kg: updates.bag_weight_kg,
    bag_price: updates.bag_price,
  });

  const { error } = await supabase
    .from("feed_inventory")
    .update({
      purchase_date: updates.purchase_date,
      feed_type: normalizeFeedType(updates.feed_type),

      quantity_bags: values.quantityBags,
      bag_weight_kg: values.bagWeightKg,
      bag_price: values.bagPrice,

      total_price: values.totalPrice,
      quantity_kg: values.quantityKg,

      // Keep legacy fields synchronized.
      unit_price: values.unitPrice,
      cost: values.totalPrice,

      supplier: updates.supplier?.trim() || null,
    })
    .eq("id", id);

  if (error) {
    throw error;
  }
}
