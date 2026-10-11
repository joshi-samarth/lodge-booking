import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import {
  parseAnalyticsDates,
  generateTimeBuckets,
  getBucketKeyForDate,
} from "./analytics.schema.js";
import { generateCsv } from "./analytics.csv.js";

export class AnalyticsService {
  /**
   * Resolves optional lodge and roomType filters and verifies their existence.
   */
  async resolveFilters(lodgeId, roomTypeId) {
    let resolvedLodge = null;
    let resolvedRoomType = null;

    if (lodgeId) {
      resolvedLodge = await prisma.lodge.findUnique({
        where: { id: lodgeId },
      });
      if (!resolvedLodge) {
        throw new AppError("Lodge not found", 404);
      }
    }

    if (roomTypeId) {
      resolvedRoomType = await prisma.roomType.findFirst({
        where: {
          OR: [{ id: roomTypeId }, { slug: roomTypeId }],
          ...(lodgeId ? { lodgeId } : {}),
        },
      });
      if (!resolvedRoomType) {
        throw new AppError("Room type not found", 404);
      }
    }

    return {
      resolvedLodge,
      resolvedRoomType,
      resolvedRoomTypeId: resolvedRoomType ? resolvedRoomType.id : undefined,
    };
  }

  /**
   * Helper to construct Prisma bookingScope where clause based on lodgeId and roomTypeId.
   */
  getBookingScopeWhere(lodgeId, resolvedRoomTypeId) {
    const bookingRoomFilter = {
      ...(lodgeId ? { room: { lodgeId } } : {}),
      ...(resolvedRoomTypeId ? { room: { roomTypeId: resolvedRoomTypeId } } : {}),
    };

    const hasRoomFilter = Boolean(lodgeId || resolvedRoomTypeId);
    const bookingScopeWhere = hasRoomFilter
      ? { bookingRooms: { some: bookingRoomFilter } }
      : {};

    return { hasRoomFilter, bookingScopeWhere };
  }

