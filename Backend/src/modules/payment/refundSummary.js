const paise = value => Math.round(Number(value) * 100);

export function refundStage(refund) {
  if (!refund) return null;
  if (refund.status === "SUCCESS") return "COMPLETED";
  if (refund.status !== "PENDING") return refund.status;
  if (refund.payment.method !== "RAZORPAY") return "AWAITING_PAYOUT";
  if (refund.requiresApproval && !refund.approvedAt) return "AWAITING_APPROVAL";
  return "PROCESSING";
}

// Cancellation entitlement is incremental: previous partial payments were already
// deducted when the cancellation was reserved. Count only subsequent reservations.
export function refundLimits(booking, payment) {
  const refunds = payment.refunds;
  const reserved = refunds.filter(r => ["PENDING", "SUCCESS"].includes(r.status));
  const sum = rows => rows.reduce((total, r) => total + paise(r.amount), 0);
  const balance = Math.max(0, paise(payment.amount) - sum(reserved));
  const unsent = refunds.filter(r => r.status === "PENDING" && !r.providerRefundId)
    .sort((a, b) => a.createdAt - b.createdAt)[0];
  const snapshot = booking.cancellationPolicySnapshot;
  const cancelled = booking.status === "CANCELLED";
  let due = balance;
  if (cancelled) {
    const remaining = snapshot?.reservedBeforeCancellation;
    // Legacy snapshots lack a baseline. Include the original reservation even
    // when PostgreSQL transaction time precedes the application timestamp.
    const since = new Date(snapshot?.cancelledAt || booking.cancelledAt || 0).getTime();
    const paid = remaining != null
      ? Math.max(0, sum(reserved) - paise(remaining))
      : sum(reserved.filter(r => r.createdAt.getTime() >= since - 1000));
    due = Math.min(balance, Math.max(0, paise(snapshot?.refundAmount ?? 0) - paid));
  }
  return {
    refundableAmount: unsent ? Number(unsent.amount) : due / 100,
    additionalRefundLimit: cancelled && !unsent && !due && !refunds.some(r => r.status === "PENDING") ? balance / 100 : 0,
  };
}
