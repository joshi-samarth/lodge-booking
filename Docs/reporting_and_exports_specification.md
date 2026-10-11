# Admin Reporting & CSV Exports Specification (Day 5 — Backend B2)

## Base URL
`/admin/analytics`

All endpoints are strictly restricted to authenticated users with role `ADMIN`. Requests from unauthenticated callers return `401 Unauthorized`. Requests from `CUSTOMER` accounts return `403 Forbidden`.

---

## 1. Reporting Endpoints

### 1.1 `GET /admin/analytics/revenue-trends`
Generates a continuous time-series breakdown of captured payments, completed refunds, and net cash collected.

#### Query Parameters
| Parameter | Type | Required | Description | Default / Example |
| :--- | :--- | :--- | :--- | :--- |
| `startDate` | string (YYYY-MM-DD) | Yes | Calendar start date in lodge timezone (`Asia/Kolkata`) | `2026-10-01` |
| `endDate` | string (YYYY-MM-DD) | Yes | Calendar end date in lodge timezone (`Asia/Kolkata`) | `2026-10-31` |
| `granularity` | string | No | Bucketing interval: `'day'`, `'week'`, or `'month'` | `'day'` |
| `lodgeId` | string (cuid) | No | Optional lodge filter | `cmv2...` |
| `roomTypeId`| string (cuid or slug) | No | Optional room type filter | `deluxe-suite` |

**Constraints**:
- `endDate` must be $\ge$ `startDate`.
- Range cannot exceed 366 days.
- Weekly buckets begin on Monday and conclude on Sunday.
- Continuous timeline with zero-revenue periods preserved (no sparse date gaps).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": {
      "startDate": "2026-10-01",
      "endDate": "2026-10-04",
      "timezone": "Asia/Kolkata",
      "granularity": "day"
    },
    "granularity": "day",
    "currency": "INR",
    "filters": {
      "lodgeId": null,
      "lodgeName": null,
      "roomTypeId": null,
      "roomTypeName": null
    },
    "totals": {
      "capturedAmount": 12000.00,
      "refundedAmount": 2000.00,
      "netCollectedAmount": 10000.00,
      "capturedPaymentsCount": 2,
      "completedRefundsCount": 1
    },
    "data": [
      {
        "period": "2026-10-01",
        "startDate": "2026-10-01",
        "endDate": "2026-10-01",
        "label": "2026-10-01",
        "capturedAmount": 0,
        "refundedAmount": 0,
        "netCollectedAmount": 0,
        "capturedPaymentsCount": 0,
        "completedRefundsCount": 0
      },
      {
        "period": "2026-10-02",
        "startDate": "2026-10-02",
        "endDate": "2026-10-02",
        "label": "2026-10-02",
        "capturedAmount": 12000.00,
        "refundedAmount": 2000.00,
        "netCollectedAmount": 10000.00,
        "capturedPaymentsCount": 2,
        "completedRefundsCount": 1
      }
    ],
    "metadata": {
      "definitions": {
        "capturedAmount": "Provider-confirmed captured payment amount (Payment.status = SUCCESS) in integer paise precision.",
        "refundedAmount": "Completed refunds (Refund.status = SUCCESS) in integer paise precision.",
        "netCollectedAmount": "Gross captured payments minus completed refunds for the transaction period (cash basis, not accounting profit)."
      }
    }
  }
}
```

---

### 1.2 `GET /admin/analytics/booking-trends`
Provides continuous time-series trends tracking both reservation creations (by current status) and authoritative status transitions executed in the window.

#### Query Parameters
Same as revenue trends (`startDate`, `endDate`, `granularity`, optional `lodgeId`, `roomTypeId`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": { ... },
    "granularity": "day",
    "totals": {
      "bookingsCreated": {
        "total": 10,
        "pending": 1,
        "expired": 0,
        "confirmed": 7,
        "cancelled": 2,
        "completed": 0
      },
      "transitions": {
        "confirmedInPeriod": 7,
        "cancelledInPeriod": 2
      }
    },
    "data": [
      {
        "period": "2026-10-01",
        "startDate": "2026-10-01",
        "endDate": "2026-10-01",
        "label": "2026-10-01",
        "bookingsCreated": {
          "total": 3,
          "pending": 0,
          "expired": 0,
          "confirmed": 2,
          "cancelled": 1,
          "completed": 0
        },
        "transitions": {
          "confirmedInPeriod": 2,
          "cancelledInPeriod": 1
        }
      }
    ]
  }
}
```

