
import { supabase } from "@/lib/supabase";

import {
  normalizeFeedType,
} from "@/lib/feed-types";

import {
  sumFeedConsumption,
  type FeedConsumptionRecord,
} from "@/lib/feed-calculations";

const PAGE_SIZE = 1000;

type FeedRecordInput = {
  farm_id: string;
  flock_id: string;
  feed_date: string;
  feed_type: string;
  quantity_kg: number;
  [key: string]: any;
};

type FeedRecordUpdate = {
  flock_id: string;
  feed_date: string;
  feed_type: string;
  quantity_kg: number;
};

function toFiniteNumber(value: unknown): number {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function getLocalDateString(): string {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(
    today.getMonth() + 1
  ).padStart(2, "0");
  const day = String(
    today.getDate()
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function validateFeedRecord(
  record: {
    farm_id?: string;
    flock_id?: string;
    feed_date?: string;
    feed_type?: string;
    quantity_kg?: unknown;
  }
) {
  if (
    !record.farm_id ||
    !record.flock_id ||
    !record.feed_date ||
    !record.feed_type?.trim()
  ) {
    throw new Error(
      "Please provide the farm, flock, date, feed type and quantity."
    );
  }

  const quantity = toFiniteNumber(
    record.quantity_kg
  );

  if (
    !Number.isFinite(quantity) ||
    quantity <= 0
  ) {
    throw new Error(
      "Feed consumption quantity must be greater than zero."
    );
  }

  return quantity;
}

/*
 * Create a new feed consumption record.
 *
 * New records use canonical feed types.
 * Quantities are stored in kilograms.
 * Existing historical records are untouched.
 */
export async function createFeedRecord(
  record: FeedRecordInput
) {
  if (!record) {
    throw new Error(
      "Feed consumption information is required."
    );
  }

  const quantityKg = validateFeedRecord(
    record
  );

  const { data, error } = await supabase
    .from("feed_records")
    .insert({
      ...record,
      feed_type: normalizeFeedType(
        record.feed_type
      ),
      quantity_kg: quantityKg,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

/*
 * Get every feed consumption record
 * belonging to a farm.
 *
 * Pagination prevents records beyond
 * the Supabase result limit from being omitted.
 *
 * Flock names are retained for existing UI use.
 * Historical feed-type labels remain unchanged.
 */
export async function getFeedRecords(
  farmId: string
) {
  if (!farmId) {
    return [];
  }

  const allRecords: any[] = [];

  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from("feed_records")
      .select(`
        *,
        flocks (
          flock_name
        )
      `)
      .eq("farm_id", farmId)
      .order("feed_date", {
        ascending: false,
      })
      .order("created_at", {
        ascending: false,
      })
      .order("id", {
        ascending: false,
      })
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

/*
 * Get total feed consumed today.
 *
 * Uses the local calendar date and
 * the shared feed consumption calculation.
 *
 * Pagination ensures all today's records
 * are included.
 */
export async function getTodayFeed(
  farmId: string
) {
  if (!farmId) {
    return 0;
  }

  const today = getLocalDateString();

  const allRecords: FeedConsumptionRecord[] = [];

  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from("feed_records")
      .select("feed_type, quantity_kg, flock_id, feed_date")
      .eq("farm_id", farmId)
      .eq("feed_date", today)
      .order("id", {
        ascending: true,
      })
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

  return sumFeedConsumption(allRecords);
}

/*
 * Update an existing feed consumption record.
 *
 * Updated feed types are normalized.
 * Quantities must be valid positive KG values.
 * Historical records are not rewritten unless edited.
 */
export async function updateFeedRecord(
  id: string,
  updates: FeedRecordUpdate
) {
  if (
    !id ||
    !updates ||
    !updates.flock_id ||
    !updates.feed_date ||
    !updates.feed_type?.trim()
  ) {
    throw new Error(
      "Missing required feed consumption information."
    );
  }

  const quantityKg = toFiniteNumber(
    updates.quantity_kg
  );

  if (
    !Number.isFinite(quantityKg) ||
    quantityKg <= 0
  ) {
    throw new Error(
      "Feed consumption quantity must be greater than zero."
    );
  }

  const { error } = await supabase
    .from("feed_records")
    .update({
      flock_id: updates.flock_id,
      feed_date: updates.feed_date,
      feed_type: normalizeFeedType(
        updates.feed_type
      ),
      quantity_kg: quantityKg,
    })
    .eq("id", id);

  if (error) {
    throw error;
  }
}
