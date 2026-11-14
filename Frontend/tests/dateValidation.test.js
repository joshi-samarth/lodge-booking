import test from 'node:test';
import assert from 'node:assert';
import {
  isValidCalendarDate,
  calculateNights,
  validateStayDates,
  getTodayDateString,
  getNextDayString,
} from '../src/utils/dateValidation.js';

test('1. Validates strict YYYY-MM-DD calendar dates', () => {
  assert.strictEqual(isValidCalendarDate('2026-11-10'), true);
  assert.strictEqual(isValidCalendarDate('2026-02-29'), false); // 2026 is not a leap year
  assert.strictEqual(isValidCalendarDate('2024-02-29'), true); // 2024 is a leap year
  assert.strictEqual(isValidCalendarDate('invalid-date'), false);
  assert.strictEqual(isValidCalendarDate('2026-13-01'), false);
});

test('2. Calculates stay nights without timezone shift', () => {
  assert.strictEqual(calculateNights('2026-11-10', '2026-11-12'), 2);
  assert.strictEqual(calculateNights('2026-11-10', '2026-11-11'), 1);
  assert.strictEqual(calculateNights('2026-11-10', '2026-11-10'), 0);
  assert.strictEqual(calculateNights('2026-11-12', '2026-11-10'), 0);
});

test('3. Rejects past check-in dates relative to Asia/Kolkata', () => {
  const result = validateStayDates({
    checkIn: '2020-01-01',
    checkOut: '2020-01-05',
    adults: 2,
    children: 0,
  });

  assert.strictEqual(result.isValid, false);
  assert.ok(result.errors.checkIn.includes('past'));
});

test('4. Rejects check-out dates on or before check-in date', () => {
  const today = getTodayDateString('Asia/Kolkata');
  const result = validateStayDates({
    checkIn: today,
    checkOut: today,
    adults: 2,
  });

  assert.strictEqual(result.isValid, false);
  assert.ok(result.errors.checkOut.includes('strictly after'));
});

test('5. Rejects stays longer than 30 nights', () => {
  const checkIn = '2026-11-01';
  const checkOut = '2026-12-05'; // 34 nights
  const result = validateStayDates({ checkIn, checkOut });

  assert.strictEqual(result.isValid, false);
  assert.ok(result.errors.checkOut.includes('Maximum stay duration is 30 nights'));
});

test('6. Validates valid stay parameters', () => {
  // Relative dates: a fixed date goes stale and the "check-in is in the past" rule then fails this test
  const base = new Date(`${getTodayDateString()}T00:00:00.000Z`);
  const inDays = (n) => new Date(base.getTime() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const checkIn = inDays(10);
  const checkOut = inDays(15);
  const result = validateStayDates({ checkIn, checkOut, adults: 2, children: 1 });

  assert.strictEqual(result.isValid, true);
  assert.strictEqual(result.nights, 5);
  assert.deepStrictEqual(result.errors, {});
});

test('7. Correctly calculates getNextDayString', () => {
  assert.strictEqual(getNextDayString('2026-11-10'), '2026-11-11');
  assert.strictEqual(getNextDayString('2026-12-31'), '2027-01-01');
});
