
"use client";

import { useEffect, useState } from "react";

import { updateFeedRecord } from "@/lib/feed";

import {
  normalizeFeedType,
  getFeedTypeOptions,
} from "@/lib/feed-types";

import { getLocalDateString } from "@/lib/date-utils";

import { canEdit } from "@/lib/permissions/governance";

import SaveButton from "@/components/ui/save-button";

import { X } from "lucide-react";

type Props = {
  record: any;
  flocks: any[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  user: any;
  profile?: any;
};

export default function EditFeedForm({
  record,
  flocks,
  onClose,
  onSaved,
  user,
  profile,
}: Props) {
  const [flockId, setFlockId] = useState(
    record?.flock_id || ""
  );

  const [feedType, setFeedType] = useState(
    normalizeFeedType(record?.feed_type || "")
  );

  const [quantityKg, setQuantityKg] = useState(
    record?.quantity_kg?.toString() || ""
  );

  // Preserve the existing date handling.
  const [recordDate, setRecordDate] = useState(
    record?.feed_date || getLocalDateString()
  );

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const [governanceError, setGovernanceError] =
    useState<string | null>(null);

  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  useEffect(() => {
    const governanceResult = canEdit(
      {
        id: user?.id || "",
        role: profile?.role || "",
      },
      record
    );

    if (!governanceResult.allowed) {
      setGovernanceError(
        governanceResult.reason ||
          "You cannot edit this record at this time."
      );
    } else {
      setGovernanceError(null);
    }
  }, [user, profile, record]);

  async function handleSave() {
    if (governanceError || loading) {
      return;
    }

    setErrorMessage(null);

    const quantity = Number(quantityKg);

    if (
      !record?.id ||
      !flockId ||
      !feedType ||
      !recordDate
    ) {
      setErrorMessage(
        "Please complete all required fields."
      );
      return;
    }

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      setErrorMessage(
        "Enter a valid feed quantity greater than zero."
      );
      return;
    }

    try {
      setLoading(true);

      await updateFeedRecord(record.id, {
        flock_id: flockId,
        feed_date: recordDate,
        feed_type: normalizeFeedType(feedType),
        quantity_kg: quantity,
      });

      await onSaved?.();

      setSuccess(true);

      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);
    } catch (error) {
      console.error(
        "Failed to update feed record:",
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to update feed record. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const availableFeedTypes =
    getFeedTypeOptions(feedType);

  if (governanceError) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900">
            Edit Feed Record
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="rounded-xl bg-red-50 border border-red-200 p-4 mb-4">
          <p className="text-red-700 text-sm">
            {governanceError}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-all"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Edit Feed Record
        </h2>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Record Date
          </label>

          <input
            type="date"
            value={recordDate}
            onChange={(e) =>
              setRecordDate(e.target.value)
            }
            className="w-full border border-slate-300 rounded-xl p-4"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Select Flock
          </label>

          <select
            value={flockId}
            onChange={(e) =>
              setFlockId(e.target.value)
            }
            className="w-full border border-slate-300 rounded-xl p-4"
            required
          >
            <option value="">
              Select Flock
            </option>

            {flocks.map((flock) => (
              <option
                key={flock.id}
                value={flock.id}
              >
                {flock.flock_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Feed Type
          </label>

          <select
            value={feedType}
            onChange={(e) =>
              setFeedType(e.target.value)
            }
            className="w-full border border-slate-300 rounded-xl p-4"
            required
          >
            <option value="">
              Select Feed Type
            </option>

            {availableFeedTypes.map((type) => (
              <option
                key={type}
                value={type}
              >
                {type}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">
            Quantity (kg)
          </label>

          <input
            type="number"
            min="0.01"
            step="any"
            placeholder="Enter quantity in kg"
            value={quantityKg}
            onChange={(e) =>
              setQuantityKg(e.target.value)
            }
            className="w-full border border-slate-300 rounded-xl p-4"
            required
          />
        </div>

        {errorMessage && (
          <p className="text-sm text-red-600">
            {errorMessage}
          </p>
        )}

        <SaveButton
          loading={loading}
          success={success}
          label="Update Feed"
        />
      </form>
    </div>
  );
}
