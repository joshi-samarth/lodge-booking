# Admin Analytics & KPI Definitions (Day 5 — Backend B1)

This document formalizes the authoritative data sources, formulas, time dimensions, and business rules governing the Lodge Booking System Admin Analytics APIs.

---

## 1. Time Dimensions & Date Semantics

All analytics queries accept `startDate` and `endDate` in `YYYY-MM-DD` format with the lodge's configured timezone (`Asia/Kolkata`, UTC+05:30).

The system enforces strict separation between three distinct time dimensions:

1. **Transaction Time Dimension (Payments, Refunds)**:
   - Evaluated using actual provider payment capture timestamps (`Payment.capturedAt`) and verified completion timestamps (`Refund.completedAt`).
   - The end date is inclusive: `startDate 00:00:00 IST` to `endDate 23:59:59.999 IST`.
   - UTC equivalent: `startDate - 05:30` to `(endDate + 1 day) - 05:30 - 1ms`.

2. **Creation Time Dimension (Bookings)**:
   - Evaluated using booking record creation timestamps (`Booking.createdAt`).
   - Bounded identically to the transaction window (`startDate 00:00:00 IST` to `endDate 23:59:59.999 IST`).

3. **Stay Date Dimension (Occupancy, Inventory, ADR)**:
   - Evaluated under the standard hospitality `[checkIn, checkOut)` night interval convention.
   - For a query `startDate=2026-10-11&endDate=2026-10-12`, the stay window covers the single night of October 11 (`[2026-10-11, 2026-10-12)`).
   - Each calendar day $d$ represents the night spanning $d$ to $d+1$.

---

## 2. Core KPI Definitions & Authoritative Sources

### 2.1 Total Bookings (`totalBookings`)
- **Definition**: Total number of reservation records created during the selected date range.
- **Authoritative Source**: `Booking.createdAt` $\in [\text{periodStart}, \text{periodEnd}]$.
- **Scope**: Includes all initial booking attempts (pending, confirmed, cancelled, completed).

### 2.2 Confirmed Bookings (`confirmedBookings`)
- **Definition**: Number of bookings successfully confirmed during the selected date range.
- **Authoritative Source**: `Booking.confirmedAt` $\in [\text{periodStart}, \text{periodEnd}]$, with fallback to `NotificationOutbox` (`BOOKING_CONFIRMED`) or `Payment.capturedAt`.
- **Limitation**: Does not silently substitute `Booking.createdAt`. Bookings created in earlier periods but confirmed in the current period are counted; bookings created in the current period but unconfirmed are excluded.

### 2.3 Cancelled Bookings (`cancelledBookings`)
- **Definition**: Number of bookings cancelled during the selected date range.
- **Authoritative Source**: `Booking.cancelledAt` $\in [\text{periodStart}, \text{periodEnd}]$.
- **Scope**: Counts cancellations executed during the window regardless of when the booking was originally created.

### 2.4 Booking Status Breakdown
Provides two orthogonal views:
1. **Current Status of Bookings Created in Period** (mutually exclusive sum = total created):
   - `pending`: Active holds awaiting payment (`status = PENDING` and `expiresAt > now`).
   - `expired`: Unpaid holds whose hold window lapsed (`status = PENDING` and `expiresAt <= now`).
   - `confirmed`: Bookings currently in `CONFIRMED` status.
   - `cancelled`: Bookings currently in `CANCELLED` status.
   - `completed`: Bookings currently in `COMPLETED` status.
2. **State Transitions Occurred in Period**:
   - `confirmedInPeriod`: Count of confirmation events within the period.
   - `cancelledInPeriod`: Count of cancellation events within the period.

### 2.5 Gross Collected Payments (`capturedPaymentsTotal`)
- **Definition**: Total cash received from successfully captured payments during the period.
- **Authoritative Source**: `Payment` records where `status = SUCCESS` and `capturedAt` $\in [\text{periodStart}, \text{periodEnd}]$.
- **Exclusions**:
  - `CREATED` orders (Razorpay order holds where customer has not paid).
  - `PENDING` payments.
  - `FAILED` payments.
- **Precision**: Calculated using integer minor units (paise) to prevent floating-point accumulation errors:
  $$\text{Gross Pares} = \sum \text{round}(\text{amount} \times 100)$$
  $$\text{Gross Total} = \frac{\text{Gross Pares}}{100}$$

