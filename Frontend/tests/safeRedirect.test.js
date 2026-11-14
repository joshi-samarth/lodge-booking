import test from 'node:test';
import assert from 'node:assert';
import { toSafeInternalPath } from '../src/utils/safeRedirect.js';

test('1. Normal site paths are accepted unchanged', () => {
  assert.strictEqual(toSafeInternalPath('/'), '/');
  assert.strictEqual(toSafeInternalPath('/rooms'), '/rooms');
  assert.strictEqual(toSafeInternalPath('/rooms/abc-123?checkIn=2026-11-10&adults=2#top'), '/rooms/abc-123?checkIn=2026-11-10&adults=2#top');
  assert.strictEqual(toSafeInternalPath('/checkout'), '/checkout');
  assert.strictEqual(toSafeInternalPath('  /my-bookings  '), '/my-bookings');
});

test('2. A router location object (what ProtectedRoute passes) is accepted', () => {
  assert.strictEqual(
    toSafeInternalPath({ pathname: '/profile', search: '?tab=1', hash: '#x' }),
    '/profile?tab=1#x'
  );
  assert.strictEqual(toSafeInternalPath({ pathname: '/admin' }), '/admin');
});

test('3. Absolute URLs to other sites are rejected (the open redirect)', () => {
  assert.strictEqual(toSafeInternalPath('https://evil.example'), null);
  assert.strictEqual(toSafeInternalPath('http://evil.example/login'), null);
  assert.strictEqual(toSafeInternalPath('HTTPS://EVIL.EXAMPLE'), null);
  assert.strictEqual(toSafeInternalPath('javascript:alert(1)'), null);
  assert.strictEqual(toSafeInternalPath('data:text/html,<script>1</script>'), null);
  assert.strictEqual(toSafeInternalPath({ pathname: 'https://evil.example' }), null);
});

test('4. Protocol-relative and backslash tricks are rejected', () => {
  assert.strictEqual(toSafeInternalPath('//evil.example'), null);
  assert.strictEqual(toSafeInternalPath('///evil.example'), null);
  assert.strictEqual(toSafeInternalPath('/\\evil.example'), null);
  assert.strictEqual(toSafeInternalPath('\\\\evil.example'), null);
  assert.strictEqual(toSafeInternalPath('/\\/evil.example'), null);
});

test('5. Tab/newline tricks that a URL parser would turn into "//host" are rejected', () => {
  assert.strictEqual(toSafeInternalPath('/\t/evil.example'), null);
  assert.strictEqual(toSafeInternalPath('/\n/evil.example'), null);
  assert.strictEqual(toSafeInternalPath('/\r/evil.example'), null);
  assert.strictEqual(toSafeInternalPath('/\u0000/evil.example'), null);
});

test('6. Relative or empty values are rejected', () => {
  assert.strictEqual(toSafeInternalPath('rooms'), null);
  assert.strictEqual(toSafeInternalPath('evil.example'), null);
  assert.strictEqual(toSafeInternalPath(''), null);
  assert.strictEqual(toSafeInternalPath('   '), null);
  assert.strictEqual(toSafeInternalPath(null), null);
  assert.strictEqual(toSafeInternalPath(undefined), null);
  assert.strictEqual(toSafeInternalPath(42), null);
  assert.strictEqual(toSafeInternalPath({}), null);
});

test('7. A path that merely CONTAINS a URL in its query string is still a safe local path', () => {
  assert.strictEqual(
    toSafeInternalPath('/login?next=https://evil.example'),
    '/login?next=https://evil.example'
  );
});
