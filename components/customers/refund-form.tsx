
"use client";

import { useMemo, useState } from "react";
import { getLocalDateString } from "@/lib/date-utils";
import { RotateCcw, ShieldCheck, X } from "lucide-react";

import {
  CustomerPayment,
  recordCustomerRefund,
} from "@/lib/customer-payments";

type Props = {
  customerName: string;
  payments: CustomerPayment[];
  refundableAmounts: Record<string, number>;
  currency: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

const REFUND_METHODS = [
  "Cash",
  "Bank Transfer",
  "POS",
  "Cheque",
  "Other",
];

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${Number(amount || 0).toLocaleString()}`;
  }
}

function formatDate(value: string) {
  if (!value) return "—";
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString();
}

export default function RefundForm({
  customerName,
  payments,
  refundableAmounts,
  currency,
  onClose,
  onSaved,
}: Props) {
  const refundablePayments = useMemo(
    () =>
      payments.filter(
        (payment) => Number(refundableAmounts[payment.id] || 0) > 0
      ),
    [payments, refundableAmounts]
  );

  const [paymentId, setPaymentId] = useState(
    refundablePayments[0]?.id || ""
  );
  const [amount, setAmount] = useState("");
  const [refundDate, setRefundDate] = useState(getLocalDateString());
  const [refundMethod, setRefundMethod] = useState("Cash");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const selectedPayment = refundablePayments.find(
    (payment) => payment.id === paymentId
  );

  const availableAmount = selectedPayment
    ? Number(refundableAmounts[selectedPayment.id] || 0)
    : 0;

  async function handleSubmit() {
    setError("");

    if (!selectedPayment) {
      setError("There is no refundable payment selected.");
      return;
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter a refund amount greater than zero.");
      return;
    }

    if (numericAmount > availableAmount) {
      setError(
        `The refund cannot exceed ${formatCurrency(availableAmount, currency)}.`
      );
      return;
    }

    if (!reason.trim()) {
      setError("Please provide a reason for the refund.");
      return;
    }

    setLoading(true);

    try {
      await recordCustomerRefund({
        paymentId,
        amount: numericAmount,
        refundDate,
        refundMethod,
        reason,
        reference,
        notes,
      });

      setSuccess(true);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to record this refund."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-refund-title"
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-blue-50 p-2 text-blue-700">
                <RotateCcw size={19} />
              </div>
              <h2
                id="customer-refund-title"
                className="text-xl font-bold text-slate-900"
              >
                Customer Refund
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-500">
              Record a refund issued to {customerName}.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          {refundablePayments.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="font-semibold text-amber-900">
                No refundable balance available
              </p>
              <p className="mt-1 text-sm text-amber-800">
                The customer's payments are either fully allocated to sales,
                reserved against orders, or have already been refunded.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 shrink-0 text-blue-700" size={19} />
                  <div>
                    <p className="text-sm font-semibold text-blue-950">
                      Refund protection
                    </p>
                    <p className="mt-1 text-xs leading-5 text-blue-800">
                      Only unallocated customer funds can be refunded.
                      Payments already applied to sales or reserved for orders
                      are protected.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Original Payment
                </label>
                <select
                  value={paymentId}
                  onChange={(event) => {
                    setPaymentId(event.target.value);
                    setAmount("");
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                >
                  {refundablePayments.map((payment) => (
                    <option key={payment.id} value={payment.id}>
                      {formatDate(payment.payment_date)} ·{" "}
                      {payment.payment_method || "Payment"} ·{" "}
                      {formatCurrency(Number(payment.amount), currency)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPayment && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-600">
                      Original payment
                    </span>
                    <span className="text-sm font-semibold text-slate-900">
                      {formatCurrency(Number(selectedPayment.amount), currency)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-blue-800">
                      Available to refund
                    </span>
                    <span className="text-lg font-bold text-blue-800">
                      {formatCurrency(availableAmount, currency)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Refund Amount ({currency})
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={availableAmount}
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Enter amount to refund"
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-base font-semibold outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Refund Date
                  </label>
                  <input
                    type="date"
                    value={refundDate}
                    onChange={(event) => setRefundDate(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Refund Method
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(event) => setRefundMethod(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  >
                    {REFUND_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Reason for Refund
                </label>
                <textarea
                  rows={2}
                  required
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Explain why the refund is being issued"
                  className="w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Reference (optional)
                </label>
                <input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="Transfer reference or receipt number"
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Additional Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Additional details"
                  className="w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white px-5 py-3 sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>

          {refundablePayments.length > 0 && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || success}
              className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Recording Refund..." : "Record Refund"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
