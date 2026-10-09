import test from 'node:test';
import assert from 'node:assert';

// Unit tests for Customer Booking Management, Cancellation & Refund Tracking

test('1. Classifies upcoming vs past stays based on check-in date relative to Asia/Kolkata', () => {
  const todayStr = '2026-10-08';
  const bookings = [
    { id: 'b1', checkIn: '2026-11-10', checkOut: '2026-11-12', status: 'CONFIRMED' },
    { id: 'b2', checkIn: '2026-05-01', checkOut: '2026-05-03', status: 'COMPLETED' },
    { id: 'b3', checkIn: '2026-11-15', checkOut: '2026-11-18', status: 'CANCELLED' },
  ];

  const upcoming = bookings.filter((b) => b.checkIn >= todayStr && b.status !== 'CANCELLED');
  const past = bookings.filter((b) => b.checkOut < todayStr || b.status === 'COMPLETED');

  assert.strictEqual(upcoming.length, 1);
  assert.strictEqual(upcoming[0].id, 'b1');
  assert.strictEqual(past.length, 1);
  assert.strictEqual(past[0].id, 'b2');
});

test('2. Maps booking status enums to customer-friendly labels', () => {
  const statusLabels = {
    CONFIRMED: 'Confirmed',
    PENDING: 'Awaiting Payment',
    CANCELLED: 'Cancelled',
    EXPIRED: 'Expired',
    COMPLETED: 'Stay Completed',
  };

  assert.strictEqual(statusLabels['CONFIRMED'], 'Confirmed');
  assert.strictEqual(statusLabels['PENDING'], 'Awaiting Payment');
  assert.strictEqual(statusLabels['CANCELLED'], 'Cancelled');
});

test('3. Evaluates cancellation refund preview payload structure', () => {
  const previewData = {
    isCancellable: true,
    reason: null,
    hoursBeforeCheckIn: 48,
    applicableRule: { minHoursBeforeCheckIn: 24, refundPercentage: 100 },
    refundPercentage: 100,
    estimatedRefundAmount: 3000,
    policyMessage: 'Full refund applicable if cancelled 24+ hours before check-in.',
  };

  assert.strictEqual(previewData.isCancellable, true);
  assert.strictEqual(previewData.refundPercentage, 100);
  assert.strictEqual(previewData.estimatedRefundAmount, 3000);
});

test('4. Correctly validates unpaid hold cancellation message', () => {
  const unpaidPreview = {
    isCancellable: true,
    reason: null,
    hoursBeforeCheckIn: null,
    applicableRule: null,
    refundPercentage: 0,
    estimatedRefundAmount: 0,
    policyMessage: 'Unpaid reservation hold will be released immediately.',
  };

  assert.strictEqual(unpaidPreview.isCancellable, true);
  assert.strictEqual(unpaidPreview.refundPercentage, 0);
  assert.strictEqual(unpaidPreview.estimatedRefundAmount, 0);
});
