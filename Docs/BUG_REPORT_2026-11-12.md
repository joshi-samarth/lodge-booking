# Bug Report: Lodge Booking (scan of 2026-11-12)

## Status update (same day)
| Item | Status |
|---|---|
| H1 payment-failure ownership/status | **Fixed + tested** |
| H2 payments fail open without Razorpay keys | **Fixed + tested** (startup validation, no mock mode in production, empty-secret signatures rejected) |
| H3 late-payment refund never dispatched | **Fixed + tested** |
| H4 admin-file fixes missing on disk | **Re-applied** (cancellation page, lodge images, lodge create, maintenance) |
| M1 forgot-password crash | **Fixed + tested** |
| M2 refund calculator used UTC | **Fixed + tested** (now IST, same as real cancellations) |
| M3 possible open redirect after login | **Fixed + tested** (`utils/safeRedirect.js`) |
| M4 expired holds stay PENDING | Open (turn on `HOLD_EXPIRATION_WORKER_ENABLED` in production) |
| M5 shared rate-limit counter behind proxy | Open, unverified (check `req.ip` in production) |
| M6 destructive tests can wipe the dev DB | **Fixed**: 16 suites refuse to run unless the database name contains "test"; use `TEST_DATABASE_URL` |
| L1-L6 | **Fixed** |

