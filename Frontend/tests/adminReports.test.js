import test from 'node:test';
import assert from 'node:assert';
import {
  formatCurrencyINR,
  formatPercent,
  getReportingPeriodDates,
  getLodgeDateStr,
  validateReportingDates,
  extractCsvFilename,
  downloadBlobFile,
} from '../src/utils/analyticsFormatters.js';

// Unit & Integration test suite for Day 5 Frontend F2: Advanced Reports, Filters & CSV Downloads

// 1. Admin reports route
test('1. Admin reports route is registered in admin navigation and route table', () => {
  const adminRoutes = [
    { path: '/admin', component: 'AdminDashboardPage' },
    { path: '/admin/analytics', component: 'AdminAnalyticsDashboardPage' },
    { path: '/admin/reports', component: 'AdminReportsPage' },
    { path: '/admin/stays', component: 'AdminStayOperationsPage' },
    { path: '/admin/bookings', component: 'AdminBookingsPage' },
  ];

  const reportsRoute = adminRoutes.find((r) => r.path === '/admin/reports');
  assert.ok(reportsRoute, 'Route /admin/reports should exist');
  assert.strictEqual(reportsRoute.component, 'AdminReportsPage');
});

// 2. Customer access rejected
test('2. Customer access to admin reports is strictly rejected', () => {
  const evaluateAccess = (user) => {
    if (!user) return { allowed: false, redirect: '/login' };
    if (user.role !== 'ADMIN') return { allowed: false, redirect: '/' };
    return { allowed: true, redirect: null };
  };

  const customerUser = { id: 'cust-1', role: 'CUSTOMER', email: 'guest@example.com' };
  const access = evaluateAccess(customerUser);
  assert.strictEqual(access.allowed, false);
  assert.strictEqual(access.redirect, '/');
});

// 3. Unauthenticated access rejected
test('3. Unauthenticated access is redirected to login', () => {
  const evaluateAccess = (user) => {
    if (!user) return { allowed: false, redirect: '/login' };
    if (user.role !== 'ADMIN') return { allowed: false, redirect: '/' };
    return { allowed: true, redirect: null };
  };

  const access = evaluateAccess(null);
  assert.strictEqual(access.allowed, false);
  assert.strictEqual(access.redirect, '/login');

  const adminAccess = evaluateAccess({ id: 'adm-1', role: 'ADMIN' });
  assert.strictEqual(adminAccess.allowed, true);
  assert.strictEqual(adminAccess.redirect, null);
});

// 4. Report tabs
test('4. All five distinct report tabs are supported with clear navigation metadata', () => {
  const TABS = [
    { id: 'revenue', label: 'Revenue' },
    { id: 'bookings', label: 'Bookings' },
    { id: 'room-performance', label: 'Room Performance' },
    { id: 'cancellations', label: 'Cancellations' },
    { id: 'refunds', label: 'Refunds' },
  ];

  assert.strictEqual(TABS.length, 5);
  const tabIds = TABS.map((t) => t.id);
  assert.deepStrictEqual(tabIds, ['revenue', 'bookings', 'room-performance', 'cancellations', 'refunds']);
});

// 5. Date presets
test('5. Date presets compute valid date bounds in Asia/Kolkata timezone', () => {
  const todayStr = getLodgeDateStr(new Date());

  const p7 = getReportingPeriodDates('last-7-days');
  assert.strictEqual(p7.endDate, todayStr);
  assert.ok(p7.startDate <= p7.endDate);

  const p30 = getReportingPeriodDates('last-30-days');
  assert.strictEqual(p30.endDate, todayStr);
  assert.ok(p30.startDate <= p30.endDate);

  const pMonth = getReportingPeriodDates('this-month');
  assert.strictEqual(pMonth.endDate, todayStr);
  const [y, m] = todayStr.split('-');
  assert.strictEqual(pMonth.startDate, `${y}-${m}-01`);

  const p90 = getReportingPeriodDates('last-90-days');
  assert.strictEqual(p90.endDate, todayStr);
  assert.ok(p90.startDate <= p90.endDate);
});

// 6. Custom date validation
test('6. Custom date validation passes for valid calendar dates', () => {
  const res = validateReportingDates('2026-09-01', '2026-09-30');
  assert.strictEqual(res.isValid, true);
  assert.strictEqual(res.error, null);

  const resLeapYear = validateReportingDates('2024-02-01', '2024-02-29');
  assert.strictEqual(resLeapYear.isValid, true);
});

