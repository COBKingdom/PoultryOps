
"use client";

import {
  calculateFeedStock,
} from "@/lib/feed-calculations";

type Props = {
  records: any[];
  feedRecords: any[];
};

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export default function FeedStockSummary({
  records,
  feedRecords,
}: Props) {
  /*
   * The shared calculation engine is the single
   * source of truth for feed stock calculations.
   *
   * Purchases are farm-wide.
   * Consumption includes all farm flocks.
   * All historical records are included.
   *
   * Stock is calculated in KG.
   * Bag equivalents are display-only.
   */

  const calculation = calculateFeedStock(
    records || [],
    feedRecords || []
  );

  /*
   * Include predefined, historical and custom
   * feed types whenever they have activity.
   *
   * This prevents valid historical feed types
   * from disappearing from the summary.
   */
  const activeSummaries = calculation.feedTypes.filter(
    (summary) =>
      summary.purchasedKg > 0 ||
      summary.consumedKg > 0
  );

  /*
   * Empty state.
   */
  if (activeSummaries.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
        <div className="mb-2">
          <h2 className="text-2xl font-bold text-slate-900">
            Current Feed Stock
          </h2>

          <p className="text-slate-500 mt-1">
            Current stock position by feed type.
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center mt-5">
          <p className="text-sm text-slate-500">
            Feed stock information will appear here
            after purchases or feed consumption are recorded.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">

      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Current Feed Stock
        </h2>

        <p className="text-slate-500 mt-1">
          Current inventory position by feed type.
          All stock calculations are in kilograms.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {activeSummaries.map((summary) => {
          /*
           * Shared calculation results:
           *
           * purchasedKg
           * consumedKg
           * availableKg
           * deficitKg
           * purchasedBags
           */

          const hasStockDeficit =
            summary.deficitKg > 0;

          const currentStockKg =
            summary.availableKg;

          /*
           * Display-only conversion to standard
           * 25 kg bag equivalents.
           */
          const currentBagEquivalent =
            currentStockKg / 25;

          /*
           * Stock status:
           *
           * Deficit: Stock Review
           * 0 kg: No Stock
           * Above 0 but below 50 kg: Monitor
           * 50 kg or more: Healthy
           */

          let statusLabel = "Healthy";

          let statusClass =
            "bg-emerald-100 text-emerald-700";

          if (hasStockDeficit) {
            statusLabel = "Stock Review";

            statusClass =
              "bg-red-100 text-red-700";
          } else if (currentStockKg <= 0) {
            statusLabel = "No Stock";

            statusClass =
              "bg-red-100 text-red-700";
          } else if (currentStockKg < 50) {
            statusLabel = "Monitor";

            statusClass =
              "bg-amber-100 text-amber-700";
          }

          const stockTextClass =
            hasStockDeficit || currentStockKg <= 0
              ? "text-red-600"
              : currentStockKg < 50
              ? "text-amber-600"
              : "text-blue-600";

          return (
            <div
              key={summary.feedType}
              className="rounded-2xl border border-slate-200 p-5"
            >

              {/* Feed type and status */}

              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold text-lg text-slate-900">
                  {summary.feedType}
                </h3>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}
                >
                  {statusLabel}
                </span>
              </div>

              <div className="mt-5 space-y-3">

                {/* Purchased */}

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Purchased to date
                  </span>

                  <span className="font-semibold text-slate-900">
                    {formatNumber(summary.purchasedBags)}{" "}
                    {summary.purchasedBags === 1
                      ? "bag"
                      : "bags"}
                  </span>
                </div>

                <div className="text-right -mt-2 text-sm text-slate-500">
                  {formatNumber(summary.purchasedKg)} kg
                </div>

                {/* Consumed */}

                <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                  <span className="text-slate-600">
                    Consumed to date
                  </span>

                  <span className="font-semibold text-slate-900">
                    {formatNumber(summary.consumedKg)} kg
                  </span>
                </div>

                {/* Current stock */}

                <div className="border-t border-slate-200 pt-4">

                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">
                      Current Stock
                    </span>

                    <span
                      className={`font-bold ${stockTextClass}`}
                    >
                      {formatNumber(currentStockKg)} kg
                    </span>
                  </div>

                  <div className="text-right text-sm text-slate-500 mt-1">
                    ≈ {formatNumber(currentBagEquivalent)}{" "}
                    standard 25 kg bag
                    {currentBagEquivalent === 1 ? "" : "s"}
                  </div>

                </div>

                {/* Stock deficit warning */}

                {hasStockDeficit && (
                  <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-3">

                    <p className="text-xs font-semibold text-red-700">
                      Stock review required
                    </p>

                    <p className="text-xs text-red-600 mt-1">
                      Recorded consumption exceeds
                      recorded purchases by{" "}
                      {formatNumber(summary.deficitKg)} kg.
                    </p>

                  </div>
                )}

              </div>
            </div>
          );
        })}

      </div>
    </div>
  );
}
