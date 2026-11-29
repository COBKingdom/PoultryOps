
import { supabase } from "@/lib/supabase";

import {
  sumFeedConsumption,
  type FeedConsumptionRecord,
} from "@/lib/feed-calculations";

const PAGE_SIZE = 1000;

export type FeedIntelligencePeriod = {
  from: string;
  to: string;
};

export type FlockFeedPerformance = {
  flockId: string;
  flockName: string;
  startingBirds: number;
  feedConsumedKg: number;
  averageDailyFeedKg: number;
  feedPerStartingBirdKg: number;
  daysInPeriod: number;
};

export type FeedIntelligenceResult = {
  totalFeedConsumedKg: number;
  averageDailyFeedKg: number;
  flockCount: number;
  flocks: FlockFeedPerformance[];
};

type FlockRecord = {
  id: string;
  flock_name: string | null;
  quantity: number | string | null;
};

function toFiniteNumber(value: unknown): number {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

function roundKg(value: number): number {
  return Math.round(
    (value + Number.EPSILON) * 100
  ) / 100;
}

/*
 * Calculate inclusive calendar days using UTC date
 * components. This avoids daylight-saving errors.
 */
function getDaysInPeriod(
  from: string,
  to: string
): number {
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from);
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to);

  if (!startMatch || !endMatch) {
    throw new Error(
      "Invalid Feed Intelligence date range."
    );
  }

  const start = Date.UTC(
    Number(startMatch[1]),
    Number(startMatch[2]) - 1,
    Number(startMatch[3])
  );

  const end = Date.UTC(
    Number(endMatch[1]),
    Number(endMatch[2]) - 1,
    Number(endMatch[3])
  );

  const startDate = new Date(start);
  const endDate = new Date(end);

  if (
    startDate.getUTCFullYear() !== Number(startMatch[1]) ||
    startDate.getUTCMonth() !== Number(startMatch[2]) - 1 ||
    startDate.getUTCDate() !== Number(startMatch[3]) ||
    endDate.getUTCFullYear() !== Number(endMatch[1]) ||
    endDate.getUTCMonth() !== Number(endMatch[2]) - 1 ||
    endDate.getUTCDate() !== Number(endMatch[3])
  ) {
    throw new Error(
      "Invalid Feed Intelligence calendar date."
    );
  }

  if (end < start) {
    throw new Error(
      "The end date cannot be earlier than the start date."
    );
  }

  return Math.floor(
    (end - start) / 86400000
  ) + 1;
}

async function getAllActiveFlocks(
  farmId: string,
  flockId?: string
): Promise<FlockRecord[]> {
  const allFlocks: FlockRecord[] = [];

  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    let query = supabase
      .from("flocks")
      .select("id, flock_name, quantity")
      .eq("farm_id", farmId)
      .is("archived_at", null)
      .order("flock_name")
      .order("id")
      .range(start, end);

    if (flockId) {
      query = query.eq("id", flockId);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const batch = (data || []) as FlockRecord[];

    allFlocks.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    start += PAGE_SIZE;
  }

  return allFlocks;
}

async function getFeedRecordsForPeriod(
  farmId: string,
  period: FeedIntelligencePeriod
): Promise<FeedConsumptionRecord[]> {
  const allRecords: FeedConsumptionRecord[] = [];

  let start = 0;

  while (true) {
    const end = start + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from("feed_records")
      .select(
        "flock_id, feed_type, quantity_kg, feed_date"
      )
      .eq("farm_id", farmId)
      .gte("feed_date", period.from)
      .lte("feed_date", period.to)
      .order("feed_date")
      .order("id")
      .range(start, end);

    if (error) {
      throw error;
    }

    const batch = (data || []) as FeedConsumptionRecord[];

    allRecords.push(...batch);

    if (batch.length < PAGE_SIZE) {
      break;
    }

    start += PAGE_SIZE;
  }

  return allRecords;
}

/*
 * Get actual feed consumption intelligence for a farm.
 *
 * Rules:
 * - Only records belonging to the requested farm are used.
 * - Archived flocks are excluded.
 * - Consumption is grouped by flock.
 * - Only the selected reporting period is counted.
 * - No assumed feed requirements are introduced.
 * - All database result pages are included.
 */
export async function getFeedIntelligence(
  farmId: string,
  period: FeedIntelligencePeriod,
  flockId?: string
): Promise<FeedIntelligenceResult> {
  if (!farmId) {
    throw new Error(
      "A farm must be selected to calculate Feed Intelligence."
    );
  }

  if (!period?.from || !period?.to) {
    throw new Error(
      "A valid Feed Intelligence date range is required."
    );
  }

  const daysInPeriod = getDaysInPeriod(
    period.from,
    period.to
  );

  const flocks = await getAllActiveFlocks(
    farmId,
    flockId
  );

  if (flocks.length === 0) {
    return {
      totalFeedConsumedKg: 0,
      averageDailyFeedKg: 0,
      flockCount: 0,
      flocks: [],
    };
  }

  const feedRecords = await getFeedRecordsForPeriod(
    farmId,
    period
  );

  const selectedFlockIds = new Set(
    flocks.map((flock) => flock.id)
  );

  const consumptionByFlock = new Map<
    string,
    FeedConsumptionRecord[]
  >();

  for (const record of feedRecords) {
    const recordFlockId = record.flock_id;

    if (
      !recordFlockId ||
      !selectedFlockIds.has(recordFlockId)
    ) {
      continue;
    }

    const existing =
      consumptionByFlock.get(recordFlockId) || [];

    existing.push(record);

    consumptionByFlock.set(
      recordFlockId,
      existing
    );
  }

  const performance: FlockFeedPerformance[] =
    flocks.map((flock) => {
      const records =
        consumptionByFlock.get(flock.id) || [];

      const feedConsumedKg = roundKg(
        sumFeedConsumption(records)
      );

      const startingBirds = Math.max(
        0,
        toFiniteNumber(flock.quantity)
      );

      return {
        flockId: flock.id,
        flockName:
          flock.flock_name || "Unnamed Flock",
        startingBirds,
        feedConsumedKg,
        averageDailyFeedKg: roundKg(
          feedConsumedKg / daysInPeriod
        ),
        feedPerStartingBirdKg:
          startingBirds > 0
            ? roundKg(feedConsumedKg / startingBirds)
            : 0,
        daysInPeriod,
      };
    });

  const totalFeedConsumedKg = roundKg(
    performance.reduce(
      (total, flock) =>
        total + flock.feedConsumedKg,
      0
    )
  );

  return {
    totalFeedConsumedKg,
    averageDailyFeedKg: roundKg(
      totalFeedConsumedKg / daysInPeriod
    ),
    flockCount: performance.length,
    flocks: performance,
  };
}