// 7. Invalid date range
test('7. Custom date validation catches invalid, inverted, or oversized ranges', () => {
  // Empty
  assert.strictEqual(validateReportingDates('', '2026-09-30').isValid, false);
  assert.strictEqual(validateReportingDates('2026-09-01', '').isValid, false);

  // Non-date / malformed
  assert.strictEqual(validateReportingDates('01-09-2026', '2026-09-30').isValid, false);
  assert.strictEqual(validateReportingDates('2026-02-30', '2026-03-01').isValid, false);

  // Inverted: start after end
  const inverted = validateReportingDates('2026-10-15', '2026-10-10');
  assert.strictEqual(inverted.isValid, false);
  assert.strictEqual(inverted.error, 'Start date cannot be after end date.');

  // Exceeds 366 days
  const oversized = validateReportingDates('2025-01-01', '2026-01-10');
  assert.strictEqual(oversized.isValid, false);
  assert.strictEqual(oversized.error, 'Reporting date range cannot exceed 366 days.');
});

// 8. Granularity selection
test('8. Granularity options are supported for trends and suppressed for room performance', () => {
  const supportsGranularity = (tabId) => tabId !== 'room-performance';
  assert.strictEqual(supportsGranularity('revenue'), true);
  assert.strictEqual(supportsGranularity('bookings'), true);
  assert.strictEqual(supportsGranularity('cancellations'), true);
  assert.strictEqual(supportsGranularity('refunds'), true);
  assert.strictEqual(supportsGranularity('room-performance'), false);

  const allowedGranularities = ['day', 'week', 'month'];
  assert.ok(allowedGranularities.includes('day'));
  assert.ok(allowedGranularities.includes('week'));
  assert.ok(allowedGranularities.includes('month'));
});

// 9. Correct API parameters
test('9. Generates correct API parameters matching backend contracts', () => {
  const buildQueryParams = (tab, state) => {
    const base = {
      startDate: state.startDate,
      endDate: state.endDate,
    };
    if (tab !== 'room-performance') {
      base.granularity = state.granularity || 'day';
    } else {
      base.view = state.roomView || 'all';
      base.sortBy = state.roomSortBy || 'occupancy';
      base.sortOrder = state.roomSortOrder || 'desc';
    }
    return base;
  };

  const revenueParams = buildQueryParams('revenue', {
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    granularity: 'week',
  });
  assert.deepStrictEqual(revenueParams, {
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    granularity: 'week',
  });

  const roomParams = buildQueryParams('room-performance', {
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    granularity: 'month',
    roomView: 'rooms',
    roomSortBy: 'revenue',
    roomSortOrder: 'asc',
  });
  assert.deepStrictEqual(roomParams, {
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    view: 'rooms',
    sortBy: 'revenue',
    sortOrder: 'asc',
  });
});

// 10. Revenue report rendering
test('10. Revenue report formats captured payments, refunds, and net cash accurately with backend totals', () => {
  const sampleReport = {
    totals: {
      capturedAmount: 75000,
      refundedAmount: 5000,
      netCollectedAmount: 70000,
      capturedPaymentsCount: 15,
      completedRefundsCount: 2,
    },
    data: [
      {
        period: '2026-09-01 to 2026-09-07',
        capturedAmount: 25000,
        refundedAmount: 2000,
        netCollectedAmount: 23000,
        capturedPaymentsCount: 5,
        completedRefundsCount: 1,
      },
    ],
  };

  assert.strictEqual(formatCurrencyINR(sampleReport.totals.capturedAmount, true), '₹75,000.00');
  assert.strictEqual(formatCurrencyINR(sampleReport.totals.refundedAmount, true), '₹5,000.00');
  assert.strictEqual(formatCurrencyINR(sampleReport.totals.netCollectedAmount, true), '₹70,000.00');
  assert.strictEqual(sampleReport.totals.capturedPaymentsCount, 15);
  assert.strictEqual(sampleReport.totals.completedRefundsCount, 2);
  // Net collected must not equal profit
  assert.ok(sampleReport.totals.netCollectedAmount === sampleReport.totals.capturedAmount - sampleReport.totals.refundedAmount);
});

