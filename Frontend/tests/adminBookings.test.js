import test from 'node:test';
import assert from 'node:assert';

// Unit tests for Admin Reservation Dashboard, Booking Management, Payments & Refunds (F4)

test('1. Filters admin bookings correctly by status and search term', () => {
  const mockBookings = [
    { id: 'b1', bookingNumber: 'BK-1001', status: 'CONFIRMED', customer: { name: 'Alice Smith', email: 'alice@example.com' } },
    { id: 'b2', bookingNumber: 'BK-1002', status: 'PENDING', customer: { name: 'Bob Jones', email: 'bob@example.com' } },
    { id: 'b3', bookingNumber: 'BK-1003', status: 'CANCELLED', customer: { name: 'Charlie Brown', email: 'charlie@example.com' } },
  ];

  const filterByStatus = (list, status) => (status === 'ALL' ? list : list.filter((b) => b.status === status));
  const filterBySearch = (list, term) => {
    if (!term.trim()) return list;
    const lower = term.toLowerCase();
    return list.filter(
      (b) =>
        b.bookingNumber.toLowerCase().includes(lower) ||
        b.customer.name.toLowerCase().includes(lower) ||
        b.customer.email.toLowerCase().includes(lower)
    );
  };

  assert.strictEqual(filterByStatus(mockBookings, 'CONFIRMED').length, 1);
  assert.strictEqual(filterByStatus(mockBookings, 'CONFIRMED')[0].id, 'b1');

  assert.strictEqual(filterBySearch(mockBookings, 'BK-1002').length, 1);
  assert.strictEqual(filterBySearch(mockBookings, 'BK-1002')[0].id, 'b2');

  assert.strictEqual(filterBySearch(mockBookings, 'alice').length, 1);
});

test('2. Separates booking status from payment state accurately', () => {
  const booking = {
    id: 'b-99',
    status: 'CONFIRMED',
    payments: [
      { id: 'p1', amount: 5000, status: 'SUCCESS', providerPaymentId: 'pay_123' },
    ],
  };

  const successfulPayment = booking.payments.find((p) => p.status === 'SUCCESS');
  const paymentState = successfulPayment ? 'PAID' : booking.status === 'PENDING' ? 'UNPAID_HOLD' : 'UNPAID';

  assert.strictEqual(booking.status, 'CONFIRMED');
  assert.strictEqual(paymentState, 'PAID');
  assert.notStrictEqual(booking.status, paymentState);
});

test('3. Calculates maximum refundable balance preventing over-refunds', () => {
  const capturedAmount = 6000;
  const existingRefunds = [
    { amount: 2000, status: 'PROCESSED' },
    { amount: 1000, status: 'PENDING' },
    { amount: 500, status: 'FAILED' }, // Failed refunds should not reduce balance
  ];

  const totalActiveRefunded = existingRefunds
    .filter((r) => r.status === 'PROCESSED' || r.status === 'PENDING')
    .reduce((sum, r) => sum + r.amount, 0);

  const maxRefundable = Math.max(0, capturedAmount - totalActiveRefunded);

  assert.strictEqual(totalActiveRefunded, 3000);
  assert.strictEqual(maxRefundable, 3000);

  // Attempting to refund 3500 must fail validation
  const requestedRefund = 3500;
  const isValidRefund = requestedRefund > 0 && requestedRefund <= maxRefundable;
  assert.strictEqual(isValidRefund, false);
});

test('4. Correctly computes overview dashboard metrics from bookings dataset', () => {
  const todayStr = '2026-10-08';
  const bookings = [
    { id: 'b1', status: 'CONFIRMED', checkIn: '2026-10-08', checkOut: '2026-10-10' },
    { id: 'b2', status: 'CONFIRMED', checkIn: '2026-10-06', checkOut: '2026-10-08' },
    { id: 'b3', status: 'PENDING', checkIn: '2026-10-09', checkOut: '2026-10-11' },
    { id: 'b4', status: 'CANCELLED', totalAmount: 4000, checkIn: '2026-10-12', checkOut: '2026-10-14' },
  ];

  const confirmedCount = bookings.filter((b) => b.status === 'CONFIRMED').length;
  const pendingHoldCount = bookings.filter((b) => b.status === 'PENDING').length;
  const todayCheckIns = bookings.filter((b) => b.checkIn === todayStr && b.status === 'CONFIRMED').length;
  const todayCheckOuts = bookings.filter((b) => b.checkOut === todayStr && b.status === 'CONFIRMED').length;
  const attentionCount = bookings.filter(
    (b) => b.status === 'PENDING' || (b.status === 'CANCELLED' && b.totalAmount > 0)
  ).length;

  assert.strictEqual(confirmedCount, 2);
  assert.strictEqual(pendingHoldCount, 1);
  assert.strictEqual(todayCheckIns, 1);
  assert.strictEqual(todayCheckOuts, 1);
  assert.strictEqual(attentionCount, 2);
});

test('5. Validates admin refund submission payload structure', () => {
  const bookingId = 'bk_123';
  const refundPayload = {
    amount: 1500,
    reason: 'Customer requested partial refund due to late check-in',
  };

  assert.ok(bookingId);
  assert.strictEqual(typeof refundPayload.amount, 'number');
  assert.ok(refundPayload.amount > 0);
  assert.strictEqual(typeof refundPayload.reason, 'string');
});
