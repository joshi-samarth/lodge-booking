const refundLabels = {
  COMPLETED: 'Refund completed',
  SUCCESS: 'Refund completed',
  PROCESSING: 'Refund processing',
  AWAITING_APPROVAL: 'Awaiting admin approval',
  AWAITING_PAYOUT: 'Awaiting manual payout',
  FAILED: 'Refund failed / support required',
};

export function refundLabel(status) {
  return refundLabels[status] || (status ? 'Refund pending' : 'No refund due');
}