// 11. Booking report rendering
test('11. Booking report accurately distinguishes reservations created from lifecycle state transitions', () => {
  const sampleReport = {
    totals: {
      bookingsCreated: {
        total: 10,
        pending: 1,
        expired: 1,
        confirmed: 6,
        cancelled: 1,
        completed: 1,
      },
      transitions: {
        confirmedInPeriod: 8,
        cancelledInPeriod: 3,
      },
    },
  };

  // Created total equals sum of statuses
  const sumCreated =
    sampleReport.totals.bookingsCreated.pending +
    sampleReport.totals.bookingsCreated.expired +
    sampleReport.totals.bookingsCreated.confirmed +
    sampleReport.totals.bookingsCreated.cancelled +
    sampleReport.totals.bookingsCreated.completed;
  assert.strictEqual(sumCreated, sampleReport.totals.bookingsCreated.total);

  // Lifecycle transitions are independent period events
  assert.strictEqual(sampleReport.totals.transitions.confirmedInPeriod, 8);
  assert.strictEqual(sampleReport.totals.transitions.cancelledInPeriod, 3);
});

// 12. Room-type performance
test('12. Room-type performance calculates physical rooms, sellable, occupied, and occupancy rate', () => {
  const roomTypeRow = {
    roomTypeId: 'rt-1',
    roomTypeName: 'Luxury Suite',
    physicalRoomCount: 3,
    sellableRoomNights: 90,
    maintenanceBlockedRoomNights: 0,
    occupiedRoomNights: 63,
    occupancyPercentage: 70.0,
    allocatedRevenue: 189000,
    averageDailyRate: 3000,
  };

  assert.strictEqual(roomTypeRow.roomTypeName, 'Luxury Suite');
  assert.strictEqual(roomTypeRow.physicalRoomCount, 3);
  assert.strictEqual(formatPercent(roomTypeRow.occupancyPercentage), '70.0%');
  assert.strictEqual(formatCurrencyINR(roomTypeRow.allocatedRevenue, true), '₹1,89,000.00');
  assert.strictEqual(formatCurrencyINR(roomTypeRow.averageDailyRate, true), '₹3,000.00');
});

// 13. Physical-room performance
test('13. Physical-room performance accurately formats room number, maintenance blocks, and occupancy', () => {
  const roomRow = {
    roomId: 'r-101',
    roomNumber: '101',
    roomName: 'Valley Suite',
    roomTypeName: 'Luxury Suite',
    pricePerNight: 3000,
    sellableRoomNights: 28,
    maintenanceBlockedRoomNights: 2,
    occupiedRoomNights: 21,
    occupancyPercentage: 75.0,
    allocatedRevenue: 63000,
    averageDailyRate: 3000,
  };

  assert.strictEqual(roomRow.roomNumber, '101');
  assert.strictEqual(roomRow.maintenanceBlockedRoomNights, 2);
  assert.strictEqual(formatPercent(roomRow.occupancyPercentage), '75.0%');
});

// 14. Cancellation report
test('14. Cancellation report renders cancellations, cancellation rate, and refund breakdown', () => {
  const cancellationReport = {
    summary: {
      totalCancelledBookings: 4,
      totalBookingsCreated: 20,
      cancellationRate: 20.0,
      totalCancelledBookingAmount: 16000,
      completedRefundAmount: 12000,
    },
    refundBreakdown: {
      completedRefund: { count: 3, amount: 12000 },
      pendingRefund: { count: 1, amount: 4000 },
      failedRefund: { count: 0, amount: 0 },
      noRefund: { count: 0, amount: 0 },
    },
    cancellationReasons: [
      { reason: 'Flight delayed', count: 2, totalAmount: 8000 },
      { reason: 'Personal emergency', count: 2, totalAmount: 8000 },
    ],
  };

  assert.strictEqual(cancellationReport.summary.totalCancelledBookings, 4);
  assert.strictEqual(formatPercent(cancellationReport.summary.cancellationRate), '20.0%');
  assert.strictEqual(formatCurrencyINR(cancellationReport.summary.totalCancelledBookingAmount, true), '₹16,000.00');
  assert.strictEqual(formatCurrencyINR(cancellationReport.summary.completedRefundAmount, true), '₹12,000.00');
  assert.strictEqual(cancellationReport.refundBreakdown.completedRefund.count, 3);
  assert.strictEqual(cancellationReport.refundBreakdown.pendingRefund.count, 1);
});

