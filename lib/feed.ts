
import { supabase } from "@/lib/supabase";

import {
  normalizeFeedType,
} from "@/lib/feed-types";

/*
 * PoultryOps Feed Consumption
 *
 * Canonical feed types are used for all new records.
 *
 * Historical feed-type labels are supported through
 * normalization when creating new records.
 *
 * Existing database records are not modified.
 */

/*
 * Create a new feed consumption record.
 *
 * Feed type is normalized before insertion.
 * All other submitted fields are preserved.
 */
export async function createFeedRecord(
  record: any
) {
  const { data, error } =
    await supabase
      .from("feed_records")
      .insert({
        ...record,
        feed_type: normalizeFeedType(
          record.feed_type
        ),
      })
      .select()
      .single();

  if (error) throw error;

  return data;
}

/*
 * Get all feed consumption records
 * belonging to a farm.
 *
 * The flock relationship is retained
 * for displaying flock names in the UI.
 *
 * Historical feed-type labels are returned
 * exactly as stored in the database.
 */
export async function getFeedRecords(
  farmId: string
) {
  const { data, error } =
    await supabase
      .from("feed_records")
      .select(`
        *,
        flocks (
          flock_name
        )
      `)
      .eq("farm_id", farmId)
      .order(
        "feed_date",
        { ascending: false }
      );

  if (error) throw error;

  return data;
}

/*
 * Get total feed consumed today.
 *
 * Operational feed consumption
 * remains KG-based.
 */
export async function getTodayFeed(
  farmId: string
) {
  const today =
    new Date()
      .toISOString()
      .split("T")[0];

  const { data, error } =
    await supabase
      .from("feed_records")
      .select("quantity_kg")
      .eq("farm_id", farmId)
      .eq("feed_date", today);

  if (error) throw error;

  return (
    data?.reduce(
      (sum, row) =>
        sum +
        Number(
          row.quantity_kg
        ),
      0
    ) || 0
  );
}

/*
 * Update an existing feed consumption record.
 *
 * Existing records are not automatically
 * normalized or rewritten.
 *
 * This preserves historical feed-type labels
 * unless the user explicitly edits the record.
 */
export async function updateFeedRecord(
  id: string,
  updates: {
    flock_id: string;
    feed_date: string;
    feed_type: string;
    quantity_kg: number;
  }
) {
  const { error } =
    await supabase
      .from("feed_records")
      .update(updates)
      .eq("id", id);

  if (error) throw error;
}