---

### 1.3 `GET /admin/analytics/room-performance`
Delivers inventory occupancy, maintenance deductions, and ADR performance per physical room and per room type across the stay window $[checkIn, checkOut)$.

#### Query Parameters
| Parameter | Type | Required | Description | Default / Example |
| :--- | :--- | :--- | :--- | :--- |
| `startDate` | string (YYYY-MM-DD) | Yes | Stay start date | `2026-10-01` |
| `endDate` | string (YYYY-MM-DD) | Yes | Stay end date | `2026-10-15` |
| `view` | string | No | `'all'`, `'room-types'`, or `'rooms'` | `'all'` |
| `sortBy` | string | No | `'occupancy'`, `'roomNumber'`, `'name'`, or `'revenue'` | `'occupancy'` |
| `sortOrder` | string | No | `'asc'` or `'desc'` | `'desc'` |
| `lodgeId` | string (cuid) | No | Optional lodge filter | `cmv2...` |
| `roomTypeId`| string (cuid or slug) | No | Optional room type filter | `standard-room` |

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": {
      "startDate": "2026-10-01",
      "endDate": "2026-10-15",
      "timezone": "Asia/Kolkata",
      "stayNightsInPeriod": 14
    },
    "currency": "INR",
    "summary": {
      "totalPhysicalRooms": 15,
      "sellableRoomNights": 196,
      "maintenanceBlockedRoomNights": 14,
      "occupiedRoomNights": 140,
      "occupancyPercentage": 71.43,
      "averageDailyRate": 2500.00,
      "totalAllocatedRevenue": 350000.00
    },
    "roomTypes": [
      {
        "roomTypeId": "cmv2...",
        "roomTypeName": "Luxury Suite",
        "slug": "luxury-suite",
        "physicalRoomCount": 5,
        "sellableRoomNights": 70,
        "maintenanceBlockedRoomNights": 0,
        "occupiedRoomNights": 56,
        "occupancyPercentage": 80.00,
        "bookingRoomCount": 28,
        "allocatedRevenue": 168000.00,
        "averageDailyRate": 3000.00
      }
    ],
    "rooms": [
      {
        "roomId": "cmv2...",
        "roomNumber": "101",
        "roomName": "Suite 101",
        "roomTypeId": "cmv2...",
        "roomTypeName": "Luxury Suite",
        "pricePerNight": 3000.00,
        "stayNightsCount": 14,
        "sellableRoomNights": 14,
        "maintenanceBlockedRoomNights": 0,
        "occupiedRoomNights": 12,
        "occupancyPercentage": 85.71,
        "allocatedRevenue": 36000.00,
        "averageDailyRate": 3000.00
      }
    ]
  }
}
```

---

### 1.4 `GET /admin/analytics/cancellation-report`
Provides detailed cancellation trend analysis, cancellation rate (with explicit denominator), recorded cancellation reasons, and associated refund eligibility breakdown.

#### Query Parameters
Same as trend queries (`startDate`, `endDate`, `granularity`, optional `lodgeId`, `roomTypeId`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": { ... },
    "summary": {
      "totalCancelledBookings": 4,
      "totalBookingsCreated": 20,
      "cancellationRate": 20.00,
      "cancellationRateDenominator": "totalBookingsCreated",
      "totalCancelledBookingAmount": 24000.00,
      "completedRefundAmount": 12000.00
    },
    "cancellationReasons": [
      { "reason": "Change of plans", "count": 3, "totalAmount": 18000.00 },
      { "reason": "Not specified", "count": 1, "totalAmount": 6000.00 }
    ],
    "refundBreakdown": {
      "completedRefund": { "count": 2, "amount": 12000.00 },
      "pendingRefund": { "count": 1, "amount": 6000.00 },
      "failedRefund": { "count": 0, "amount": 0.00 },
      "noRefund": { "count": 1, "amount": 6000.00 }
    },
    "data": [ ... ]
  }
}
```