  /**
   * GET /admin/analytics/overview
   * Calculates comprehensive KPIs across bookings, revenue, occupancy, and inventory.
   */
  async getOverview(queryParams) {
    const { startDate, endDate, lodgeId, roomTypeId } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      stayStartDate,
      stayEndDate,
      stayNightsCount,
      transactionStart,
      transactionEnd,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const { hasRoomFilter, bookingScopeWhere } = this.getBookingScopeWhere(
      lodgeId,
      resolvedRoomTypeId
    );

    // -------------------------------------------------------------
    // 1. BOOKINGS CREATED & STATUS BREAKDOWN
    // -------------------------------------------------------------
    const createdBookings = await prisma.booking.findMany({
      where: {
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    const now = new Date();
    let pendingCount = 0;
    let expiredCount = 0;
    let confirmedCount = 0;
    let cancelledCount = 0;
    let completedCount = 0;

    for (const b of createdBookings) {
      if (b.status === "PENDING") {
        if (b.expiresAt && now > b.expiresAt) {
          expiredCount++;
        } else {
          pendingCount++;
        }
      } else if (b.status === "CONFIRMED") {
        confirmedCount++;
      } else if (b.status === "CANCELLED") {
        cancelledCount++;
      } else if (b.status === "COMPLETED") {
        completedCount++;
      }
    }

    const totalBookings = createdBookings.length;

    // -------------------------------------------------------------
    // 2. STATE TRANSITIONS OCCURRED IN REPORTING PERIOD
    // -------------------------------------------------------------
    const cancelledInPeriod = await prisma.booking.count({
      where: {
        cancelledAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
    });

    const confirmedBookingsRecords = await prisma.booking.findMany({
      where: {
        ...bookingScopeWhere,
        OR: [
          {
            confirmedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            status: { in: ["CONFIRMED", "COMPLETED"] },
            confirmedAt: null,
            payments: {
              some: {
                status: "SUCCESS",
                OR: [
                  { capturedAt: { gte: transactionStart, lte: transactionEnd } },
                  { capturedAt: null, createdAt: { gte: transactionStart, lte: transactionEnd } },
                ],
              },
            },
          },
        ],
      },
      select: { id: true },
    });

    const confirmedOutboxEvents = await prisma.notificationOutbox.findMany({
      where: {
        eventType: "BOOKING_CONFIRMED",
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
      },
      select: { aggregateId: true },
    });

    const confirmedBookingIdSet = new Set(confirmedBookingsRecords.map((b) => b.id));
    for (const ob of confirmedOutboxEvents) {
      if (ob.aggregateId) {
        if (!hasRoomFilter) {
          confirmedBookingIdSet.add(ob.aggregateId);
        }
      }
    }

    const confirmedBookings = confirmedBookingIdSet.size;

    // -------------------------------------------------------------
    // 3. REVENUE & REFUNDS CALCULATIONS (INTEGER PAISE PRECISION)
    // -------------------------------------------------------------
    const successfulPayments = await prisma.payment.findMany({
      where: {
        status: "SUCCESS",
        ...(hasRoomFilter ? { booking: bookingScopeWhere } : {}),
        OR: [
          {
            capturedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            capturedAt: null,
            createdAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        providerPaymentId: true,
      },
    });

    let grossCapturedPaise = 0;
    const seenPaymentIds = new Set();
    for (const p of successfulPayments) {
      if (!seenPaymentIds.has(p.id)) {
        seenPaymentIds.add(p.id);
        grossCapturedPaise += Math.round(Number(p.amount) * 100);
      }
    }
    const capturedPaymentsTotal = grossCapturedPaise / 100;
    const capturedPaymentsCount = seenPaymentIds.size;

    const successfulRefunds = await prisma.refund.findMany({
      where: {
        status: "SUCCESS",
        ...(hasRoomFilter ? { payment: { booking: bookingScopeWhere } } : {}),
        OR: [
          {
            completedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            completedAt: null,
            createdAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        providerRefundId: true,
      },
    });

    let completedRefundsPaise = 0;
    const seenRefundIds = new Set();
    for (const r of successfulRefunds) {
      if (!seenRefundIds.has(r.id)) {
        seenRefundIds.add(r.id);
        completedRefundsPaise += Math.round(Number(r.amount) * 100);
      }
    }
    const completedRefundsTotal = completedRefundsPaise / 100;
    const completedRefundsCount = seenRefundIds.size;

    const netCollectedPaise = grossCapturedPaise - completedRefundsPaise;
    const netCollectedTotal = netCollectedPaise / 100;

    // -------------------------------------------------------------
    // 4. PHYSICAL ROOM INVENTORY & OCCUPANCY CALCULATIONS
    // -------------------------------------------------------------
    const roomWhere = {
      status: { not: "INACTIVE" },
      ...(lodgeId ? { lodgeId } : {}),
      ...(resolvedRoomTypeId ? { roomTypeId: resolvedRoomTypeId } : {}),
    };

    const physicalRooms = await prisma.room.findMany({
      where: roomWhere,
      select: {
        id: true,
        roomNumber: true,
        pricePerNight: true,
        status: true,
      },
    });

    const totalPhysicalRooms = physicalRooms.length;
    const roomIds = physicalRooms.map((r) => r.id);

    let sellableRoomNights = 0;
    let maintenanceBlockedRoomNights = 0;
    let occupiedRoomNights = 0;
    let occupancyPercentage = null;
    let averageDailyRate = null;

    if (totalPhysicalRooms > 0 && stayNightsCount > 0) {
      const blocks = await prisma.roomBlock.findMany({
        where: {
          roomId: { in: roomIds },
          startDate: { lt: stayEndDate },
          endDate: { gt: stayStartDate },
        },
        select: {
          roomId: true,
          startDate: true,
          endDate: true,
        },
      });

      const roomBlockedDatesMap = new Map();
      for (const b of blocks) {
        if (!roomBlockedDatesMap.has(b.roomId)) {
          roomBlockedDatesMap.set(b.roomId, new Set());
        }
        const set = roomBlockedDatesMap.get(b.roomId);
        const bStart = b.startDate > stayStartDate ? b.startDate : stayStartDate;
        const bEnd = b.endDate < stayEndDate ? b.endDate : stayEndDate;

        const bCur = new Date(bStart);
        while (bCur < bEnd) {
          set.add(bCur.toISOString().split("T")[0]);
          bCur.setUTCDate(bCur.getUTCDate() + 1);
        }
      }

      for (const room of physicalRooms) {
        const blockedSet = roomBlockedDatesMap.get(room.id);
        const blockedCount = blockedSet ? blockedSet.size : 0;
        maintenanceBlockedRoomNights += blockedCount;
        const sellableForRoom = Math.max(0, stayNightsCount - blockedCount);
        sellableRoomNights += sellableForRoom;
      }

      const eligibleBookings = await prisma.booking.findMany({
        where: {
          status: { in: ["CONFIRMED", "COMPLETED"] },
          checkInDate: { lt: stayEndDate },
          checkOutDate: { gt: stayStartDate },
          bookingRooms: {
            some: { roomId: { in: roomIds } },
          },
        },
        include: {
          bookingRooms: {
            where: { roomId: { in: roomIds } },
          },
        },
      });

      const occupiedRoomNightSet = new Set();
      let totalAllocatedRoomRevenuePaise = 0;

      for (const booking of eligibleBookings) {
        const bStart = booking.checkInDate > stayStartDate ? booking.checkInDate : stayStartDate;
        const bEnd = booking.checkOutDate < stayEndDate ? booking.checkOutDate : stayEndDate;

        if (bEnd > bStart) {
          const subtotalNum = Number(booking.subtotal);
          const totalNum = Number(booking.totalAmount);
          const discountRatio = subtotalNum > 0 ? totalNum / subtotalNum : 1;

          for (const br of booking.bookingRooms) {
            const nCur = new Date(bStart);
            while (nCur < bEnd) {
              const nightStr = nCur.toISOString().split("T")[0];
              const key = `${br.roomId}:${nightStr}`;

              if (!occupiedRoomNightSet.has(key)) {
                occupiedRoomNightSet.add(key);
                const roomNightPrice = Number(br.pricePerNight) * discountRatio;
                totalAllocatedRoomRevenuePaise += Math.round(roomNightPrice * 100);
              }
              nCur.setUTCDate(nCur.getUTCDate() + 1);
            }
          }
        }
      }

      occupiedRoomNights = occupiedRoomNightSet.size;

      if (sellableRoomNights > 0) {
        occupancyPercentage = Number(
          ((occupiedRoomNights / sellableRoomNights) * 100).toFixed(2)
        );
      }

      if (occupiedRoomNights > 0) {
        averageDailyRate = Number(
          (totalAllocatedRoomRevenuePaise / 100 / occupiedRoomNights).toFixed(2)
        );
      }
    }

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        stayNightsInPeriod: stayNightsCount,
        transactionWindow: {
          start: transactionStart.toISOString(),
          end: transactionEnd.toISOString(),
        },
      },
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
      },
      currency: "INR",
      bookings: {
        totalBookings,
        confirmedBookings,
        cancelledBookings: cancelledInPeriod,
        conversionRate: totalBookings > 0
          ? Number(((confirmedBookings / totalBookings) * 100).toFixed(2))
          : 0,
        statusBreakdown: {
          currentStatusOfCreated: {
            pending: pendingCount,
            expired: expiredCount,
            confirmed: confirmedCount,
            cancelled: cancelledCount,
            completed: completedCount,
          },
          periodEvents: {
            confirmedInPeriod: confirmedBookings,
            cancelledInPeriod,
          },
        },
      },
      revenue: {
        grossCollectedPayments: capturedPaymentsTotal,
        capturedPaymentTotal: capturedPaymentsTotal,
        capturedPaymentsTotal: capturedPaymentsTotal,
        completedRefunds: completedRefundsTotal,
        completedRefundTotal: completedRefundsTotal,
        completedRefundsTotal: completedRefundsTotal,
        netCollected: netCollectedTotal,
        netCollectedTotal: netCollectedTotal,
        capturedPaymentsCount,
        completedRefundsCount,
      },
      occupancy: {
        occupiedRoomNights,
        sellableRoomNights,
        occupancyPercentage,
        maintenanceBlockedRoomNights,
        totalPhysicalRooms,
      },
      kpi: {
        averageDailyRate,
        adr: averageDailyRate,
      },
      metadata: {
        definitions: {
          totalBookings: "Number of booking records created during the reporting period.",
          confirmedBookings: "Number of bookings successfully confirmed during the reporting period.",
          cancelledBookings: "Number of bookings cancelled during the reporting period.",
          grossCollectedPayments: "Sum of successfully captured payments (Payment.status = SUCCESS) in minor unit paise precision.",
          completedRefunds: "Sum of verified completed refunds (Refund.status = SUCCESS) in minor unit paise precision.",
          netCollected: "Gross captured payments minus completed refunds for the transaction period.",
          occupiedRoomNights: "Physical room-nights covered by eligible reservations (CONFIRMED, COMPLETED) overlapping stay window.",
          sellableRoomNights: "Total available physical room-nights minus deduplicated scheduled maintenance blocks.",
          occupancyPercentage: "Occupied room-nights divided by sellable room-nights multiplied by 100 (null when sellable room-nights = 0).",
          averageDailyRate: "Prorated room revenue allocated to occupied room-nights divided by occupied room-nights (null when 0 occupied nights).",
        },
        limitations: [
          "Room activation history is not logged; sellable inventory denominator reflects current active room state.",
          "Net collected reflects cash movement within the window, not recognized accrual accounting revenue.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/booking-status
   * Standalone breakdown of current statuses and period state transitions.
   */
  async getBookingStatusBreakdown(queryParams) {
    const overview = await this.getOverview(queryParams);
    return {
      period: overview.period,
      filters: overview.filters,
      totalBookings: overview.bookings.totalBookings,
      conversionRate: overview.bookings.conversionRate,
      statusBreakdown: overview.bookings.statusBreakdown,
    };
  }

  /**
   * GET /admin/analytics/revenue-trends
   * Time series grouping captured payments and completed refunds.
   * Granularity: day | week | month
   */
  async getRevenueTrends(queryParams) {
    const { startDate, endDate, granularity = "day", lodgeId, roomTypeId } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      transactionStart,
      transactionEnd,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const { hasRoomFilter, bookingScopeWhere } = this.getBookingScopeWhere(
      lodgeId,
      resolvedRoomTypeId
    );

    // Generate continuous buckets
    const timeBuckets = generateTimeBuckets(startDateStr, endDateStr, granularity);
    const bucketMap = new Map();

    for (const b of timeBuckets) {
      bucketMap.set(b.key, {
        period: b.period,
        startDate: b.startDate,
        endDate: b.endDate,
        label: b.label,
        capturedPaise: 0,
        refundedPaise: 0,
        capturedPaymentsCount: 0,
        completedRefundsCount: 0,
      });
    }

    // Query captured payments in window
    const successfulPayments = await prisma.payment.findMany({
      where: {
        status: "SUCCESS",
        ...(hasRoomFilter ? { booking: bookingScopeWhere } : {}),
        OR: [
          {
            capturedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            capturedAt: null,
            createdAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        capturedAt: true,
        createdAt: true,
      },
    });

    const seenPaymentIds = new Set();
    let totalCapturedPaise = 0;

    for (const p of successfulPayments) {
      if (!seenPaymentIds.has(p.id)) {
        seenPaymentIds.add(p.id);
        const pDate = p.capturedAt || p.createdAt;
        const key = getBucketKeyForDate(pDate, granularity);
        const bucket = bucketMap.get(key);
        const amtPaise = Math.round(Number(p.amount) * 100);

        totalCapturedPaise += amtPaise;
        if (bucket) {
          bucket.capturedPaise += amtPaise;
          bucket.capturedPaymentsCount += 1;
        }
      }
    }

    // Query completed refunds in window
    const successfulRefunds = await prisma.refund.findMany({
      where: {
        status: "SUCCESS",
        ...(hasRoomFilter ? { payment: { booking: bookingScopeWhere } } : {}),
        OR: [
          {
            completedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            completedAt: null,
            createdAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        completedAt: true,
        createdAt: true,
      },
    });

    const seenRefundIds = new Set();
    let totalRefundedPaise = 0;

    for (const r of successfulRefunds) {
      if (!seenRefundIds.has(r.id)) {
        seenRefundIds.add(r.id);
        const rDate = r.completedAt || r.createdAt;
        const key = getBucketKeyForDate(rDate, granularity);
        const bucket = bucketMap.get(key);
        const amtPaise = Math.round(Number(r.amount) * 100);

        totalRefundedPaise += amtPaise;
        if (bucket) {
          bucket.refundedPaise += amtPaise;
          bucket.completedRefundsCount += 1;
        }
      }
    }

    const dataSeries = timeBuckets.map((b) => {
      const bucket = bucketMap.get(b.key);
      const capturedAmount = bucket.capturedPaise / 100;
      const refundedAmount = bucket.refundedPaise / 100;
      const netCollectedAmount = (bucket.capturedPaise - bucket.refundedPaise) / 100;

      return {
        period: bucket.period,
        startDate: bucket.startDate,
        endDate: bucket.endDate,
        label: bucket.label,
        capturedAmount,
        refundedAmount,
        netCollectedAmount,
        capturedPaymentsCount: bucket.capturedPaymentsCount,
        completedRefundsCount: bucket.completedRefundsCount,
      };
    });

    const totalCaptured = totalCapturedPaise / 100;
    const totalRefunded = totalRefundedPaise / 100;
    const totalNet = (totalCapturedPaise - totalRefundedPaise) / 100;

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        granularity,
      },
      granularity,
      currency: "INR",
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
      },
      totals: {
        capturedAmount: totalCaptured,
        refundedAmount: totalRefunded,
        netCollectedAmount: totalNet,
        capturedPaymentsCount: seenPaymentIds.size,
        completedRefundsCount: seenRefundIds.size,
      },
      data: dataSeries,
      metadata: {
        definitions: {
          period: "Time interval grouping (day, week, or month).",
          capturedAmount: "Provider-confirmed captured payment amount (Payment.status = SUCCESS) in integer paise precision.",
          refundedAmount: "Completed refunds (Refund.status = SUCCESS) in integer paise precision.",
          netCollectedAmount: "Gross captured payments minus completed refunds for the transaction period (cash basis, not accounting profit).",
        },
        limitations: [
          "Payments and refunds grouped by actual provider execution timestamps in Asia/Kolkata timezone.",
          "Weekly buckets begin on Monday and conclude on Sunday.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/booking-trends
   * Time series analysis of bookings created and state transitions.
   * Granularity: day | week | month
   */
  async getBookingTrends(queryParams) {
    const { startDate, endDate, granularity = "day", lodgeId, roomTypeId } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      transactionStart,
      transactionEnd,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const { hasRoomFilter, bookingScopeWhere } = this.getBookingScopeWhere(
      lodgeId,
      resolvedRoomTypeId
    );

    const timeBuckets = generateTimeBuckets(startDateStr, endDateStr, granularity);
    const bucketMap = new Map();

    for (const b of timeBuckets) {
      bucketMap.set(b.key, {
        period: b.period,
        startDate: b.startDate,
        endDate: b.endDate,
        label: b.label,
        bookingsCreated: {
          total: 0,
          pending: 0,
          expired: 0,
          confirmed: 0,
          cancelled: 0,
          completed: 0,
        },
        transitions: {
          confirmedInPeriod: 0,
          cancelledInPeriod: 0,
        },
      });
    }

    // 1. Bookings created in period
    const createdBookings = await prisma.booking.findMany({
      where: {
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    const now = new Date();
    const totalsCreated = {
      total: createdBookings.length,
      pending: 0,
      expired: 0,
      confirmed: 0,
      cancelled: 0,
      completed: 0,
    };

    for (const b of createdBookings) {
      const key = getBucketKeyForDate(b.createdAt, granularity);
      const bucket = bucketMap.get(key);

      let statusCategory = b.status;
      if (b.status === "PENDING") {
        if (b.expiresAt && now > b.expiresAt) {
          statusCategory = "expired";
        } else {
          statusCategory = "pending";
        }
      } else if (b.status === "CONFIRMED") {
        statusCategory = "confirmed";
      } else if (b.status === "CANCELLED") {
        statusCategory = "cancelled";
      } else if (b.status === "COMPLETED") {
        statusCategory = "completed";
      }

      totalsCreated[statusCategory] += 1;

      if (bucket) {
        bucket.bookingsCreated.total += 1;
        bucket.bookingsCreated[statusCategory] += 1;
      }
    }

    // 2. State transitions in period
    // A. Cancellations executed in period
    const cancelledRecords = await prisma.booking.findMany({
      where: {
        cancelledAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
      select: {
        id: true,
        cancelledAt: true,
      },
    });

    for (const c of cancelledRecords) {
      if (c.cancelledAt) {
        const key = getBucketKeyForDate(c.cancelledAt, granularity);
        const bucket = bucketMap.get(key);
        if (bucket) {
          bucket.transitions.cancelledInPeriod += 1;
        }
      }
    }

    // B. Confirmations executed in period (via confirmedAt or fallback payment capture / outbox)
    const confirmedRecords = await prisma.booking.findMany({
      where: {
        ...bookingScopeWhere,
        OR: [
          {
            confirmedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            status: { in: ["CONFIRMED", "COMPLETED"] },
            confirmedAt: null,
            payments: {
              some: {
                status: "SUCCESS",
                OR: [
                  { capturedAt: { gte: transactionStart, lte: transactionEnd } },
                  { capturedAt: null, createdAt: { gte: transactionStart, lte: transactionEnd } },
                ],
              },
            },
          },
        ],
      },
      select: {
        id: true,
        confirmedAt: true,
        payments: {
          where: { status: "SUCCESS" },
          select: { capturedAt: true, createdAt: true },
          take: 1,
        },
      },
    });

    const confirmedOutboxEvents = await prisma.notificationOutbox.findMany({
      where: {
        eventType: "BOOKING_CONFIRMED",
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
      },
      select: { aggregateId: true, createdAt: true },
    });

    const countedConfirmedBookingIds = new Set();

    for (const b of confirmedRecords) {
      countedConfirmedBookingIds.add(b.id);
      let dateForConfirmation = b.confirmedAt;
      if (!dateForConfirmation && b.payments && b.payments[0]) {
        dateForConfirmation = b.payments[0].capturedAt || b.payments[0].createdAt;
      }
      if (dateForConfirmation) {
        const key = getBucketKeyForDate(dateForConfirmation, granularity);
        const bucket = bucketMap.get(key);
        if (bucket) {
          bucket.transitions.confirmedInPeriod += 1;
        }
      }
    }

    for (const ob of confirmedOutboxEvents) {
      if (ob.aggregateId && !countedConfirmedBookingIds.has(ob.aggregateId)) {
        if (!hasRoomFilter) {
          countedConfirmedBookingIds.add(ob.aggregateId);
          const key = getBucketKeyForDate(ob.createdAt, granularity);
          const bucket = bucketMap.get(key);
          if (bucket) {
            bucket.transitions.confirmedInPeriod += 1;
          }
        }
      }
    }

    const dataSeries = timeBuckets.map((b) => bucketMap.get(b.key));

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        granularity,
      },
      granularity,
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
      },
      totals: {
        bookingsCreated: totalsCreated,
        transitions: {
          confirmedInPeriod: countedConfirmedBookingIds.size,
          cancelledInPeriod: cancelledRecords.length,
        },
      },
      data: dataSeries,
      metadata: {
        definitions: {
          bookingsCreated: "Bookings created during the period grouped by their current status.",
          transitions: "Actual confirmation and cancellation events executed during the period.",
        },
        limitations: [
          "State transition timestamps reflect confirmedAt / cancelledAt records.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/room-performance
   * Detailed breakdown per physical room and per room type across the stay window.
   */
  async getRoomPerformance(queryParams) {
    const {
      startDate,
      endDate,
      lodgeId,
      roomTypeId,
      view = "all",
      sortBy = "occupancy",
      sortOrder = "desc",
    } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      stayStartDate,
      stayEndDate,
      stayNightsCount,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const roomWhere = {
      status: { not: "INACTIVE" },
      ...(lodgeId ? { lodgeId } : {}),
      ...(resolvedRoomTypeId ? { roomTypeId: resolvedRoomTypeId } : {}),
    };

    // Load physical rooms with roomType relation
    const physicalRooms = await prisma.room.findMany({
      where: roomWhere,
      include: {
        roomType: true,
      },
      orderBy: { roomNumber: "asc" },
    });

    const roomIds = physicalRooms.map((r) => r.id);

    // Fetch scheduled maintenance blocks overlapping stay window
    const blocks = await prisma.roomBlock.findMany({
      where: {
        roomId: { in: roomIds },
        startDate: { lt: stayEndDate },
        endDate: { gt: stayStartDate },
      },
      select: {
        roomId: true,
        startDate: true,
        endDate: true,
      },
    });

    // Map unique maintenance-blocked night dates per room
    const roomBlockedDatesMap = new Map();
    for (const b of blocks) {
      if (!roomBlockedDatesMap.has(b.roomId)) {
        roomBlockedDatesMap.set(b.roomId, new Set());
      }
      const set = roomBlockedDatesMap.get(b.roomId);
      const bStart = b.startDate > stayStartDate ? b.startDate : stayStartDate;
      const bEnd = b.endDate < stayEndDate ? b.endDate : stayEndDate;

      const bCur = new Date(bStart);
      while (bCur < bEnd) {
        set.add(bCur.toISOString().split("T")[0]);
        bCur.setUTCDate(bCur.getUTCDate() + 1);
      }
    }

    // Fetch eligible bookings overlapping stay window
    const eligibleBookings = await prisma.booking.findMany({
      where: {
        status: { in: ["CONFIRMED", "COMPLETED"] },
        checkInDate: { lt: stayEndDate },
        checkOutDate: { gt: stayStartDate },
        bookingRooms: {
          some: { roomId: { in: roomIds } },
        },
      },
      include: {
        bookingRooms: {
          where: { roomId: { in: roomIds } },
        },
      },
    });

    // Track occupied dates and prorated revenue per physical room
    const roomOccupiedNightMap = new Map(); // roomId -> Set of night strings
    const roomAllocatedRevenuePaiseMap = new Map(); // roomId -> paise
    const roomBookingCountMap = new Map(); // roomId -> count

    for (const rId of roomIds) {
      roomOccupiedNightMap.set(rId, new Set());
      roomAllocatedRevenuePaiseMap.set(rId, 0);
      roomBookingCountMap.set(rId, 0);
    }

    for (const booking of eligibleBookings) {
      const bStart = booking.checkInDate > stayStartDate ? booking.checkInDate : stayStartDate;
      const bEnd = booking.checkOutDate < stayEndDate ? booking.checkOutDate : stayEndDate;

      if (bEnd > bStart) {
        const subtotalNum = Number(booking.subtotal);
        const totalNum = Number(booking.totalAmount);
        const discountRatio = subtotalNum > 0 ? totalNum / subtotalNum : 1;

        for (const br of booking.bookingRooms) {
          if (!roomOccupiedNightMap.has(br.roomId)) continue;

          roomBookingCountMap.set(br.roomId, roomBookingCountMap.get(br.roomId) + 1);
          const occupiedSet = roomOccupiedNightMap.get(br.roomId);

          const nCur = new Date(bStart);
          while (nCur < bEnd) {
            const nightStr = nCur.toISOString().split("T")[0];
            if (!occupiedSet.has(nightStr)) {
              occupiedSet.add(nightStr);
              const roomNightPrice = Number(br.pricePerNight) * discountRatio;
              const curPaise = roomAllocatedRevenuePaiseMap.get(br.roomId) || 0;
              roomAllocatedRevenuePaiseMap.set(
                br.roomId,
                curPaise + Math.round(roomNightPrice * 100)
              );
            }
            nCur.setUTCDate(nCur.getUTCDate() + 1);
          }
        }
      }
    }

    // Process physical rooms performance
    const roomPerformanceList = physicalRooms.map((r) => {
      const blockedDates = roomBlockedDatesMap.get(r.id);
      const maintenanceBlockedRoomNights = blockedDates ? blockedDates.size : 0;
      const sellableRoomNights = Math.max(0, stayNightsCount - maintenanceBlockedRoomNights);

      const occupiedDates = roomOccupiedNightMap.get(r.id);
      const occupiedRoomNights = occupiedDates ? occupiedDates.size : 0;

      const occupancyPercentage =
        sellableRoomNights > 0
          ? Number(((occupiedRoomNights / sellableRoomNights) * 100).toFixed(2))
          : null;

      const revenuePaise = roomAllocatedRevenuePaiseMap.get(r.id) || 0;
      const allocatedRevenue = revenuePaise / 100;

      const averageDailyRate =
        occupiedRoomNights > 0
          ? Number((allocatedRevenue / occupiedRoomNights).toFixed(2))
          : null;

      return {
        roomId: r.id,
        roomNumber: r.roomNumber,
        roomName: r.name,
        roomTypeId: r.roomTypeId,
        roomTypeName: r.roomType.name,
        pricePerNight: Number(r.pricePerNight),
        stayNightsCount,
        sellableRoomNights,
        maintenanceBlockedRoomNights,
        occupiedRoomNights,
        occupancyPercentage,
        allocatedRevenue,
        averageDailyRate,
      };
    });

    // Sorting physical rooms
    roomPerformanceList.sort((a, b) => {
      let comparison = 0;
      if (sortBy === "occupancy") {
        const occA = a.occupancyPercentage ?? -1;
        const occB = b.occupancyPercentage ?? -1;
        comparison = occA - occB;
      } else if (sortBy === "roomNumber") {
        comparison = a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
      } else if (sortBy === "name") {
        comparison = a.roomName.localeCompare(b.roomName);
      } else if (sortBy === "revenue") {
        comparison = a.allocatedRevenue - b.allocatedRevenue;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });

    // Aggregate by Room Type
    const roomTypeMap = new Map();
    for (const r of physicalRooms) {
      if (!roomTypeMap.has(r.roomTypeId)) {
        roomTypeMap.set(r.roomTypeId, {
          roomTypeId: r.roomTypeId,
          roomTypeName: r.roomType.name,
          slug: r.roomType.slug,
          physicalRoomCount: 0,
          sellableRoomNights: 0,
          maintenanceBlockedRoomNights: 0,
          occupiedRoomNights: 0,
          bookingRoomCount: 0,
          revenuePaise: 0,
        });
      }

      const rtData = roomTypeMap.get(r.roomTypeId);
      rtData.physicalRoomCount += 1;

      const blockedDates = roomBlockedDatesMap.get(r.id);
      const blockedCount = blockedDates ? blockedDates.size : 0;
      rtData.maintenanceBlockedRoomNights += blockedCount;
      rtData.sellableRoomNights += Math.max(0, stayNightsCount - blockedCount);

      const occupiedDates = roomOccupiedNightMap.get(r.id);
      const occupiedCount = occupiedDates ? occupiedDates.size : 0;
      rtData.occupiedRoomNights += occupiedCount;
      rtData.bookingRoomCount += roomBookingCountMap.get(r.id) || 0;
      rtData.revenuePaise += roomAllocatedRevenuePaiseMap.get(r.id) || 0;
    }

    const roomTypePerformanceList = Array.from(roomTypeMap.values()).map((rt) => {
      const occupancyPercentage =
        rt.sellableRoomNights > 0
          ? Number(((rt.occupiedRoomNights / rt.sellableRoomNights) * 100).toFixed(2))
          : null;

      const allocatedRevenue = rt.revenuePaise / 100;
      const averageDailyRate =
        rt.occupiedRoomNights > 0
          ? Number((allocatedRevenue / rt.occupiedRoomNights).toFixed(2))
          : null;

      return {
        roomTypeId: rt.roomTypeId,
        roomTypeName: rt.roomTypeName,
        slug: rt.slug,
        physicalRoomCount: rt.physicalRoomCount,
        sellableRoomNights: rt.sellableRoomNights,
        maintenanceBlockedRoomNights: rt.maintenanceBlockedRoomNights,
        occupiedRoomNights: rt.occupiedRoomNights,
        occupancyPercentage,
        bookingRoomCount: rt.bookingRoomCount,
        allocatedRevenue,
        averageDailyRate,
      };
    });

    // Summary totals across entire lodge scope
    let totalPhysicalRooms = physicalRooms.length;
    let totalSellableRoomNights = 0;
    let totalMaintenanceBlockedRoomNights = 0;
    let totalOccupiedRoomNights = 0;
    let totalAllocatedRevenuePaise = 0;

    for (const r of roomPerformanceList) {
      totalSellableRoomNights += r.sellableRoomNights;
      totalMaintenanceBlockedRoomNights += r.maintenanceBlockedRoomNights;
      totalOccupiedRoomNights += r.occupiedRoomNights;
      totalAllocatedRevenuePaise += Math.round(r.allocatedRevenue * 100);
    }

    const totalAllocatedRevenue = totalAllocatedRevenuePaise / 100;
    const overallOccupancyPercentage =
      totalSellableRoomNights > 0
        ? Number(((totalOccupiedRoomNights / totalSellableRoomNights) * 100).toFixed(2))
        : null;

    const overallAverageDailyRate =
      totalOccupiedRoomNights > 0
        ? Number((totalAllocatedRevenue / totalOccupiedRoomNights).toFixed(2))
        : null;

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        stayNightsInPeriod: stayNightsCount,
      },
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
        view,
        sortBy,
        sortOrder,
      },
      currency: "INR",
      summary: {
        totalPhysicalRooms,
        sellableRoomNights: totalSellableRoomNights,
        maintenanceBlockedRoomNights: totalMaintenanceBlockedRoomNights,
        occupiedRoomNights: totalOccupiedRoomNights,
        occupancyPercentage: overallOccupancyPercentage,
        averageDailyRate: overallAverageDailyRate,
        totalAllocatedRevenue,
      },
      roomTypes: view === "rooms" ? undefined : roomTypePerformanceList,
      rooms: view === "room-types" ? undefined : roomPerformanceList,
      metadata: {
        definitions: {
          sellableRoomNights: "Total room-nights available minus deduplicated maintenance blocks in the stay window.",
          occupiedRoomNights: "Room-nights covered by confirmed/completed bookings in the stay window.",
          occupancyPercentage: "Occupied room-nights divided by sellable room-nights multiplied by 100.",
          allocatedRevenue: "Prorated room revenue attributable to stay nights falling inside the window.",
          averageDailyRate: "Allocated revenue divided by occupied room-nights.",
        },
        limitations: [
          "Room inventory is evaluated from active physical rooms. Historical room deactivations are not retroactively reconstructed.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/cancellation-report
   * Comprehensive cancellation trend analysis and refund breakdown.
   */
  async getCancellationReport(queryParams) {
    const { startDate, endDate, granularity = "day", lodgeId, roomTypeId } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      transactionStart,
      transactionEnd,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const { bookingScopeWhere } = this.getBookingScopeWhere(
      lodgeId,
      resolvedRoomTypeId
    );

    const timeBuckets = generateTimeBuckets(startDateStr, endDateStr, granularity);
    const bucketMap = new Map();

    for (const b of timeBuckets) {
      bucketMap.set(b.key, {
        period: b.period,
        startDate: b.startDate,
        endDate: b.endDate,
        label: b.label,
        cancelledCount: 0,
        cancelledTotalAmount: 0,
        refundedAmount: 0,
      });
    }

    // Cancelled bookings within transaction window
    const cancelledBookings = await prisma.booking.findMany({
      where: {
        cancelledAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
      select: {
        id: true,
        bookingNumber: true,
        totalAmount: true,
        cancelledAt: true,
        cancellationReason: true,
        createdAt: true,
        payments: {
          select: {
            id: true,
            status: true,
            amount: true,
            refunds: {
              select: {
                id: true,
                status: true,
                amount: true,
                completedAt: true,
              },
            },
          },
        },
      },
    });

    // Query total bookings created in window to calculate cancellation rate
    const totalBookingsCreated = await prisma.booking.count({
      where: {
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...bookingScopeWhere,
      },
    });

    const reasonsMap = new Map();
    const refundBreakdown = {
      completedRefund: { count: 0, amount: 0 },
      pendingRefund: { count: 0, amount: 0 },
      failedRefund: { count: 0, amount: 0 },
      noRefund: { count: 0, amount: 0 },
    };

    let totalCancelledAmountPaise = 0;
    let totalCompletedRefundPaise = 0;

    for (const b of cancelledBookings) {
      const bAmtPaise = Math.round(Number(b.totalAmount) * 100);
      totalCancelledAmountPaise += bAmtPaise;

      // Track reasons
      const reasonText = (b.cancellationReason && b.cancellationReason.trim()) || "Not specified";
      if (!reasonsMap.has(reasonText)) {
        reasonsMap.set(reasonText, { count: 0, amountPaise: 0 });
      }
      const rEntry = reasonsMap.get(reasonText);
      rEntry.count += 1;
      rEntry.amountPaise += bAmtPaise;

      // Track refund status for this cancellation
      let hasCompletedRefund = false;
      let hasPendingRefund = false;
      let hasFailedRefund = false;
      let bRefundPaise = 0;

      for (const p of b.payments) {
        for (const ref of p.refunds) {
          const refPaise = Math.round(Number(ref.amount) * 100);
          if (ref.status === "SUCCESS") {
            hasCompletedRefund = true;
            bRefundPaise += refPaise;
          } else if (ref.status === "PENDING") {
            hasPendingRefund = true;
          } else if (ref.status === "FAILED") {
            hasFailedRefund = true;
          }
        }
      }

      totalCompletedRefundPaise += bRefundPaise;

      if (hasCompletedRefund) {
        refundBreakdown.completedRefund.count += 1;
        refundBreakdown.completedRefund.amount += bRefundPaise / 100;
      } else if (hasPendingRefund) {
        refundBreakdown.pendingRefund.count += 1;
        refundBreakdown.pendingRefund.amount += bAmtPaise / 100;
      } else if (hasFailedRefund) {
        refundBreakdown.failedRefund.count += 1;
        refundBreakdown.failedRefund.amount += bAmtPaise / 100;
      } else {
        refundBreakdown.noRefund.count += 1;
        refundBreakdown.noRefund.amount += bAmtPaise / 100;
      }

      // Group into time bucket
      if (b.cancelledAt) {
        const key = getBucketKeyForDate(b.cancelledAt, granularity);
        const bucket = bucketMap.get(key);
        if (bucket) {
          bucket.cancelledCount += 1;
          bucket.cancelledTotalAmount += bAmtPaise / 100;
          bucket.refundedAmount += bRefundPaise / 100;
        }
      }
    }

    const cancellationReasons = Array.from(reasonsMap.entries()).map(([reason, val]) => ({
      reason,
      count: val.count,
      totalAmount: val.amountPaise / 100,
    }));

    const totalCancelledBookings = cancelledBookings.length;
    const cancellationRate =
      totalBookingsCreated > 0
        ? Number(((totalCancelledBookings / totalBookingsCreated) * 100).toFixed(2))
        : 0;

    const dataSeries = timeBuckets.map((b) => bucketMap.get(b.key));

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        granularity,
      },
      granularity,
      currency: "INR",
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
      },
      summary: {
        totalCancelledBookings,
        totalBookingsCreated,
        cancellationRate,
        cancellationRateDenominator: "totalBookingsCreated",
        totalCancelledBookingAmount: totalCancelledAmountPaise / 100,
        completedRefundAmount: totalCompletedRefundPaise / 100,
      },
      cancellationReasons,
      refundBreakdown,
      data: dataSeries,
      metadata: {
        definitions: {
          totalCancelledBookings: "Number of reservations with cancelledAt falling within the reporting window.",
          cancellationRate: "Total cancelled bookings divided by total bookings created in the window multiplied by 100.",
          cancellationRateDenominator: "totalBookingsCreated",
        },
        limitations: [
          "Cancellations are evaluated using authoritative Booking.cancelledAt timestamps.",
          "Cancelled amount reflects full reservation total; refunded amount reflects verified completed refunds.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/refund-report
   * Authoritative refund trends and status breakdown.
   */
  async getRefundReport(queryParams) {
    const { startDate, endDate, granularity = "day", lodgeId, roomTypeId } = queryParams;

    const {
      startDateStr,
      endDateStr,
      timeZone,
      transactionStart,
      transactionEnd,
    } = parseAnalyticsDates(startDate, endDate);

    const { resolvedLodge, resolvedRoomType, resolvedRoomTypeId } =
      await this.resolveFilters(lodgeId, roomTypeId);

    const { hasRoomFilter, bookingScopeWhere } = this.getBookingScopeWhere(
      lodgeId,
      resolvedRoomTypeId
    );

    const timeBuckets = generateTimeBuckets(startDateStr, endDateStr, granularity);
    const bucketMap = new Map();

    for (const b of timeBuckets) {
      bucketMap.set(b.key, {
        period: b.period,
        startDate: b.startDate,
        endDate: b.endDate,
        label: b.label,
        completedRefundsCount: 0,
        completedRefundsAmount: 0,
      });
    }

    // 1. Refunds created in period: current status breakdown
    const createdRefunds = await prisma.refund.findMany({
      where: {
        createdAt: {
          gte: transactionStart,
          lte: transactionEnd,
        },
        ...(hasRoomFilter ? { payment: { booking: bookingScopeWhere } } : {}),
      },
      select: {
        id: true,
        amount: true,
        status: true,
        reason: true,
      },
    });

    const statusBreakdown = {
      pending: { count: 0, amount: 0 },
      completed: { count: 0, amount: 0 },
      failed: { count: 0, amount: 0 },
      total: { count: createdRefunds.length, amount: 0 },
    };

    let createdTotalPaise = 0;
    for (const r of createdRefunds) {
      const amtPaise = Math.round(Number(r.amount) * 100);
      createdTotalPaise += amtPaise;

      if (r.status === "PENDING") {
        statusBreakdown.pending.count += 1;
        statusBreakdown.pending.amount += amtPaise / 100;
      } else if (r.status === "SUCCESS") {
        statusBreakdown.completed.count += 1;
        statusBreakdown.completed.amount += amtPaise / 100;
      } else if (r.status === "FAILED") {
        statusBreakdown.failed.count += 1;
        statusBreakdown.failed.amount += amtPaise / 100;
      }
    }
    statusBreakdown.total.amount = createdTotalPaise / 100;

    // 2. Authoritative refunds completed in window (completedAt or fallback createdAt)
    const completedRefunds = await prisma.refund.findMany({
      where: {
        status: "SUCCESS",
        ...(hasRoomFilter ? { payment: { booking: bookingScopeWhere } } : {}),
        OR: [
          {
            completedAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
          {
            completedAt: null,
            createdAt: {
              gte: transactionStart,
              lte: transactionEnd,
            },
          },
        ],
      },
      select: {
        id: true,
        amount: true,
        completedAt: true,
        createdAt: true,
        reason: true,
      },
    });

    const reasonsMap = new Map();
    let totalCompletedPaise = 0;

    for (const r of completedRefunds) {
      const amtPaise = Math.round(Number(r.amount) * 100);
      totalCompletedPaise += amtPaise;

      const reasonText = (r.reason && r.reason.trim()) || "Not specified";
      if (!reasonsMap.has(reasonText)) {
        reasonsMap.set(reasonText, { count: 0, amountPaise: 0 });
      }
      const re = reasonsMap.get(reasonText);
      re.count += 1;
      re.amountPaise += amtPaise;

      const rDate = r.completedAt || r.createdAt;
      const key = getBucketKeyForDate(rDate, granularity);
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.completedRefundsCount += 1;
        bucket.completedRefundsAmount += amtPaise / 100;
      }
    }

    const refundReasons = Array.from(reasonsMap.entries()).map(([reason, val]) => ({
      reason,
      count: val.count,
      totalAmount: val.amountPaise / 100,
    }));

    const dataSeries = timeBuckets.map((b) => bucketMap.get(b.key));

    return {
      period: {
        startDate: startDateStr,
        endDate: endDateStr,
        timezone: timeZone,
        granularity,
      },
      granularity,
      currency: "INR",
      filters: {
        lodgeId: lodgeId || null,
        lodgeName: resolvedLodge ? resolvedLodge.name : null,
        roomTypeId: roomTypeId || null,
        roomTypeName: resolvedRoomType ? resolvedRoomType.name : null,
      },
      summary: {
        periodCompletedRefunds: {
          count: completedRefunds.length,
          amount: totalCompletedPaise / 100,
        },
        createdRefundsStatusBreakdown: statusBreakdown,
      },
      refundReasons,
      data: dataSeries,
      metadata: {
        definitions: {
          periodCompletedRefunds: "Completed refunds (Refund.status = SUCCESS) executing in the window, regardless of original reservation date.",
          createdRefundsStatusBreakdown: "Current status of refund records created during this window.",
        },
        limitations: [
          "Processing / PENDING refunds are not counted as completed cash outflows.",
          "Sensitive provider credentials and payloads are strictly omitted from reports.",
        ],
      },
    };
  }

  /**
   * GET /admin/analytics/export
   * Exports reporting datasets as RFC 4180 compliant CSV files with formula injection protection.
   */
  async exportReport(queryParams) {
    const { reportType, startDate, endDate } = queryParams;

    let filename = `${reportType}-report-${startDate}-to-${endDate}.csv`;
    let csvContent = "";

    if (reportType === "revenue") {
      const report = await this.getRevenueTrends(queryParams);
      const columns = [
        { header: "Period", accessor: (r) => r.period },
        { header: "Start Date", accessor: (r) => r.startDate },
        { header: "End Date", accessor: (r) => r.endDate },
        { header: "Captured Amount (INR)", accessor: (r) => r.capturedAmount },
        { header: "Refunded Amount (INR)", accessor: (r) => r.refundedAmount },
        { header: "Net Collected Amount (INR)", accessor: (r) => r.netCollectedAmount },
        { header: "Captured Payments Count", accessor: (r) => r.capturedPaymentsCount },
        { header: "Completed Refunds Count", accessor: (r) => r.completedRefundsCount },
      ];

      const rows = [...report.data];
      // Append summary row
      rows.push({
        period: "Total",
        startDate: "--",
        endDate: "--",
        capturedAmount: report.totals.capturedAmount,
        refundedAmount: report.totals.refundedAmount,
        netCollectedAmount: report.totals.netCollectedAmount,
        capturedPaymentsCount: report.totals.capturedPaymentsCount,
        completedRefundsCount: report.totals.completedRefundsCount,
      });

      csvContent = generateCsv(columns, rows);
    } else if (reportType === "bookings") {
      const report = await this.getBookingTrends(queryParams);
      const columns = [
        { header: "Period", accessor: (r) => r.period },
        { header: "Start Date", accessor: (r) => r.startDate },
        { header: "End Date", accessor: (r) => r.endDate },
        { header: "Total Bookings Created", accessor: (r) => r.bookingsCreated.total },
        { header: "Pending", accessor: (r) => r.bookingsCreated.pending },
        { header: "Expired", accessor: (r) => r.bookingsCreated.expired },
        { header: "Confirmed", accessor: (r) => r.bookingsCreated.confirmed },
        { header: "Cancelled", accessor: (r) => r.bookingsCreated.cancelled },
        { header: "Completed", accessor: (r) => r.bookingsCreated.completed },
        { header: "Confirmed in Period", accessor: (r) => r.transitions.confirmedInPeriod },
        { header: "Cancelled in Period", accessor: (r) => r.transitions.cancelledInPeriod },
      ];

      const rows = [...report.data];
      // Append summary row
      rows.push({
        period: "Total",
        startDate: "--",
        endDate: "--",
        bookingsCreated: report.totals.bookingsCreated,
        transitions: report.totals.transitions,
      });

      csvContent = generateCsv(columns, rows);
    } else if (reportType === "room-performance") {
      const report = await this.getRoomPerformance({ ...queryParams, view: "rooms" });
      const columns = [
        { header: "Room Number", accessor: (r) => r.roomNumber },
        { header: "Room Name", accessor: (r) => r.roomName },
        { header: "Room Type", accessor: (r) => r.roomTypeName },
        { header: "Price Per Night (INR)", accessor: (r) => r.pricePerNight },
        { header: "Sellable Room-Nights", accessor: (r) => r.sellableRoomNights },
        { header: "Occupied Room-Nights", accessor: (r) => r.occupiedRoomNights },
        {
          header: "Occupancy Rate (%)",
          accessor: (r) => (r.occupancyPercentage !== null ? r.occupancyPercentage : "N/A"),
        },
        { header: "Maintenance Blocked Nights", accessor: (r) => r.maintenanceBlockedRoomNights },
        { header: "Allocated Revenue (INR)", accessor: (r) => r.allocatedRevenue },
        {
          header: "ADR (INR)",
          accessor: (r) => (r.averageDailyRate !== null ? r.averageDailyRate : "N/A"),
        },
      ];

      const rows = [...(report.rooms || [])];
      // Append summary row
      rows.push({
        roomNumber: "Total / Average",
        roomName: "--",
        roomTypeName: "--",
        pricePerNight: "--",
        sellableRoomNights: report.summary.sellableRoomNights,
        occupiedRoomNights: report.summary.occupiedRoomNights,
        occupancyPercentage:
          report.summary.occupancyPercentage !== null ? report.summary.occupancyPercentage : "N/A",
        maintenanceBlockedRoomNights: report.summary.maintenanceBlockedRoomNights,
        allocatedRevenue: report.summary.totalAllocatedRevenue,
        averageDailyRate:
          report.summary.averageDailyRate !== null ? report.summary.averageDailyRate : "N/A",
      });

      csvContent = generateCsv(columns, rows);
    } else if (reportType === "cancellations") {
      const report = await this.getCancellationReport(queryParams);
      const columns = [
        { header: "Period", accessor: (r) => r.period },
        { header: "Start Date", accessor: (r) => r.startDate },
        { header: "End Date", accessor: (r) => r.endDate },
        { header: "Cancelled Bookings Count", accessor: (r) => r.cancelledCount },
        { header: "Cancelled Total Value (INR)", accessor: (r) => r.cancelledTotalAmount },
        { header: "Refunded Amount (INR)", accessor: (r) => r.refundedAmount },
      ];

      const rows = [...report.data];
      // Append summary row
      rows.push({
        period: "Total",
        startDate: "--",
        endDate: "--",
        cancelledCount: report.summary.totalCancelledBookings,
        cancelledTotalAmount: report.summary.totalCancelledBookingAmount,
        refundedAmount: report.summary.completedRefundAmount,
      });

      csvContent = generateCsv(columns, rows);
    } else if (reportType === "refunds") {
      const report = await this.getRefundReport(queryParams);
      const columns = [
        { header: "Period", accessor: (r) => r.period },
        { header: "Start Date", accessor: (r) => r.startDate },
        { header: "End Date", accessor: (r) => r.endDate },
        { header: "Completed Refunds Count", accessor: (r) => r.completedRefundsCount },
        { header: "Completed Refunds Amount (INR)", accessor: (r) => r.completedRefundsAmount },
      ];

      const rows = [...report.data];
      // Append summary row
      rows.push({
        period: "Total",
        startDate: "--",
        endDate: "--",
        completedRefundsCount: report.summary.periodCompletedRefunds.count,
        completedRefundsAmount: report.summary.periodCompletedRefunds.amount,
      });

      csvContent = generateCsv(columns, rows);
    } else {
      throw new AppError("Unsupported reportType", 400);
    }

    return {
      filename,
      csvContent,
    };
  }
}

export const analyticsService = new AnalyticsService();
