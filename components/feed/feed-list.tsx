
import { Pencil } from "lucide-react";

import { normalizeFeedType } from "@/lib/feed-types";

type Props = {
  records: any[];
  onEdit: (record: any) => void;
};

function formatQuantity(value: unknown): string {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "0";
  }

  const quantity = Number(value);

  if (!Number.isFinite(quantity)) {
    return "0";
  }

  return quantity.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export default function FeedList({
  records,
  onEdit,
}: Props) {
  const safeRecords = Array.isArray(records)
    ? records
    : [];

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Feed Records
        </h2>

        <p className="text-slate-500 mt-1">
          Recent feeding activity
        </p>
      </div>

      {safeRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <p className="text-lg font-semibold text-slate-700">
            No feed records found
          </p>

          <p className="text-sm text-slate-500 mt-2">
            Try changing the flock, date range, or search.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {safeRecords.map((record) => (
            <div
              key={record.id}
              className="
                rounded-2xl
                border
                border-slate-200
                p-5
                hover:shadow-md
                transition-all
              "
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="font-bold text-lg text-slate-900 truncate">
                    {record.flocks?.flock_name ||
                      "Unknown Flock"}
                  </h3>

                  <p className="text-sm text-slate-500 mt-1">
                    {record.feed_date || "Date not recorded"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onEdit(record)}
                  className="
                    shrink-0
                    rounded-xl
                    border
                    border-blue-200
                    bg-blue-50
                    px-4
                    py-2
                    text-sm
                    font-semibold
                    text-blue-700
                    transition
                    hover:bg-blue-100
                    flex
                    items-center
                    gap-2
                  "
                >
                  <Pencil size={16} />
                  Edit
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">
                    Feed Type
                  </p>

                  <p className="text-lg font-semibold text-slate-900 mt-1">
                    {normalizeFeedType(record.feed_type)}
                  </p>
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">
                    Quantity
                  </p>

                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {formatQuantity(record.quantity_kg)} kg
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