---

### 1.5 `GET /admin/analytics/refund-report`
Analyzes refund requests, current status breakdown (pending, completed, failed), verified period completion events, and reasons.

#### Query Parameters
Same as trend queries (`startDate`, `endDate`, `granularity`, optional `lodgeId`, `roomTypeId`).

#### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": { ... },
    "summary": {
      "periodCompletedRefunds": {
        "count": 5,
        "amount": 15000.00
      },
      "createdRefundsStatusBreakdown": {
        "pending": { "count": 1, "amount": 3000.00 },
        "completed": { "count": 5, "amount": 15000.00 },
        "failed": { "count": 0, "amount": 0.00 },
        "total": { "count": 6, "amount": 18000.00 }
      }
    },
    "refundReasons": [
      { "reason": "Policy 50% refund", "count": 4, "totalAmount": 12000.00 },
      { "reason": "Not specified", "count": 1, "totalAmount": 3000.00 }
    ],
    "data": [ ... ]
  }
}
```

---

### 1.6 `GET /admin/analytics/export`
Exports tabular reports as RFC 4180 compliant CSV files with formula injection neutralization and UTF-8 Byte Order Mark (BOM).

#### Query Parameters
| Parameter | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `reportType` | string | Yes | `'revenue'`, `'bookings'`, `'room-performance'`, `'cancellations'`, or `'refunds'` | `'revenue'` |
| `startDate` | string (YYYY-MM-DD) | Yes | Calendar start date | `2026-10-01` |
| `endDate` | string (YYYY-MM-DD) | Yes | Calendar end date | `2026-10-31` |
| `granularity` | string | No | `'day'`, `'week'`, or `'month'` | `'day'` |
| `lodgeId` | string (cuid) | No | Optional lodge filter | `cmv2...` |
| `roomTypeId`| string (cuid or slug) | No | Optional room type filter | `deluxe-suite` |

#### Response Headers
- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="<reportType>-report-<startDate>-to-<endDate>.csv"`

---

## 2. CSV Formula Injection (DDE) Neutralization Policy

Spreadsheet applications (Microsoft Excel, LibreOffice Calc, Google Sheets) execute dynamic formulas when cells begin with:
- `=` (Formula evaluation)
- `+` (Arithmetic formula trigger)
- `-` (Arithmetic formula trigger)
- `@` (Function caller / formula prefix)
- `\t` (Tab character)
- `\r` (Carriage return)

### Neutralization Implementation
1. If the trimmed string value of any cell begins with `=`, `+`, `-`, `@`, `\t`, or `\r`, it is prefixed with a single quote (`'`).
2. Native numerical values (such as currency amounts and counts) remain unquoted numbers so formulas like `=SUM()` written by spreadsheet operators function normally.
3. Values containing commas, double quotes, or newlines are wrapped in standard RFC 4180 double quotes with inner quotes doubled (`""`).
4. Output commences with the UTF-8 BOM (`\uFEFF`), ensuring Excel renders UTF-8 characters without encoding corruption.

---

## 3. Consistency with Day 5 B1 Metrics

The reporting totals across B2 endpoints strictly match Day 5 B1 KPI calculations:
1. `revenue-trends` sum of captured amounts $\equiv$ `overview.revenue.grossCollectedPayments`.
2. `revenue-trends` sum of completed refunds $\equiv$ `overview.revenue.completedRefunds`.
3. `revenue-trends` sum of net collected $\equiv$ `overview.revenue.netCollected`.
4. `booking-trends` sum of created bookings $\equiv$ `overview.bookings.totalBookings`.
5. `room-performance` physical room totals $\equiv$ `overview.occupancy` fields.
