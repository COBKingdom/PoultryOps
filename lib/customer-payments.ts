
import { supabase } from "@/lib/supabase";

export type CustomerPayment = {
  id: string;
  farm_id: string;
  customer_id: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
};

export type CustomerRefund = {
  id: string;
  farm_id: string;
  customer_id: string;
  payment_id: string;
  amount: number;
  refund_date: string;
  refund_method: string;
  reason: string;
  reference: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

export type AcceptCustomerPaymentInput = {
  customerId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  reference?: string;
  notes?: string;
};

export type CorrectCustomerPaymentInput = {
  paymentId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  reference?: string;
  notes?: string;
};

export type RecordCustomerRefundInput = {
  paymentId: string;
  amount: number;
  refundDate: string;
  refundMethod: string;
  reason: string;
  reference?: string;
  notes?: string;
};

export async function getCustomerPayments(
  farmId: string,
  customerId: string
): Promise<CustomerPayment[]> {
  const { data, error } = await supabase
    .from("customer_payments")
    .select("*")
    .eq("farm_id", farmId)
    .eq("customer_id", customerId)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as CustomerPayment[];
}

export async function getCustomerRefunds(
  farmId: string,
  customerId: string
): Promise<CustomerRefund[]> {
  const { data, error } = await supabase
    .from("customer_refunds")
    .select("*")
    .eq("farm_id", farmId)
    .eq("customer_id", customerId)
    .order("refund_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as CustomerRefund[];
}

/**
 * Calculates the currently refundable, unallocated amount for
 * each supplied payment. The database RPC rechecks this amount
 * under a payment row lock before a refund is actually recorded.
 */
export async function getCustomerPaymentRefundableAmounts(
  payments: CustomerPayment[]
): Promise<Record<string, number>> {
  if (payments.length === 0) return {};

  const paymentIds = payments.map((payment) => payment.id);

  const [
    allocationsResult,
    orderAllocationsResult,
    refundsResult,
  ] = await Promise.all([
    supabase
      .from("customer_payment_allocations")
      .select("payment_id, amount")
      .in("payment_id", paymentIds),

    supabase
      .from("order_payment_allocations")
      .select("payment_id, amount, amount_applied_to_sales")
      .in("payment_id", paymentIds),

    supabase
      .from("customer_refunds")
      .select("payment_id, amount")
      .in("payment_id", paymentIds),
  ]);

  if (allocationsResult.error) throw allocationsResult.error;
  if (orderAllocationsResult.error) throw orderAllocationsResult.error;
  if (refundsResult.error) throw refundsResult.error;

  const allocated: Record<string, number> = {};
  const reserved: Record<string, number> = {};
  const refunded: Record<string, number> = {};

  for (const row of allocationsResult.data || []) {
    allocated[row.payment_id] =
      (allocated[row.payment_id] || 0) + Number(row.amount || 0);
  }

  for (const row of orderAllocationsResult.data || []) {
    const remaining =
      Number(row.amount || 0) -
      Number(row.amount_applied_to_sales || 0);

    reserved[row.payment_id] =
      (reserved[row.payment_id] || 0) + Math.max(remaining, 0);
  }

  for (const row of refundsResult.data || []) {
    refunded[row.payment_id] =
      (refunded[row.payment_id] || 0) + Number(row.amount || 0);
  }

  const result: Record<string, number> = {};

  for (const payment of payments) {
    result[payment.id] = Math.max(
      Number(payment.amount || 0) -
        (allocated[payment.id] || 0) -
        (reserved[payment.id] || 0) -
        (refunded[payment.id] || 0),
      0
    );
  }

  return result;
}

export async function acceptCustomerPayment(
  input: AcceptCustomerPaymentInput
) {
  const {
    customerId,
    amount,
    paymentDate,
    paymentMethod,
    reference,
    notes,
  } = input;

  if (!customerId) throw new Error("Please select a customer.");
  if (!amount || amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (!paymentDate) throw new Error("Payment date is required.");
  if (!paymentMethod) throw new Error("Payment method is required.");

  const { data, error } = await supabase.rpc(
    "accept_customer_payment",
    {
      p_customer_id: customerId,
      p_amount: amount,
      p_payment_date: paymentDate,
      p_payment_method: paymentMethod,
      p_reference: reference?.trim() || null,
      p_notes: notes?.trim() || null,
    }
  );

  if (error) throw error;
  return data as string;
}

export async function correctCustomerPayment(
  input: CorrectCustomerPaymentInput
): Promise<string> {
  const {
    paymentId,
    amount,
    paymentDate,
    paymentMethod,
    reference,
    notes,
  } = input;

  if (!paymentId) throw new Error("Payment record was not found.");
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (!paymentDate) throw new Error("Payment date is required.");
  if (!paymentMethod.trim()) {
    throw new Error("Payment method is required.");
  }

  const { data, error } = await supabase.rpc(
    "correct_customer_payment",
    {
      p_payment_id: paymentId,
      p_amount: amount,
      p_payment_date: paymentDate,
      p_payment_method: paymentMethod.trim(),
      p_reference: reference?.trim() || null,
      p_notes: notes?.trim() || null,
    }
  );

  if (error) throw error;
  return data as string;
}

export async function recordCustomerRefund(
  input: RecordCustomerRefundInput
): Promise<string> {
  const {
    paymentId,
    amount,
    refundDate,
    refundMethod,
    reason,
    reference,
    notes,
  } = input;

  if (!paymentId) throw new Error("Please select the original payment.");
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Refund amount must be greater than zero.");
  }
  if (!refundDate) throw new Error("Refund date is required.");
  if (!refundMethod.trim()) throw new Error("Refund method is required.");
  if (!reason.trim()) throw new Error("Please provide a reason for the refund.");

  const { data, error } = await supabase.rpc("record_customer_refund", {
    p_payment_id: paymentId,
    p_amount: amount,
    p_refund_date: refundDate,
    p_refund_method: refundMethod.trim(),
    p_reason: reason.trim(),
    p_reference: reference?.trim() || null,
    p_notes: notes?.trim() || null,
  });

  if (error) throw error;
  return data as string;
}
