
"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { useAuth } from "@/contexts/AuthContext";
import { useCurrentFarm } from "@/hooks/useCurrentFarm";
import { useFeedInventory } from "@/hooks/useFeedInventory";
import { useFeed } from "@/hooks/useFeed";

import { getFarmFlocks } from "@/lib/flocks";

import {
  getDefaultDateRangeSelection,
  type DateRangeSelection,
} from "@/lib/date-ranges";

import { canEdit } from "@/lib/permissions/governance";

import {
  sumFeedPurchases,
  sumFeedConsumption,
  calculateFeedStock,
} from "@/lib/feed-calculations";

import AppShell from "@/components/layout/app-shell";

import OperationsToolbar from "@/components/operations/operations-toolbar";
import OperationsPagination from "@/components/operations/operations-pagination";

import ReportFilter from "@/components/reports/report-filter";

import AddFeedStockForm from "@/components/feed-inventory/add-feed-stock-form";
import EditFeedStockForm from "@/components/feed-inventory/edit-feed-stock-form";
import FeedStockList from "@/components/feed-inventory/feed-stock-list";
import FeedStockSummary from "@/components/feed-inventory/feed-stock-summary";

export default function FeedInventoryPage() {
  const { user, profile } = useAuth();

  const {
    farm,
    loading: farmLoading,
  } = useCurrentFarm();

  const farmId = farm?.id;

  const {
    records,
    loading: inventoryLoading,
    refresh,
  } = useFeedInventory(farmId);

  const {
    records: feedRecords,
  } = useFeed(farmId);

  const [flocks, setFlocks] = useState<any[]>([]);

  const [searchQuery, setSearchQuery] = useState("");

  const [selectedFlockId, setSelectedFlockId] = useState("");

  const [currentPage, setCurrentPage] = useState(1);

  const pageSize = 10;

  const [dateRangeSelection, setDateRangeSelection] =
    useState<DateRangeSelection>(
      getDefaultDateRangeSelection()
    );

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [editingRecord, setEditingRecord] = useState<any | null>(
    null
  );

  /*
   * ---------------------------------------------------------
   * LOAD FARM FLOCKS
   * ---------------------------------------------------------
   */

  useEffect(() => {
    let active = true;

    async function loadFlocks() {
      if (!farmId) {
        setFlocks([]);
        return;
      }

      try {
        const result = await getFarmFlocks(farmId);

        if (active) {
          setFlocks(result || []);
        }
      } catch (error) {
        console.error("Failed to load farm flocks:", error);

        if (active) {
          setFlocks([]);
        }
      }
    }

    loadFlocks();

    return () => {
      active = false;
    };
  }, [farmId]);

  /*
   * ---------------------------------------------------------
   * PURCHASES DURING SELECTED PERIOD
   *
   * Purchases belong to the farm, not individual flocks.
   * The date filter applies to purchase records.
   * ---------------------------------------------------------
   */

  const dateFilteredRecords = useMemo(() => {
    const { start, end } = dateRangeSelection.range;

    return records.filter((record) => {
      const date = record.purchase_date;

      if (!date) {
        return false;
      }

      return date >= start && date <= end;
    });
  }, [records, dateRangeSelection]);

  /*
   * ---------------------------------------------------------
   * FEED CONSUMPTION DURING SELECTED PERIOD
   * ---------------------------------------------------------
   */

  const dateFilteredFeed = useMemo(() => {
    const { start, end } = dateRangeSelection.range;

    return feedRecords.filter((record) => {
      const date = record.feed_date;

      if (!date) {
        return false;
      }

      return date >= start && date <= end;
    });
  }, [feedRecords, dateRangeSelection]);

  /*
   * ---------------------------------------------------------
   * CONSUMPTION FOR SELECTED FLOCK
   *
   * Only consumption records have flock_id.
   * ---------------------------------------------------------
   */

  const flockFilteredFeed = useMemo(() => {
    if (!selectedFlockId) {
      return dateFilteredFeed;
    }

    return dateFilteredFeed.filter(
      (record) => record.flock_id === selectedFlockId
    );
  }, [dateFilteredFeed, selectedFlockId]);

  /*
   * ---------------------------------------------------------
   * ALL-TIME FARM CONSUMPTION
   *
   * Used for actual farm stock calculations.
   *
   * Never filter farm-wide purchases by flock.
   * ---------------------------------------------------------
   */

  const allTimeFeedConsumption = useMemo(() => {
    return sumFeedConsumption(feedRecords);
  }, [feedRecords]);

  /*
   * ---------------------------------------------------------
   * KPI VALUES
   *
   * Purchased:
   *   Farm purchases during the selected date range.
   *
   * Consumed:
   *   Consumption during the selected date range.
   *   Respects the selected flock.
   *
   * Current Stock:
   *   All-time farm purchases minus all-time consumption.
   *   Independent of date and flock filters.
   * ---------------------------------------------------------
   */

  const kpiValues = useMemo(() => {
    const purchased = sumFeedPurchases(dateFilteredRecords);

    const consumed = sumFeedConsumption(flockFilteredFeed);

    const stockCalculation = calculateFeedStock(
      records,
      feedRecords
    );

    return {
      purchased,
      consumed,
      currentStock: stockCalculation.totalAvailableKg,
      totalPurchased: stockCalculation.totalPurchasedKg,
      totalConsumed: allTimeFeedConsumption,
    };
  }, [
    dateFilteredRecords,
    flockFilteredFeed,
    records,
    feedRecords,
    allTimeFeedConsumption,
  ]);

  /*
   * ---------------------------------------------------------
   * SEARCH PURCHASE RECORDS
   *
   * Purchase records remain farm-wide.
   * Search is applied after date filtering.
   * ---------------------------------------------------------
   */

  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) {
      return dateFilteredRecords;
    }

    const query = searchQuery.toLowerCase().trim();

    return dateFilteredRecords.filter((record) => {
      const feedType = String(
        record.feed_type || ""
      ).toLowerCase();

      const supplier = String(
        record.supplier || ""
      ).toLowerCase();

      const date = String(
        record.purchase_date || ""
      ).toLowerCase();

      return (
        feedType.includes(query) ||
        supplier.includes(query) ||
        date.includes(query)
      );
    });
  }, [dateFilteredRecords, searchQuery]);

  /*
   * ---------------------------------------------------------
   * PAGINATION
   * ---------------------------------------------------------
   */

  const totalItems = filteredRecords.length;

  const totalPages =
    Math.ceil(totalItems / pageSize) || 1;

  const startIndex = (currentPage - 1) * pageSize;

  const paginatedRecords = filteredRecords.slice(
    startIndex,
    startIndex + pageSize
  );

  /*
   * ---------------------------------------------------------
   * RESET PAGINATION
   * ---------------------------------------------------------
   */

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedFlockId,
    dateRangeSelection,
  ]);

  /*
   * ---------------------------------------------------------
   * EDIT GOVERNANCE
   * ---------------------------------------------------------
   */

  function handleEditRecord(record: any) {
    const governanceResult = canEdit(
      {
        id: user?.id || "",
        role: profile?.role || "",
      },
      record
    );

    if (!governanceResult.allowed) {
      alert(
        governanceResult.reason ||
          "You cannot edit this record at this time."
      );

      return;
    }

    setEditingRecord(record);
    setIsEditModalOpen(true);
  }

  function handleCloseEditModal() {
    setIsEditModalOpen(false);
    setEditingRecord(null);
  }

  /*
   * ---------------------------------------------------------
   * KPI CARDS
   * ---------------------------------------------------------
   */

  const kpiCards = (
    <>
      {/* Purchased */}

      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Purchased
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {Number(kpiValues.purchased.toFixed(2))}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              kg · Farm purchases during selected period
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-blue-600 ring-4 ring-blue-100" />
        </div>
      </div>

      {/* Consumed */}

      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Consumed
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {Number(kpiValues.consumed.toFixed(2))}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              kg · Selected period
              {selectedFlockId ? " · Selected flock" : " · All flocks"}
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
        </div>
      </div>

      {/* Current Stock */}

      <div className="relative min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white p-5 shadow-[4px_5px_0_rgba(37,99,235,0.09),0_8px_22px_rgba(15,23,42,0.07)]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-blue-500/85" />

        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-500">
              Current Stock
            </div>

            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {Number(kpiValues.currentStock.toFixed(2))}
            </div>

            <div className="mt-1 text-xs text-slate-400">
              kg · Actual farm-wide balance
            </div>
          </div>

          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full bg-blue-600 ring-4 ring-blue-100" />
        </div>
      </div>
    </>
  );

  /*
   * ---------------------------------------------------------
   * SEARCH TOOLBAR
   * ---------------------------------------------------------
   */

  const toolbar = (
    <OperationsToolbar
      searchPlaceholder="Search inventory records..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    />
  );

  /*
   * ---------------------------------------------------------
   * PAGINATION
   * ---------------------------------------------------------
   */

  const pagination = (
    <OperationsPagination
      current={currentPage}
      total={totalPages}
      pageSize={pageSize}
      totalItems={totalItems}
      onPageChange={setCurrentPage}
    />
  );

  /*
   * ---------------------------------------------------------
   * LOADING STATE
   * ---------------------------------------------------------
   */

  if (farmLoading) {
    return (
      <AppShell email={user?.email || ""}>
        <div className="space-y-6">
          <div />
        </div>
      </AppShell>
    );
  }

  /*
   * ---------------------------------------------------------
   * PAGE
   * ---------------------------------------------------------
   */

  return (
    <AppShell email={user?.email || ""}>
      <div className="space-y-6">

        {/* Page Title */}

        <h1 className="text-2xl font-bold text-slate-900">
          Feed Inventory
        </h1>

        {/* KPI Cards */}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {kpiCards}
        </div>

        {/* Search + Flock + Date Filter */}

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">

          <div className="flex-1">
            {toolbar}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">

            {/* Flock Filter */}

            <select
              value={selectedFlockId}
              onChange={(e) =>
                setSelectedFlockId(e.target.value)
              }
              className="
                w-full
                sm:w-56
                border
                border-slate-200
                bg-white
                rounded-xl
                px-4
                py-3
                text-sm
                text-slate-700
                shadow-sm
                focus:outline-none
                focus:ring-2
                focus:ring-blue-500
              "
            >
              <option value="">
                All Flocks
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

            {/* Date Filter */}

            <ReportFilter
              value={dateRangeSelection}
              onChange={setDateRangeSelection}
            />

          </div>
        </div>

        {/* Selected Flock Indicator */}

        {selectedFlockId && (
          <div className="flex flex-wrap items-center gap-2">

            <span className="text-sm text-slate-500">
              Consumption filtered by:
            </span>

            <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-700">
              {flocks.find(
                (flock) => flock.id === selectedFlockId
              )?.flock_name || "Selected Flock"}
            </span>

            <span className="text-xs text-slate-400">
              Purchases and current stock remain farm-wide.
            </span>

            <button
              type="button"
              onClick={() => setSelectedFlockId("")}
              className="text-sm font-medium text-slate-500 hover:text-slate-900"
            >
              Clear
            </button>

          </div>
        )}

        {/* Farm-Wide Feed Stock Summary */}

        <FeedStockSummary
          records={records}
          feedRecords={feedRecords}
        />

        {/* Main Content */}

        <div className="grid lg:grid-cols-12 gap-6 items-start">

          {/* Purchase Records */}

          <div className="lg:col-span-8 lg:order-first">

            {inventoryLoading ? (
              <div className="space-y-3">

                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-40 bg-slate-200 rounded-2xl animate-pulse"
                  />
                ))}

              </div>
            ) : (
              <FeedStockList
                records={paginatedRecords}
                onEdit={handleEditRecord}
              />
            )}

          </div>

          {/* Quick Entry */}

          <div className="lg:col-span-4 lg:order-last">

            <div className="lg:sticky lg:top-20">

              <AddFeedStockForm
                farmId={farmId}
                user={user}
                onSaved={refresh}
              />

            </div>

          </div>

        </div>

        {/* Pagination */}

        {pagination && (
          <div className="flex items-center justify-center pt-4">
            {pagination}
          </div>
        )}

        {/* Edit Modal */}

        {isEditModalOpen && editingRecord && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">

            <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto">

              <EditFeedStockForm
                record={editingRecord}
                onClose={handleCloseEditModal}
                onSaved={refresh}
                user={user}
                profile={profile}
              />

            </div>

          </div>
        )}

      </div>
    </AppShell>
  );
}
