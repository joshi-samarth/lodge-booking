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