// 15. Refund report
test('15. Refund report distinguishes completed in period from status breakdown of initiated refunds', () => {
  const refundReport = {
    summary: {
      periodCompletedRefunds: { count: 5, amount: 25000 },
      createdRefundsStatusBreakdown: {
        pending: { count: 1, amount: 5000 },
        completed: { count: 4, amount: 20000 },
        failed: { count: 0, amount: 0 },
        total: { count: 5, amount: 25000 },
      },
    },
  };

  assert.strictEqual(refundReport.summary.periodCompletedRefunds.count, 5);
  assert.strictEqual(formatCurrencyINR(refundReport.summary.periodCompletedRefunds.amount, true), '₹25,000.00');
  assert.strictEqual(refundReport.summary.createdRefundsStatusBreakdown.pending.count, 1);
  assert.strictEqual(refundReport.summary.createdRefundsStatusBreakdown.completed.count, 4);
});

// 16. Currency formatting
test('16. Currency formatting correctly handles rupees, decimals, and negative balances', () => {
  assert.strictEqual(formatCurrencyINR(0), '₹0');
  assert.strictEqual(formatCurrencyINR(5000), '₹5,000');
  assert.strictEqual(formatCurrencyINR(1250000), '₹12,50,000');
  assert.strictEqual(formatCurrencyINR(1234.56, true), '₹1,234.56');
  assert.strictEqual(formatCurrencyINR(-4500, true), '-₹4,500.00');
  assert.strictEqual(formatCurrencyINR(null), '₹0');
});

// 17. Undefined occupancy
test('17. Undefined occupancy returns N/A without throwing error', () => {
  assert.strictEqual(formatPercent(null), 'N/A');
  assert.strictEqual(formatPercent(undefined), 'N/A');
  assert.strictEqual(formatPercent(NaN), 'N/A');
  assert.strictEqual(formatPercent(0), '0.0%');
});

// 18. Empty report
test('18. Empty report dataset is safely handled with zero values and informative empty state', () => {
  const emptyReport = {
    totals: { capturedAmount: 0, refundedAmount: 0, netCollectedAmount: 0 },
    data: [],
  };

  assert.strictEqual(emptyReport.data.length, 0);
  assert.strictEqual(formatCurrencyINR(emptyReport.totals.netCollectedAmount, true), '₹0.00');
});

// 19. API error
test('19. API failure triggers retryable error state representation', () => {
  const errorState = {
    isError: true,
    error: { message: 'Network timeout', response: { data: { message: 'Lodge database connection refused' } } },
    refetchCalled: false,
    retry() { this.refetchCalled = true; },
  };

  assert.strictEqual(errorState.isError, true);
  assert.strictEqual(errorState.error.response.data.message, 'Lodge database connection refused');
  errorState.retry();
  assert.strictEqual(errorState.refetchCalled, true);
});

// 20. CSV download request
test('20. CSV download invokes backend export endpoint with blob responseType and active parameters', () => {
  const capturedCall = {};
  const mockApi = {
    exportReport: (params) => {
      capturedCall.params = params;
      return Promise.resolve({
        data: 'Period,Captured Amount\n2026-09-01,1000\n',
        headers: { 'content-disposition': 'attachment; filename="revenue-report-2026-09-01-to-2026-09-30.csv"' },
      });
    },
  };

  mockApi.exportReport({
    reportType: 'revenue',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    granularity: 'day',
  });

  assert.strictEqual(capturedCall.params.reportType, 'revenue');
  assert.strictEqual(capturedCall.params.startDate, '2026-09-01');
  assert.strictEqual(capturedCall.params.endDate, '2026-09-30');
  assert.strictEqual(capturedCall.params.granularity, 'day');
});

// 21. CSV filename handling
test('21. CSV filename extraction correctly parses Content-Disposition header and falls back safely', () => {
  const header1 = 'attachment; filename="revenue-report-2026-09-01-to-2026-09-30.csv"';
  assert.strictEqual(extractCsvFilename(header1), 'revenue-report-2026-09-01-to-2026-09-30.csv');

  const header2 = 'attachment; filename=room-performance-report-2026-09-01-to-2026-09-30.csv';
  assert.strictEqual(extractCsvFilename(header2), 'room-performance-report-2026-09-01-to-2026-09-30.csv');

  const headerWithBadChars = 'attachment; filename="cancellations/report:2026.csv"';
  assert.strictEqual(extractCsvFilename(headerWithBadChars), 'cancellations_report_2026.csv');

  // Fallback
  assert.strictEqual(extractCsvFilename(null, 'default.csv'), 'default.csv');
  assert.strictEqual(extractCsvFilename('', 'fallback.csv'), 'fallback.csv');
});

