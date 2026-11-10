import test from 'node:test';
import assert from 'node:assert';
import {
  getRoomCapacity,
  summarizeCapacity,
  estimateTotal,
  formatGuests,
  isHoldLive,
  validateGuestDetails,
} from '../src/utils/bookingFlow.js';

test('getRoomCapacity prefers maxOccupancy and falls back to adults + children', () => {
  assert.strictEqual(getRoomCapacity({ maxOccupancy: 3 }), 3);
  assert.strictEqual(getRoomCapacity({ maxAdults: 2, maxChildren: 1 }), 3);
  assert.strictEqual(getRoomCapacity({}), 0);
});

test('summarizeCapacity reports shortfall across multiple rooms', () => {
  const rooms = [{ maxOccupancy: 2 }, { maxOccupancy: 2 }];
  const ok = summarizeCapacity(rooms, 3, 1);
  assert.strictEqual(ok.capacity, 4);
  assert.strictEqual(ok.isEnough, true);
  const short = summarizeCapacity(rooms, 4, 1);
  assert.strictEqual(short.shortBy, 1);
  assert.strictEqual(short.isEnough, false);
  assert.strictEqual(summarizeCapacity([], 2, 0).isEnough, false);
});

test('estimateTotal multiplies nightly rate by nights and treats bad nights as 1', () => {
  const rooms = [{ pricePerNight: 1000 }, { pricePerNight: '500' }];
  assert.strictEqual(estimateTotal(rooms, 3), 4500);
  assert.strictEqual(estimateTotal(rooms, 0), 1500);
});

test('formatGuests pluralises correctly', () => {
  assert.strictEqual(formatGuests(1, 0), '1 adult');
  assert.strictEqual(formatGuests(2, 1), '2 adults, 1 child');
  assert.strictEqual(formatGuests(2, 3), '2 adults, 3 children');
});

test('isHoldLive only trusts PENDING holds that have not expired', () => {
  const now = Date.now();
  const future = new Date(now + 60_000).toISOString();
  const past = new Date(now - 60_000).toISOString();
  assert.strictEqual(isHoldLive({ status: 'PENDING', expiresAt: future }, now), true);
  assert.strictEqual(isHoldLive({ status: 'PENDING', expiresAt: past }, now), false);
  assert.strictEqual(isHoldLive({ status: 'CONFIRMED', expiresAt: future }, now), false);
  assert.strictEqual(isHoldLive(null, now), false);
});

test('validateGuestDetails enforces name, email and phone rules', () => {
  const good = validateGuestDetails({
    contactName: 'Asha Rao',
    contactEmail: 'asha@example.com',
    countryCode: '+91',
    contactPhone: '9876543210',
  });
  assert.deepStrictEqual(good, {});

  const bad = validateGuestDetails({
    contactName: ' ',
    contactEmail: 'nope',
    countryCode: '+91',
    contactPhone: '12345',
  });
  assert.ok(bad.name && bad.email && bad.phone);

  const intl = validateGuestDetails({
    contactName: 'A',
    contactEmail: 'a@b.co',
    countryCode: '+44',
    contactPhone: '7911123456',
  });
  assert.deepStrictEqual(intl, {});
});

import { getBlockStatus } from '../src/utils/maintenanceStatus.js';

test('getBlockStatus classifies maintenance windows; end date is the bookable check-out day', () => {
  const block = { startDate: '2026-11-10T00:00:00.000Z', endDate: '2026-11-12T00:00:00.000Z' };
  assert.strictEqual(getBlockStatus(block, '2026-11-09').key, 'upcoming');
  assert.strictEqual(getBlockStatus(block, '2026-11-10').key, 'active');
  assert.strictEqual(getBlockStatus(block, '2026-11-11').key, 'active');
  assert.strictEqual(getBlockStatus(block, '2026-11-12').key, 'past');
});