Found while verifying:
- Concurrent `/payments/verify` + webhook for the same payment could return a 500 (PostgreSQL serialization failure). **Fixed** with a retry in `executeAtomicPaymentConfirmation`.
- Several older tests use fixed dates in November 2026 that are now in the past (b6, b7, b8, b16, b17 phases 2-3, b20). They pass with the clock set to 2026-10-25. **Open**: make their dates relative.
- Invalid (non-UUID) ids return `404 Resource not found` instead of `400` (b2 #16, b15 #12, b12 #3-5 expect other responses). **Open**.

Scope: backend `src/`, frontend `src/`, route authorization, payment/refund logic, auth/session, dependency audit.
Method: ESLint (both apps), reading the risky code paths, a route-authorization audit script, a React Query cache-key audit script, `npm audit`, and live checks against the local backend. Items marked **Verified** were confirmed in the code or by running it. Items marked **Unverified** are likely but were not proven.

Not done: browser/visual testing, the full backend test suite (several tests delete every lodge/room/booking row, so they must not run against a dev database), load testing.

---

## HIGH

### H1. Any logged-in user can flip a captured payment to FAILED, or cancel someone else's pending hold (Verified)
- `Backend/src/modules/payment/payment.controller.js:54`, `payment.service.js:707-745`
- `POST /payments/failure` only needs a login. `recordPaymentFailure` looks up the payment by `providerOrderId` and runs `updateMany(... status: "FAILED")` with **no ownership check and no status guard**.
- Impact: a payment that is already `SUCCESS` can be overwritten to `FAILED` (even by its own owner after paying); anyone who knows an order id can cancel another guest's pending booking. Corrupts payments, refunds and reports.
- Fix: require `payment.booking.userId === req.user.id` (or ADMIN), and only act when `payment.status` is `CREATED`/`PENDING`.

### H2. Payments fail open if Razorpay keys are missing in production (Verified in code)
- `payment.service.js:19-25` (`isDummy()`), `:209-225` (`verifyCheckoutSignature`), `Backend/src/config/index.js:167-194` (`validateConfig`)
- Missing keys switch the server to mock orders without any error, and `validateConfig` does not require the Razorpay keys in production. With an empty secret, `crypto.createHmac("sha256", "")` still works, so anyone can compute a valid "payment signature" and confirm a booking for free.
- Fix: in production, require `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (fail on startup), make `isDummy()` return false when `NODE_ENV=production`, and make `verifyCheckoutSignature` return false when the secret is empty.

### H3. Automatic refund for late payments never runs (Verified: ESLint `no-undef` + code)
- `payment.service.js:448` does `return await prisma.$transaction(...)`, so lines `672-701` can never execute. They also reference an undefined `confirmationResult`.
- Impact: when a guest pays after the hold expired (or rooms are gone), the money is captured, the booking is not confirmed, a Refund row is created as PENDING, and the message says "Automatic refund queued", but Razorpay is never called. It stays stuck until an admin processes it by hand.
- Fix: `const confirmationResult = await prisma.$transaction(...)`.

### H4. Several earlier fixes are missing from the code on disk (Verified)
These were applied and working earlier in the session, but are no longer in the files:
| File | Missing |
|---|---|
| `Frontend/src/pages/admin/AdminCancellationRulesPage.jsx` | own cache key (rules empty until refresh) and the "Edit" button on the automatic row |
| `Frontend/src/pages/admin/AdminLodgeImagesPage.jsx` | own cache key; gallery limit is back to 5 (backend allows 8) |
| `Frontend/src/pages/admin/AdminLodgeCreatePage.jsx` | `MAX_PHOTOS` is 5 again |
| `Frontend/src/pages/admin/AdminMaintenancePage.jsx` | own cache key |

Effect right now: the cancellation policy page can show "no rules" until a refresh, and lodge photos are capped at 5 in the admin screens while the backend accepts 8. Cause is most likely a file restore or sync overwrite outside the session.

---

## MEDIUM

### M1. Forgot-password crashes when the email provider fails (Verified)
- `Backend/src/modules/auth/auth.service.js:702`: `emailSent = false;` but `emailSent` is never declared in that method (ESLint `no-undef`). In strict mode this throws a ReferenceError inside the `catch`.
- Impact: when sending the reset email fails, the endpoint returns 500 instead of the generic response, which also reveals that the account exists.
- Fix: delete the line, or declare `let emailSent = true;` like the other two methods.

### M2. Admin "Refund calculator" disagrees with real refunds by 5.5 hours (Verified in code)
- `Backend/src/modules/cancellationRule/cancellationRule.service.js:179-187` builds check-in time as UTC (`...:00.000Z`); the real cancellation path, `booking.service.js:151`, uses IST (`+05:30`).
- Impact: the preview can show a different refund tier than the guest actually gets.
- Fix: build the check-in time with `+05:30` in the preview too (reuse the helper at `booking.service.js:139-151`).

### M3. Possible open redirect after login (Unverified)
- `Frontend/src/components/routes/GuestRoute.jsx` and `src/pages/auth/LoginPage.jsx:63-100` navigate to `?from=` / `?redirect=` / session value without checking it is a local path. React Router 7 supports absolute URLs, so `/login?from=https://evil.example` may redirect off-site.
- Fix: accept only values that start with a single `/` and not `//`.

### M4. Expired holds stay `PENDING` (Verified, by design in dev)
- `HOLD_EXPIRATION_WORKER_ENABLED=false` in `.env`: availability ignores expired holds, but bookings are listed as PENDING indefinitely. This is what made the request loop run forever (now guarded in the UI). Turn the worker on in production.

### M5. Rate limiting may share one counter across all users in production (Unverified)
- `app.js` uses `trust proxy 1`, but Vercel rewrites to Render add an extra hop. If the backend sees the proxy's address, `authLimiter` (15 logins / 15 min) would be shared by everyone. Check `req.ip` in production.

### M6. Test suite can wipe the development database (Verified)
- `Backend/tests/phase1_improvements.test.js` and several others call `deleteMany()` on every table with no guard. `npm run test:all`-style runs against the dev database will destroy local data. Add a guard that refuses to run unless the database name contains `test`.

---

## LOW

| # | Item | Where |
|---|---|---|
| L1 | ESLint **errors** (React): setState inside an effect (cascading renders) | `AdminProfilePage.jsx:74`, `ProfilePage.jsx:81` |
| L2 | ESLint error: `createdLodge` assigned but never used | `AdminLodgeCreatePage.jsx:214` |
| L3 | `useMemo` missing dependency `saveSelectedRooms` | `context/BookingContext.jsx:152` |
| L4 | 37 unused imports/variables across the frontend; 10 backend warnings | various |
| L5 | Hard-coded fallback payment id `"pay_mock_123"` used in refund calls | `payment.service.js:675, 1060` |
| L6 | Raw webhook `signature` header written to logs on failure | `payment.service.js:766` |
| L7 | Seed script creates admin `AdminPassword123!`; do not run seed in production | `prisma/seed.js:58` |
| L8 | A real database password is in a commented line of `Backend/.env`; rotate it and remove the line | `Backend/.env` |

## Dependencies (`npm audit --omit=dev`)
- Backend: 1 high (`follow-redirects`).
- Frontend: 3 high (includes `zod` memory exhaustion on oversized collections, and `vite`).
- Both show "fix available via `npm audit fix`".

---

## Suggested fix order
1. H1, H3, M1 (small, safe code changes with clear fixes)
2. H2 (startup validation for payment keys)
3. H4 (re-apply the four admin files)
4. M2, M3, M6
5. `npm audit fix`, then the lint cleanups