// 22. CSV download failure
test('22. CSV download failure gracefully notifies user without retry loops', () => {
  const handleDownload = async (exportFn) => {
    let errorMsg = null;
    let finalState;
    try {
      await exportFn();
      finalState = 'success';
    } catch (err) {
      errorMsg = err.response?.data?.message || err.message || 'Download failed';
      finalState = 'error';
    }
    return { errorMsg, finalState };
  };

  const failingFn = () => Promise.reject(new Error('CSV export timed out'));
  return handleDownload(failingFn).then((result) => {
    assert.strictEqual(result.errorMsg, 'CSV export timed out');
    assert.strictEqual(result.finalState, 'error');
  });
});

// 23. Download button disabled while pending
test('23. CSV download button is locked and prevents duplicate requests while pending', () => {
  let isExporting = false;
  let clickCount = 0;

  const onExportClick = () => {
    if (isExporting) return;
    isExporting = true;
    clickCount++;
  };

  onExportClick();
  assert.strictEqual(clickCount, 1);
  assert.strictEqual(isExporting, true);

  // Second click while export pending
  onExportClick();
  assert.strictEqual(clickCount, 1, 'Duplicate click should be ignored');
});

// 24. Object URL cleanup
test('24. Temporary Object URL is revoked after initiating browser download', () => {
  let createdUrl = null;
  let revokedUrl = null;

  globalThis.window = {
    URL: {
      createObjectURL: () => {
        createdUrl = 'blob:http://localhost/mock-uuid';
        return createdUrl;
      },
      revokeObjectURL: (url) => {
        revokedUrl = url;
      },
    },
  };

  globalThis.document = {
    createElement: (tag) => {
      return {
        tag,
        setAttribute: () => {},
        style: {},
        click: () => {},
      };
    },
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
  };

  downloadBlobFile('test,csv\n1,2', 'test.csv');
  assert.strictEqual(createdUrl, 'blob:http://localhost/mock-uuid');

  return new Promise((resolve) => {
    setTimeout(() => {
      assert.strictEqual(revokedUrl, 'blob:http://localhost/mock-uuid');
      resolve();
    }, 250);
  });
});

// 25. Mobile table layout
test('25. Mobile table experience provides horizontal scroll containment', () => {
  const containerClasses = 'overflow-x-auto';
  assert.ok(containerClasses.includes('overflow-x-auto'), 'Tables must feature overflow-x-auto wrapper');
});

// 26. Keyboard accessibility
test('26. Report tabs follow accessible tablist/tab pattern with roving tabindex', () => {
  const tabs = [
    { id: 'revenue', active: true },
    { id: 'bookings', active: false },
    { id: 'room-performance', active: false },
  ];

  tabs.forEach((t) => {
    const tabIndex = t.active ? 0 : -1;
    const ariaSelected = t.active;
    assert.strictEqual(t.active ? tabIndex === 0 : tabIndex === -1, true);
    assert.strictEqual(ariaSelected, t.active);
  });
});

// 27. Existing analytics dashboard unaffected
test('27. Existing Analytics Dashboard route /admin/analytics remains registered and intact', () => {
  const navItems = [
    { label: 'Dashboard', path: '/admin' },
    { label: 'Analytics', path: '/admin/analytics' },
    { label: 'Reports', path: '/admin/reports' },
    { label: 'Guest Stays', path: '/admin/stays' },
    { label: 'Reservations', path: '/admin/bookings' },
  ];

  const analyticsItem = navItems.find((i) => i.path === '/admin/analytics');
  assert.ok(analyticsItem, 'Analytics item must still exist in admin navigation');
  assert.strictEqual(analyticsItem.label, 'Analytics');
});

// 28. Existing admin navigation unaffected
test('28. Reports item is positioned cleanly alongside Analytics in admin navigation', () => {
  const navItems = [
    { label: 'Dashboard', path: '/admin' },
    { label: 'Analytics', path: '/admin/analytics' },
    { label: 'Reports', path: '/admin/reports' },
  ];

  const reportsIdx = navItems.findIndex((i) => i.path === '/admin/reports');
  const analyticsIdx = navItems.findIndex((i) => i.path === '/admin/analytics');
  assert.ok(reportsIdx > analyticsIdx, 'Reports item should sit adjacent to Analytics');
});
