# Admin Analytics API Specification (Day 5 — Backend B1)

## Base URL
`/admin/analytics`

All endpoints are strictly restricted to authenticated users with role `ADMIN`. Requests from unauthenticated callers return `401 Unauthorized`. Requests from `CUSTOMER` accounts return `403 Forbidden`.

---

## 1. Endpoints

### 1.1 `GET /admin/analytics/overview`
Returns comprehensive operational KPIs, financial totals, room-night occupancy, inventory counts, and average daily rate for the requested date window.

#### Query Parameters
| Parameter | Type | Required | Description | Example |
| :--- | :--- | :--- | :--- | :--- |
| `startDate` | string (YYYY-MM-DD) | Yes | Calendar start date in lodge timezone (`Asia/Kolkata`) | `2026-10-01` |
| `endDate` | string (YYYY-MM-DD) | Yes | Calendar end date in lodge timezone (`Asia/Kolkata`) | `2026-10-31` |
| `lodgeId` | string (cuid) | No | Optional lodge filter | `cmv2m...` |
| `roomTypeId`| string (cuid or slug) | No | Optional room type filter | `deluxe-suite` |

**Constraints**:
- `endDate` must be $\ge$ `startDate` (cannot be in the past relative to start date).
- The difference between `endDate` and `startDate` cannot exceed 366 days.

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": {
      "startDate": "2026-10-01",
      "endDate": "2026-10-31",
      "timezone": "Asia/Kolkata",
      "stayNightsInPeriod": 30,
      "transactionWindow": {
        "start": "2026-09-30T18:30:00.000Z",
        "end": "2026-10-31T18:29:59.999Z"
      }
    },
    "filters": {
      "lodgeId": null,
      "lodgeName": null,
      "roomTypeId": null,
      "roomTypeName": null
    },
    "currency": "INR",
    "bookings": {
      "totalBookings": 24,
      "confirmedBookings": 20,
      "cancelledBookings": 3,
      "conversionRate": 83.33,
      "statusBreakdown": {
        "currentStatusOfCreated": {
          "pending": 1,
          "expired": 0,
          "confirmed": 18,
          "cancelled": 3,
          "completed": 2
        },
        "periodEvents": {
          "confirmedInPeriod": 20,
          "cancelledInPeriod": 3
        }
      }
    },
    "revenue": {
      "grossCollectedPayments": 78000.00,
      "capturedPaymentTotal": 78000.00,
      "capturedPaymentsTotal": 78000.00,
      "completedRefunds": 4500.00,
      "completedRefundTotal": 4500.00,
      "completedRefundsTotal": 4500.00,
      "netCollected": 73500.00,
      "netCollectedTotal": 73500.00,
      "capturedPaymentsCount": 20,
      "completedRefundsCount": 2
    },
    "occupancy": {
      "occupiedRoomNights": 68,
      "sellableRoomNights": 450,
      "occupancyPercentage": 15.11,
      "maintenanceBlockedRoomNights": 12,
      "totalPhysicalRooms": 15
    },
    "kpi": {
      "averageDailyRate": 2147.06,
      "adr": 2147.06
    },
    "metadata": {
      "definitions": {
        "totalBookings": "Number of booking records created during the reporting period.",
        "confirmedBookings": "Number of bookings successfully confirmed during the reporting period.",
        "cancelledBookings": "Number of bookings cancelled during the reporting period.",
        "grossCollectedPayments": "Sum of successfully captured payments (Payment.status = SUCCESS) in minor unit paise precision.",
        "completedRefunds": "Sum of verified completed refunds (Refund.status = SUCCESS) in minor unit paise precision.",
        "netCollected": "Gross captured payments minus completed refunds for the transaction period.",
        "occupiedRoomNights": "Physical room-nights covered by eligible reservations (CONFIRMED, COMPLETED) overlapping stay window.",
        "sellableRoomNights": "Total available physical room-nights minus deduplicated scheduled maintenance blocks.",
        "occupancyPercentage": "Occupied room-nights divided by sellable room-nights multiplied by 100 (null when sellable room-nights = 0).",
        "averageDailyRate": "Prorated room revenue allocated to occupied room-nights divided by occupied room-nights (null when 0 occupied nights)."
      },
      "limitations": [
        "Room activation history is not logged; sellable inventory denominator reflects current active room state.",
        "Net collected reflects cash movement within the window, not recognized accrual accounting revenue."
      ]
    }
  }
}
```

---

### 1.2 `GET /admin/analytics/booking-status`
Returns dedicated booking conversion and status breakdown.

#### Query Parameters
Same as overview (`startDate`, `endDate`, optional `lodgeId`, `roomTypeId`).

#### Successful Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "period": { ... },
    "filters": { ... },
    "totalBookings": 24,
    "conversionRate": 83.33,
    "statusBreakdown": {
      "currentStatusOfCreated": {
        "pending": 1,
        "expired": 0,
        "confirmed": 18,
        "cancelled": 3,
        "completed": 2
      },
      "periodEvents": {
        "confirmedInPeriod": 20,
        "cancelledInPeriod": 3
      }
    }
  }
}
```

---

## 2. Calculation Rules & Edge Case Handling

1. **Transaction Time Dimension**:
   - Filtered strictly on payment capture timestamps (`Payment.capturedAt`) and refund completion timestamps (`Refund.completedAt`).
   - Sourced exclusively from `status = SUCCESS` rows.
   - Calculated using integer minor units (paise: `amount * 100`) to eliminate JavaScript binary floating-point inaccuracies.
2. **Stay Date Night Interval Convention**:
   - Sourced under standard `[checkIn, checkOut)` interval semantics.
   - Overlap with reporting period `[startDate, endDate)` is clipped.
   - Physical room-nights are tracked as unique `(roomId, stayNightDate)` tuples, completely eliminating duplicate counting across multi-room bookings or overlapping holds.
3. **Sellable Room Inventory**:
   - Accounts for physical rooms not marked `INACTIVE`.
   - Deduplicates overlapping `RoomBlock` maintenance periods per physical room.
   - If sellable room-nights = 0 (e.g. 0-day range or all rooms blocked), `occupancyPercentage` returns `null` rather than dividing by zero.
4. **Average Daily Rate (ADR)**:
   - Sourced from `BookingRoom.pricePerNight`.
   - Prorates discounts proportionally across rooms:
     $$\text{Effective Rate} = \text{pricePerNight} \times \left(1 - \frac{\text{discountAmount}}{\text{subtotal}}\right)$$
   - Allocates revenue only for occupied nights falling within the report window.
   - If `occupiedRoomNights == 0`, ADR returns `null`.
5. **Authorization & RBAC**:
   - Protected via `authenticate` and `authorizeRoles("ADMIN")`.
   - Rejects unauthenticated callers (`401`) and customer roles (`403`).
