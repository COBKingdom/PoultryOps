
"use client";

import {
  sumFeedConsumption,
  type FeedConsumptionRecord,
} from "@/lib/feed-calculations";

type Props = {
  records: any[];
};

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

function formatNumber(value: number): string {
  return Number(value || 0).toLocaleString(
    undefined,
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }
  );
}

export default function FeedSummary({
  records,
}: Props) {
  const safeRecords = Array.isArray(records)
    ? records
    : [];

  const totalConsumed = sumFeedConsumption(
    safeRecords as FeedConsumptionRecord[]
  );

  const today = getLocalDateString();

  const todayRecords = safeRecords.filter(
    (record) => record.feed_date === today
  );

  const todayConsumed = sumFeedConsumption(
    todayRecords as FeedConsumptionRecord[]
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

      {/* Today */}
      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Today
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {formatNumber(todayConsumed)}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              kg consumed today
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-amber-500 ring-4 ring-amber-100" />
        </div>
      </div>

      {/* Records */}
      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Records
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {safeRecords.length}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              Feed consumption records
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-blue-600 ring-4 ring-blue-100" />
        </div>
      </div>

      {/* Total Consumed */}
      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Total Consumed
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {formatNumber(totalConsumed)}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              kg across all records
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
        </div>
      </div>

    </div>
  );
}