### 2.6 Completed Refunds (`completedRefundsTotal`)
- **Definition**: Total verified money refunded back to guests during the period.
- **Authoritative Source**: `Refund` records where `status = SUCCESS` and `completedAt` $\in [\text{periodStart}, \text{periodEnd}]$.
- **Exclusions**: Merely requested or `PENDING` refunds, `FAILED` refunds.
- **Cross-Period Inclusions**: Refunds completed in the current window for bookings or payments originated in prior periods are included.
- **Precision**: Integer minor units (paise) arithmetic.

### 2.7 Net Cash Collected (`netCollectedTotal`)
- **Definition**: Gross captured payments minus completed refunds during the transaction period.
- **Formula**:
  $$\text{Net Collected} = \text{Gross Captured} - \text{Completed Refunds}$$
- **Label**: "Net Collected" (cash basis), not accounting profit or recognized accrued revenue.

### 2.8 Occupied Room-Nights (`occupiedRoomNights`)
- **Definition**: Count of physical room-nights covered by eligible reservations overlapping the stay window.
- **Eligible Statuses**: `CONFIRMED` and `COMPLETED`.
- **Exclusions**: Unpaid `PENDING` holds, `CANCELLED` reservations.
- **Formula for Booking $B$ and Room $R$**:
  $$\text{Overlap Start} = \max(B.\text{checkInDate}, \text{stayStartDate})$$
  $$\text{Overlap End} = \min(B.\text{checkOutDate}, \text{stayEndDate})$$
  $$\text{Nights} = \max(0, (\text{Overlap End} - \text{Overlap Start}) \text{ in days})$$
- **Multi-room handling**: Each physical room in `BookingRoom` is calculated separately. A booking of 2 rooms for 3 nights yields $2 \times 3 = 6$ room-nights.
- **Deduplication**: Physical room-nights are tracked as unique `(roomId, stayNightDate)` pairs to prevent any duplicate counting.

### 2.9 Sellable Room-Nights / Available Inventory (`sellableRoomNights`)
- **Definition**: Total physical room-nights available to be sold within the reporting stay window.
- **Authoritative Source**: Physical `Room` records (`status != INACTIVE`) for the lodge.
- **Maintenance Deductions**: Physical rooms under scheduled maintenance (`RoomBlock`) during night $d$ are deducted.
- **Overlapping Block Deduplication**: If multiple maintenance blocks overlap for a single room, the blocked night is subtracted exactly once.
- **Formula**:
  $$\text{Sellable Room-Nights} = \sum_{r \in \text{Rooms}} \max(0, \text{Total Stay Nights} - \text{Unique Blocked Nights}_r)$$
- **Zero Inventory Handling**: If $\text{Sellable Room-Nights} = 0$, occupancy percentage returns `null` (never divide by zero).

### 2.10 Occupancy Percentage (`occupancyPercentage`)
- **Formula**:
  $$\text{Occupancy \%} = \frac{\text{Occupied Room-Nights}}{\text{Sellable Room-Nights}} \times 100$$
- **Precision**: Rounded to 2 decimal places. Returns `null` if sellable room-nights is 0.

### 2.11 Average Daily Rate (ADR) (`averageDailyRate`)
- **Definition**: Prorated room revenue earned per occupied room-night in the reporting stay window.
- **Defensible Allocation**:
  For each eligible booking, room rates are sourced from `BookingRoom.pricePerNight`. Any booking-level discount is prorated:
  $$\text{Effective Rate} = \text{BookingRoom.pricePerNight} \times \left(1 - \frac{\text{Booking.discountAmount}}{\text{Booking.subtotal}}\right)$$
  $$\text{Allocated Revenue} = \sum (\text{Effective Rate} \times \text{Overlap Nights})$$
  $$\text{ADR} = \frac{\text{Allocated Revenue}}{\text{Occupied Room-Nights}}$$
- **Null Safety**: Returns `null` if `occupiedRoomNights == 0`.

---

## 3. Historical Data Limitations Disclosures
1. **Room Activation**: Historical room status activation/deactivation changes are not logged in an audit table. The inventory denominator reflects physical rooms currently marked active in the inventory.
2. **Legacy Timestamps**: For records created prior to Day 5, payments and bookings without dedicated `capturedAt`/`confirmedAt` fallback to verified outbox events or `createdAt`/`updatedAt` semantics as disclosed in API response metadata.
