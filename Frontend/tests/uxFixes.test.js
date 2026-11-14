import test from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

// Source-level regression checks (the frontend has no component test runner)
const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('About page: gallery has no thumbnail rail and Location comes after the cancellation policy', () => {
  const page = read('pages/public/LodgeDetailsPage.jsx');
  assert.match(page, /showThumbs=\{false\}/);
  assert.equal((page.match(/id="location"/g) || []).length, 1);
  assert.ok(page.indexOf('Cancellation Policy Tiers') < page.indexOf('id="location"'));
  assert.ok(page.indexOf('Available Physical Accommodations') < page.indexOf('id="location"'));
});

test('PhotoShowcase: thumbnails are optional and rotation uses a single cleaned-up timer', () => {
  const src = read('components/image/PhotoShowcase.jsx');
  assert.match(src, /showThumbs = true/);
  assert.match(src, /canRotate && showThumbs/);
  assert.match(src, /clearTimeout\(timer\)/);
  assert.match(src, /prefers-reduced-motion/);
});

test('Navbar: stored drawer location is reset when the route changes', () => {
  const src = read('components/navigation/PublicNavbar.jsx');
  assert.match(src, /seenLocationKey !== locationKey/);
  assert.match(src, /setDrawerOpenAt\(null\)/);
});

test('Checkout: new failures scroll the error banner into view and focus it', () => {
  const src = read('pages/public/CheckoutPage.jsx');
  assert.match(src, /errorRef\.current/);
  assert.match(src, /scrollIntoView\(\{ behavior: reduce \? 'auto' : 'smooth'/);
  assert.match(src, /scroll-mt-24/);
  // every failure path reports through reportError (only dismissing/clearing uses setErrorMessage directly)
  const direct = src.match(/setErrorMessage\((?!'')/g) || [];
  assert.equal(direct.length, 1); // the one inside reportError
});

test('Checkout: a leftover hold is only resumed when it matches the selected rooms and dates', async () => {
  const { holdMatchesSelection } = await import('../src/utils/bookingFlow.js');
  const hold = {
    checkInDate: '2026-11-20',
    checkOutDate: '2026-11-22',
    bookingRooms: [{ roomId: 'a' }, { roomId: 'b' }],
  };
  assert.equal(holdMatchesSelection(hold, ['b', 'a'], '2026-11-20', '2026-11-22'), true);
  assert.equal(holdMatchesSelection(hold, ['a'], '2026-11-20', '2026-11-22'), false);
  assert.equal(holdMatchesSelection(hold, ['a', 'c'], '2026-11-20', '2026-11-22'), false);
  assert.equal(holdMatchesSelection(hold, ['a', 'b'], '2026-11-21', '2026-11-22'), false);
  assert.equal(holdMatchesSelection(hold, [], '2026-11-20', '2026-11-22'), false);
});

test('Checkout: pay is ignored briefly after the step changes, back returns to details, taken rooms are released', () => {
  const src = read('pages/public/CheckoutPage.jsx');
  assert.match(src, /if \(!hold \|\| !payArmed\) return;/);
  assert.match(src, /Back to details/);
  assert.match(src, /popstate/);
  assert.match(src, /removeRoomSelection\(id\)/);
});

test('Messages scroll themselves into view (Alert, field errors, checkout empty state)', () => {
  assert.match(read('components/ui/Alert.jsx'), /scrollIntoView/);
  assert.match(read('components/ui/FieldError.jsx'), /data-field-error/);
  for (const f of ['Input', 'Select', 'Textarea']) assert.match(read(`components/ui/${f}.jsx`), /<FieldError/);
  assert.match(read('pages/public/CheckoutPage.jsx'), /emptyStateRef\.current\?\.scrollIntoView/);
});
