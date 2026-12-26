import { isDeepStrictEqual } from "node:util";
import { refundLimits, refundStage } from "../payment/refundSummary.js";
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { config } from "../../config/index.js";
import { AppError } from "../../utils/appError.js";
import { isUuid } from "../../utils/validators.js";
import { logger } from "../../utils/logger.js";
import { getTodayDateString } from "../availability/availability.schema.js";
import { notificationOutboxService } from "../../services/notificationOutbox.service.js";
import { paymentService } from "../payment/payment.service.js";
import { ROLES, isStaff, isReceptionist } from "../../utils/roles.js";

const HOLD_DURATION_MINUTES = config.booking.holdDurationMinutes; // set BOOKING_HOLD_DURATION_MINUTES in .env

/**
 * Valid state transitions for Booking status machine
 */
export const VALID_TRANSITIONS = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CANCELLED", "COMPLETED"],
  CANCELLED: [],
  COMPLETED: [],
};

export function isTransitionAllowed(currentStatus, targetStatus) {
  const allowed = VALID_TRANSITIONS[currentStatus];
  return allowed ? allowed.includes(targetStatus) : false;
}

/**
 * Splits the party across the booked rooms so the per-room numbers add up to the real party size.
 * Rooms are filled in the given order up to maxOccupancy; within a room, guests count as adults up to maxAdults and
 * the rest as children (the API receives one combined guestCount). A room can end up with 0 guests when the party
 * is smaller than the number of rooms. Previously every room got min(guestCount, maxAdults), which inflated totals.
 *
 * @param {Array<{ id: string, maxAdults: number, maxOccupancy: number }>} rooms
 * @param {number} guestCount
 * @returns {Map<string, { adults: number, children: number }>}
 */
export function allocateGuestsToRooms(rooms, guestCount) {
  const allocation = new Map();
  let remaining = Math.max(0, Number(guestCount) || 0);
  for (const room of rooms) {
    const placed = Math.min(remaining, Math.max(0, Number(room.maxOccupancy) || 0));
    const adults = Math.min(placed, Math.max(0, Number(room.maxAdults) || 0));
    allocation.set(room.id, { adults, children: placed - adults });
    remaining -= placed;
  }
  return allocation;
}

/** Total party size of a booking, from its booking rooms. */
export function sumBookingGuests(bookingRooms = []) {
  return bookingRooms.reduce((sum, br) => sum + (Number(br.adults) || 0) + (Number(br.children) || 0), 0);
}

/**
 * Checks whether a database transaction error is a transient concurrency conflict or deadlock that can be safely retried.
 */
export function isRetryableTransactionError(err) {
  const code = err?.code;
  const message = err?.message || "";
  return (
    code === "P2034" ||
    code === "1213" ||
    code === "ER_LOCK_DEADLOCK" ||
    message.includes("deadlock") ||
    message.includes("Deadlock")
  );
}

/**
 * Evaluates cancellation policy for a booking based on lodge check-in date/time and rules.
 * Uses booking.cancellationPolicySnapshot when available (persisted terms), otherwise falls back
 * to the lodge's active cancellation rules for legacy bookings.
 *
 * @param {Object} booking - Booking object with checkInDate, totalAmount, status, etc.
 * @param {Object} [lodge] - Lodge object with checkInTime (e.g. "14:00")
 * @param {Array} [cancellationRules=[]] - Array of CancellationRule objects for lodge
 * @param {Object} [payment=null] - Successful payment object if exists
 * @param {Date} [now=new Date()] - Reference date
 */
export function evaluateCancellationPolicy(bookingOrOpts, lodge = null, cancellationRules = [], payment = null, now = new Date()) {
  let booking = bookingOrOpts || {};
  let effectiveLodge = lodge;
  let effectiveRules = cancellationRules;
  let effectivePayment = payment;
  let effectiveNow = now;

  // Support single options object: { checkInDate, checkInTime, cancellationTime, rules, totalAmount, payment }
  if (bookingOrOpts && (bookingOrOpts.cancellationTime || (bookingOrOpts.rules && !bookingOrOpts.id))) {
    effectiveNow = bookingOrOpts.cancellationTime || now;
    effectiveRules = bookingOrOpts.rules || cancellationRules;
    if (bookingOrOpts.checkInTime) {
      effectiveLodge = { checkInTime: bookingOrOpts.checkInTime };
    }
    effectivePayment = bookingOrOpts.payment || payment;
    booking = {
      status: bookingOrOpts.status || "CONFIRMED",
      stayStatus: bookingOrOpts.stayStatus || "NOT_CHECKED_IN",
      checkInDate: bookingOrOpts.checkInDate,
      totalAmount: bookingOrOpts.totalAmount !== undefined ? bookingOrOpts.totalAmount : 0,
      cancellationPolicySnapshot: bookingOrOpts.cancellationPolicySnapshot || (bookingOrOpts.rules ? { rules: bookingOrOpts.rules, checkInTime: bookingOrOpts.checkInTime || "14:00", timezone: "Asia/Kolkata" } : null),
    };
  }

  if (booking.status === "PENDING") {
    return {
      isCancellable: true,
      reason: null,
      hoursBeforeCheckIn: null,
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: "Unpaid reservation hold will be released immediately.",
      policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
    };
  }

  if (booking.status === "CANCELLED") {
    return {
      isCancellable: false,
      reason: "Booking is already cancelled",
      hoursBeforeCheckIn: null,
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: "This booking has already been cancelled.",
      policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
    };
  }

  if (booking.status === "COMPLETED") {
    return {
      isCancellable: false,
      reason: "Completed stays cannot be cancelled",
      hoursBeforeCheckIn: null,
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: "Completed stays cannot be cancelled.",
      policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
    };
  }

  if (booking.stayStatus && booking.stayStatus !== "NOT_CHECKED_IN") {
    return {
      isCancellable: false,
      reason: `Cannot cancel booking with stay status ${booking.stayStatus}`,
      hoursBeforeCheckIn: null,
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: `Stays that are ${booking.stayStatus.toLowerCase().replace(/_/g, " ")} cannot be cancelled.`,
      policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
    };
  }

  // Determine effective rules and check-in time (prioritize snapshot if present, else fallback to live lodge config)
  const snapshot = booking.cancellationPolicySnapshot;
  const rawRules = (snapshot && Array.isArray(snapshot.rules))
    ? snapshot.rules
    : (effectiveRules || []);
  const checkInTimeStr = (snapshot && snapshot.checkInTime)
    || (effectiveLodge && effectiveLodge.checkInTime)
    || "14:00";

  // Calculate check-in DateTime in lodge timezone (Asia/Kolkata)
  let checkInDateStr;
  if (typeof booking.checkInDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(booking.checkInDate.trim())) {
    checkInDateStr = booking.checkInDate.trim();
  } else {
    const d = new Date(booking.checkInDate);
    checkInDateStr = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  }

  const [hStr, mStr] = checkInTimeStr.split(":");
  const hours = String(parseInt(hStr, 10) || 14).padStart(2, "0");
  const minutes = String(parseInt(mStr, 10) || 0).padStart(2, "0");
  const checkInDateTime = new Date(`${checkInDateStr}T${hours}:${minutes}:00+05:30`);

  const diffMs = checkInDateTime.getTime() - effectiveNow.getTime();
  const hoursBeforeCheckIn = diffMs / (1000 * 60 * 60);

  if (hoursBeforeCheckIn < 0) {
    return {
      isCancellable: false,
      reason: "Check-in time has already passed",
      hoursBeforeCheckIn: Number(hoursBeforeCheckIn.toFixed(2)),
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: "Cancellation window has closed (check-in time has passed).",
      policySnapshotUsed: Boolean(snapshot),
    };
  }

  const sortedRules = [...rawRules].sort(
    (a, b) => Number(b.minHoursBeforeCheckIn) - Number(a.minHoursBeforeCheckIn)
  );

  const matchedRule = sortedRules.find(
    (rule) => hoursBeforeCheckIn >= Number(rule.minHoursBeforeCheckIn)
  );

  const refundPercentage = matchedRule ? Number(matchedRule.refundPercentage) : 0;
  const paidAmount = effectivePayment ? Number(effectivePayment.amount) : Number(booking.totalAmount);

  // Take prior completed refunds into account
  const priorRefundsTotal = effectivePayment && Array.isArray(effectivePayment.refunds)
    ? effectivePayment.refunds
        .filter((r) => r.status === "SUCCESS")
        .reduce((sum, r) => sum + Number(r.amount), 0)
    : 0;
  const remainingCaptured = Math.max(0, paidAmount - priorRefundsTotal);

  // Exact integer currency unit (paise) math to avoid floating point precision issues
  const calculatedPaise = Math.round(paidAmount * (refundPercentage / 100) * 100);
  const remainingPaise = Math.round(remainingCaptured * 100);
  const eligiblePaise = Math.min(calculatedPaise, remainingPaise);
  const estimatedRefundAmount = eligiblePaise / 100;

  let policyMessage;
  if (sortedRules.length === 0) {
    policyMessage = "No cancellation refund policy is configured. Cancellations are non-refundable.";
  } else if (matchedRule) {
    policyMessage = `Cancelled at least ${matchedRule.minHoursBeforeCheckIn} hours before check-in. ${refundPercentage}% refund applicable.`;
  } else {
    policyMessage = `Cancellation within ${sortedRules[sortedRules.length - 1].minHoursBeforeCheckIn} hours of check-in. Non-refundable (0% refund).`;
  }

  return {
    isCancellable: true,
    reason: null,
    hoursBeforeCheckIn: Number(hoursBeforeCheckIn.toFixed(2)),
    applicableRule: matchedRule
      ? {
          minHoursBeforeCheckIn: Number(matchedRule.minHoursBeforeCheckIn),
          refundPercentage: Number(matchedRule.refundPercentage),
        }
      : null,
    refundPercentage,
    estimatedRefundAmount,
    policyMessage,
    policySnapshotUsed: Boolean(snapshot),
  };
}

/**
 * Payment state shown to staff and guests.
 * PAY_AT_DESK = a confirmed front-desk booking whose payment has not been collected yet.
 */
export function derivePaymentState(booking, successfulPayment) {
  if (successfulPayment) return "PAID";
  if (booking.status === "PENDING") return "UNPAID_HOLD";
  if (booking.source === "WALK_IN" && booking.status !== "CANCELLED") return "PAY_AT_DESK";
  return "UNPAID";
}

const FRONT_DESK_SCOPE_REASON =
  "Front desk staff can only cancel walk-in bookings. Please ask an administrator to cancel online bookings.";

/**
 * Cancellation rules when a RECEPTIONIST cancels.
 *  - Only front-desk (WALK_IN) bookings; online bookings are cancelled by the guest or an admin.
 *  - Unpaid walk-ins can be voided any time before check-in (nothing to refund).
 *  - Paid walk-ins follow the lodge cancellation policy, like a guest cancellation. The refund is recorded as
 *    PENDING and only an ADMIN can settle it (hand back cash / send UPI), so front-desk staff never move money out.
 */
export function evaluateFrontDeskCancellation(booking, lodge, cancellationRules, payment, now = new Date()) {
  const frontDeskFields = {
    cancellationType: "FRONT_DESK_CANCELLATION",
    cancellationActor: "RECEPTIONIST",
    refundEntitlement: "POLICY_CALCULATED",
  };

  if (booking.source !== "WALK_IN") {
    return {
      isCancellable: false,
      reason: FRONT_DESK_SCOPE_REASON,
      outOfScope: true,
      hoursBeforeCheckIn: null,
      applicableRule: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage: "Online bookings can only be cancelled by the guest or an administrator.",
      policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
      ...frontDeskFields,
    };
  }

  const basePolicy = evaluateCancellationPolicy(booking, lodge, cancellationRules, payment, now);
  const isOpenStay =
    booking.status !== "CANCELLED" &&
    booking.status !== "COMPLETED" &&
    (!booking.stayStatus || booking.stayStatus === "NOT_CHECKED_IN");

  if (!payment && isOpenStay) {
    return {
      ...basePolicy,
      isCancellable: true,
      reason: null,
      refundPercentage: 0,
      estimatedRefundAmount: 0,
      policyMessage:
        "No payment was collected for this walk-in booking, so nothing is refunded. Rooms are released immediately.",
      ...frontDeskFields,
    };
  }

  return {
    ...basePolicy,
    policyMessage:
      basePolicy.isCancellable && basePolicy.estimatedRefundAmount > 0
        ? `${basePolicy.policyMessage} The refund is recorded for an administrator to settle.`
        : basePolicy.policyMessage,
    ...frontDeskFields,
  };
}

export class BookingService {
  /**
   * Evaluate cancellation policy (delegates to evaluateCancellationPolicy)
   */
  evaluateCancellationPolicy(...args) {
    return evaluateCancellationPolicy(...args);
  }

  /**
   * Helper to hash idempotency payload
   */
  hashPayload(payload) {
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  /**
   * Create a temporary reservation hold for physical room(s) using MySQL transactions & row-locking.
   */
  async createBooking(user, input, idempotencyKey) {
    const {
      checkIn,
      checkOut,
      roomIds,
      guestCount,
      contactName,
      contactPhone,
      contactEmail,
      specialRequest,
    } = input;

    const userId = user.id;

    // A malformed room id is a room that does not exist: same 404 as an unknown id (not a database cast error)
    if (roomIds.some((id) => !isUuid(id))) {
      throw new AppError("One or more selected rooms do not exist", 404);
    }

    const requestHash = idempotencyKey
      ? this.hashPayload({ checkIn, checkOut, roomIds, guestCount, acceptedPolicy: input.acceptedPolicy })
      : null;

    if (idempotencyKey) {
      const existingKey = await prisma.idempotencyKey.findUnique({
        where: {
          userId_key: {
            userId,
            key: idempotencyKey,
          },
        },
      });

      if (existingKey) {
        if (existingKey.requestHash === requestHash) {
          logger.info(
            { event: "booking.idempotency.hit", userId, idempotencyKey },
            "Returning cached booking response for idempotent request"
          );
          return {
            statusCode: existingKey.statusCode,
            data: JSON.parse(existingKey.responseBody),
            isIdempotentResponse: true,
          };
        } else {
          logger.warn(
            { event: "booking.idempotency.conflict", userId, idempotencyKey },
            "Idempotency key collision with different request payload"
          );
          throw new AppError(
            "Idempotency key collision with a different request payload",
            409,
            "IDEMPOTENCY_CONFLICT"
          );
        }
      }
    }

    const reqCheckIn = new Date(`${checkIn}T00:00:00.000Z`);
    const reqCheckOut = new Date(`${checkOut}T00:00:00.000Z`);
    const nights = Math.round(
      (reqCheckOut.getTime() - reqCheckIn.getTime()) / (1000 * 60 * 60 * 24)
    );

    const sortedRoomIds = [...roomIds].sort();

    const holdDurationMs = HOLD_DURATION_MINUTES * 60 * 1000;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + holdDurationMs);

    const MAX_RETRIES = 3;
    let attempt = 0;
    let result;

    while (attempt < MAX_RETRIES) {
      attempt++;
      try {
        result = await prisma.$transaction(
          async (tx) => {
            const dbUser = await tx.user.findUnique({ where: { id: userId } });
            if (!dbUser) {
              throw new AppError("Authenticated user not found", 401);
            }

            const finalContactName = contactName || dbUser.name || "Guest";
            const finalContactPhone = contactPhone || dbUser.phone || "+910000000000";
            const finalContactEmail = contactEmail || dbUser.email;

            for (const roomId of sortedRoomIds) {
              await tx.$executeRaw`SELECT id FROM "Room" WHERE id = ${roomId}::uuid FOR UPDATE`;
            }

            const rooms = await tx.room.findMany({
              where: { id: { in: sortedRoomIds } },
              include: {
                roomType: {
                  select: { id: true, name: true, slug: true },
                },
              },
            });

            if (rooms.length !== sortedRoomIds.length) {
              throw new AppError("One or more selected rooms do not exist", 404);
            }

            const inactiveRoom = rooms.find((r) => r.status !== "ACTIVE");
            if (inactiveRoom) {
              throw new AppError(
                `Room ${inactiveRoom.roomNumber} is currently not available for booking`,
                400
              );
            }

            const totalCapacity = rooms.reduce((sum, r) => sum + r.maxOccupancy, 0);
            if (totalCapacity < guestCount) {
              throw new AppError(
                `Selected rooms maximum total capacity (${totalCapacity}) is insufficient for ${guestCount} guests`,
                400
              );
            }

            const overlappingBlock = await tx.roomBlock.findFirst({
              where: {
                roomId: { in: sortedRoomIds },
                startDate: { lt: reqCheckOut },
                endDate: { gt: reqCheckIn },
              },
            });

            if (overlappingBlock) {
              throw new AppError(
                "One or more selected rooms are blocked for maintenance during requested dates",
                409,
                "ROOM_NOT_AVAILABLE"
              );
            }

            // Check for an existing active hold owned by this user for the exact same stay
            const existingUserHold = await tx.booking.findFirst({
              where: {
                userId,
                status: "PENDING",
                expiresAt: { gt: now },
                checkInDate: reqCheckIn,
                checkOutDate: reqCheckOut,
              },
              include: {
                bookingRooms: {
                  include: {
                    room: {
                      include: {
                        roomType: { select: { id: true, name: true, slug: true } },
                      },
                    },
                  },
                },
              },
              orderBy: { createdAt: "desc" },
            });

            if (existingUserHold) {
              const holdRoomIds = existingUserHold.bookingRooms.map((br) => br.roomId).sort();
              const isExactSameRooms =
                holdRoomIds.length === sortedRoomIds.length &&
                holdRoomIds.every((id, idx) => id === sortedRoomIds[idx]);

              if (isExactSameRooms) {
                const previous = existingUserHold.cancellationPolicySnapshot;
                if (input.acceptedPolicy && (!previous || input.acceptedPolicy.lodgeId !== previous.lodgeId ||
                    input.acceptedPolicy.checkInTime !== previous.checkInTime ||
                    !isDeepStrictEqual(input.acceptedPolicy.rules, previous.rules))) {
                  throw new AppError("An active hold uses different cancellation terms. Resume it or wait for it to expire.", 409);
                }
                logger.info(
                  { event: "booking.hold.reused", bookingId: existingUserHold.id, userId },
                  `Reusing existing active booking hold ${existingUserHold.bookingNumber} for user`
                );

                const existingSubtotal = Number(existingUserHold.subtotal);
                const reusedResponseData = {
                  id: existingUserHold.id,
                  bookingNumber: existingUserHold.bookingNumber,
                  userId: existingUserHold.userId,
                  status: existingUserHold.status,
                  contactName: existingUserHold.contactName,
                  contactPhone: existingUserHold.contactPhone,
                  contactEmail: existingUserHold.contactEmail,
                  checkIn,
                  checkOut,
                  nights,
                  guestCount: sumBookingGuests(existingUserHold.bookingRooms) || guestCount,
                  subtotal: existingSubtotal,
                  totalAmount: Number(existingUserHold.totalAmount),
                  expiresAt: existingUserHold.expiresAt ? existingUserHold.expiresAt.toISOString() : null,
                  specialRequest: existingUserHold.specialRequest,
                  rooms: existingUserHold.bookingRooms.map((br) => ({
                    id: br.room.id,
                    roomNumber: br.room.roomNumber,
                    name: br.room.name,
                    pricePerNight: Number(br.pricePerNight),
                    roomType: br.room.roomType,
                  })),
                };

                if (idempotencyKey) {
                  const keyExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                  await tx.idempotencyKey.upsert({
                    where: {
                      userId_key: {
                        userId,
                        key: idempotencyKey,
                      },
                    },
                    update: {
                      requestHash,
                      responseBody: JSON.stringify(reusedResponseData),
                      statusCode: 200,
                      expiresAt: keyExpiresAt,
                    },
                    create: {
                      userId,
                      key: idempotencyKey,
                      requestHash,
                      responseBody: JSON.stringify(reusedResponseData),
                      statusCode: 200,
                      expiresAt: keyExpiresAt,
                    },
                  });
                }

                return reusedResponseData;
              }
            }

            // Release any older unconfirmed pending holds owned by this user that overlap these rooms
            await tx.booking.updateMany({
              where: {
                userId,
                status: "PENDING",
                checkInDate: { lt: reqCheckOut },
                checkOutDate: { gt: reqCheckIn },
                bookingRooms: {
                  some: { roomId: { in: sortedRoomIds } },
                },
              },
              data: {
                status: "CANCELLED",
                cancelledAt: now,
                cancellationReason: "Superseded by new booking hold",
              },
            });

            const overlappingBooking = await tx.bookingRoom.findFirst({
              where: {
                roomId: { in: sortedRoomIds },
                booking: {
                  checkInDate: { lt: reqCheckOut },
                  checkOutDate: { gt: reqCheckIn },
                  OR: [
                    { status: { in: ["CONFIRMED", "COMPLETED"] } },
                    {
                      status: "PENDING",
                      expiresAt: { gt: now },
                      userId: { not: userId },
                    },
                  ],
                },
              },
            });

            if (overlappingBooking) {
              throw new AppError(
                "One or more selected rooms are no longer available for the requested dates",
                409,
                "ROOM_NOT_AVAILABLE"
              );
            }

            let subtotalDecimal = new Prisma.Decimal(0);
            const bookingRoomsData = [];
            // Capacity was checked above, so the whole party fits; per-room numbers add up to guestCount
            const guestAllocation = allocateGuestsToRooms(rooms, guestCount);

            for (const room of rooms) {
              const roomPrice = new Prisma.Decimal(room.pricePerNight.toString());
              const roomSubtotal = roomPrice.mul(nights);
              subtotalDecimal = subtotalDecimal.add(roomSubtotal);

              const { adults, children } = guestAllocation.get(room.id);
              bookingRoomsData.push({
                roomId: room.id,
                pricePerNight: roomPrice,
                adults,
                children,
              });
            }

            const bookingNumber = `BK-${Date.now().toString(36).toUpperCase()}-${Math.random()
              .toString(36)
              .substring(2, 6)
              .toUpperCase()}`;

            const primaryLodgeId = rooms[0].lodgeId;
            const lodge = await tx.lodge.findUnique({
              where: { id: primaryLodgeId },
              include: {
                cancellationRules: {
                  orderBy: { minHoursBeforeCheckIn: "desc" },
                },
              },
            });

            const policySnapshot = lodge
              ? {
                  lodgeId: lodge.id,
                  checkInTime: lodge.checkInTime || "14:00",
                  timezone: "Asia/Kolkata",
                  snapshottedAt: now.toISOString(),
                  rules: (lodge.cancellationRules || []).map((r) => ({
                    minHoursBeforeCheckIn: r.minHoursBeforeCheckIn,
                    refundPercentage: Number(r.refundPercentage),
                  })),
                }
              : null;

            if (input.acceptedPolicy) {
              const accepted = input.acceptedPolicy;
              if (!policySnapshot || accepted.lodgeId !== primaryLodgeId ||
                  accepted.checkInTime !== policySnapshot.checkInTime ||
                  !isDeepStrictEqual(accepted.rules, policySnapshot.rules)) {
                throw new AppError("The cancellation policy changed. Review the updated terms before booking.", 409);
              }
              policySnapshot.acceptedAt = now.toISOString();
            }

            const createdBooking = await tx.booking.create({
              data: {
                bookingNumber,
                userId,
                contactName: finalContactName,
                contactPhone: finalContactPhone,
                contactEmail: finalContactEmail,
                checkInDate: reqCheckIn,
                checkOutDate: reqCheckOut,
                status: "PENDING",
                subtotal: subtotalDecimal,
                totalAmount: subtotalDecimal,
                specialRequest: specialRequest ? specialRequest.trim() : null,
                expiresAt,
                cancellationPolicySnapshot: policySnapshot,
              },
            });

            await tx.bookingRoom.createMany({
              data: bookingRoomsData.map((br) => ({
                ...br,
                bookingId: createdBooking.id,
              })),
            });

            const responseData = {
              id: createdBooking.id,
              bookingNumber: createdBooking.bookingNumber,
              userId: createdBooking.userId,
              status: createdBooking.status,
              contactName: createdBooking.contactName,
              contactPhone: createdBooking.contactPhone,
              contactEmail: createdBooking.contactEmail,
              checkIn: checkIn,
              checkOut: checkOut,
              nights,
              guestCount,
              subtotal: Number(subtotalDecimal.toFixed(2)),
              totalAmount: Number(subtotalDecimal.toFixed(2)),
              expiresAt: createdBooking.expiresAt.toISOString(),
              specialRequest: createdBooking.specialRequest,
              rooms: rooms.map((room) => ({
                id: room.id,
                roomNumber: room.roomNumber,
                name: room.name,
                pricePerNight: Number(room.pricePerNight),
                roomType: room.roomType,
              })),
            };

            if (idempotencyKey) {
              const keyExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
              await tx.idempotencyKey.create({
                data: {
                  userId,
                  key: idempotencyKey,
                  requestHash,
                  responseBody: JSON.stringify(responseData),
                  statusCode: 201,
                  expiresAt: keyExpiresAt,
                },
              });
            }

            return responseData;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            timeout: 10000,
          }
        );
        break; // Success
      } catch (err) {
        if (idempotencyKey) {
          try {
            const committedKey = await prisma.idempotencyKey.findUnique({
              where: {
                userId_key: {
                  userId,
                  key: idempotencyKey,
                },
              },
            });
            if (committedKey && committedKey.requestHash === requestHash) {
              logger.info(
                { event: "booking.idempotency.concurrent_hit", userId, idempotencyKey },
                "Returning committed booking response for concurrent idempotent request"
              );
              return {
                statusCode: committedKey.statusCode,
                data: JSON.parse(committedKey.responseBody),
                isIdempotentResponse: true,
              };
            }
          } catch {
            // Ignore DB lookup error and proceed to normal error handling
          }
        }

        if (err instanceof AppError) throw err;
        if (isRetryableTransactionError(err) && attempt < MAX_RETRIES) {
          logger.warn(
            { event: "booking.transaction.retry", attempt, userId, error: err.message },
            `Deadlock / transient conflict detected on attempt ${attempt}. Retrying booking transaction.`
          );
          await new Promise((resolve) =>
            setTimeout(resolve, 50 * attempt + Math.floor(Math.random() * 25))
          );
          continue;
        }

        if (
          err?.code === "P2002" ||
          err?.code === "P2028" ||
          (err?.message && (err.message.includes("lock") || err.message.includes("Lock")))
        ) {
          throw new AppError(
            "One or more selected rooms are no longer available for the requested dates",
            409,
            "ROOM_NOT_AVAILABLE"
          );
        }
        throw err;
      }
    }

    logger.info(
      {
        event: "booking.hold.created",
        bookingId: result.id,
        bookingNumber: result.bookingNumber,
        userId,
        roomIds: sortedRoomIds,
        checkIn,
        checkOut,
        expiresAt: result.expiresAt,
      },
      `Atomic booking hold created successfully for booking ${result.bookingNumber}`
    );

    return {
      statusCode: 201,
      data: result,
      isIdempotentResponse: false,
    };
  }

  /**
   * Retrieves paginated bookings for the authenticated customer
   * @param {string} userId
   * @param {Object} queryParams
   */
  async getUserBookings(userId, queryParams) {
    const { page = 1, limit = 10, status } = queryParams;

    const where = { userId };
    if (status) {
      where.status = status;
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Math.min(Math.max(1, Number(limit) || 10), 50);
    const skip = (currentPage - 1) * currentLimit;

    const [total, rawBookings] = await Promise.all([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          bookingRooms: {
            include: {
              room: {
                select: {
                  id: true,
                  roomNumber: true,
                  name: true,
                  pricePerNight: true,
                  roomType: { select: { id: true, name: true, slug: true } },
                },
              },
            },
          },
          payments: {
            include: {
              refunds: {
                orderBy: { createdAt: "desc" },
              },
            },
          },
        },
      }),
    ]);

    const formattedBookings = rawBookings.map((b) => {
      const inDate = new Date(b.checkInDate);
      const outDate = new Date(b.checkOutDate);
      const nights = Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24));

      const allRefunds = (b.payments || []).flatMap(p => p.refunds.map(r => ({ ...r, payment: { method: p.method } })))
        .sort((a, b) => b.createdAt - a.createdAt);
      const latestRefund = allRefunds[0] || null;
      const refundStatus = refundStage(latestRefund);
      const refundAmount = latestRefund ? Number(latestRefund.amount) : null;

      return {
        id: b.id,
        bookingNumber: b.bookingNumber,
        status: b.status,
        checkIn: inDate.toISOString().split("T")[0],
        checkOut: outDate.toISOString().split("T")[0],
        nights,
        guestCount: sumBookingGuests(b.bookingRooms),
        subtotal: Number(b.subtotal),
        totalAmount: Number(b.totalAmount),
        expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
        cancellationReason: b.cancellationReason,
        cancellationPolicySnapshot: b.cancellationPolicySnapshot,
        refundStatus,
        refundAmount,
        createdAt: b.createdAt.toISOString(),
        roomsSummary: b.bookingRooms.map((br) => ({
          roomId: br.roomId,
          roomNumber: br.room.roomNumber,
          roomName: br.room.name,
          roomType: br.room.roomType.name,
          pricePerNight: Number(br.pricePerNight),
        })),
      };
    });

    return {
      bookings: formattedBookings,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalItems: total,
        totalPages: Math.ceil(total / currentLimit) || 1,
      },
    };
  }

  /**
   * Retrieves paginated bookings for ADMIN management
   * @param {Object} queryParams
   */
  async getAdminBookings(queryParams) {
    const { page = 1, limit = 10, status, stayStatus, filter, search, source } = queryParams;

    const where = {};
    if (status) {
      where.status = status;
    }
    if (source) {
      where.source = source;
    }
    if (stayStatus) {
      where.stayStatus = stayStatus;
    }

    if (filter === "manualPayouts") {
      where.payments = { some: { method: { not: "RAZORPAY" }, refunds: { some: { status: "PENDING" } } } };
    } else if (filter) {
      const todayStr = getTodayDateString("Asia/Kolkata");
      const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
      const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

      if (filter === "todayArrivals") {
        where.checkInDate = { gte: todayStart, lte: todayEnd };
        where.status = { in: ["CONFIRMED", "COMPLETED"] };
      } else if (filter === "todayDepartures") {
        where.checkOutDate = { gte: todayStart, lte: todayEnd };
        where.stayStatus = "CHECKED_IN";
      } else if (filter === "currentlyCheckedIn") {
        where.stayStatus = "CHECKED_IN";
      } else if (filter === "noShows") {
        where.stayStatus = "NO_SHOW";
      }
    }

    if (search) {
      const term = search.trim();
      where.OR = [
        { bookingNumber: { contains: term } },
        { contactEmail: { contains: term } },
        { contactName: { contains: term } },
        { contactPhone: { contains: term } },
      ];
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Math.min(Math.max(1, Number(limit) || 10), 50);
    const skip = (currentPage - 1) * currentLimit;

    const [total, rawBookings] = await Promise.all([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true },
          },
          bookingRooms: {
            include: {
              room: {
                select: {
                  id: true,
                  roomNumber: true,
                  name: true,
                  roomType: { select: { id: true, name: true } },
                },
              },
            },
          },
          payments: {
            where: { status: "SUCCESS" },
            select: { id: true, method: true },
            take: 1,
          },
        },
      }),
    ]);

    const formattedBookings = rawBookings.map((b) => {
      const inDate = new Date(b.checkInDate);
      const outDate = new Date(b.checkOutDate);
      const nights = Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24));

      return {
        id: b.id,
        bookingNumber: b.bookingNumber,
        status: b.status,
        stayStatus: b.stayStatus,
        checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
        checkedOutAt: b.checkedOutAt ? b.checkedOutAt.toISOString() : null,
        noShowAt: b.noShowAt ? b.noShowAt.toISOString() : null,
        noShowReason: b.noShowReason || null,
        checkedInById: b.checkedInById || null,
        checkedOutById: b.checkedOutById || null,
        noShowById: b.noShowById || null,
        source: b.source,
        createdById: b.createdById || null,
        paymentState: derivePaymentState(b, b.payments[0] || null),
        paymentMethod: b.payments[0]?.method || null,
        customer: {
          id: b.userId,
          name: b.contactName || b.user.name,
          email: b.contactEmail || b.user.email,
          phone: b.contactPhone || b.user.phone,
        },
        checkIn: inDate.toISOString().split("T")[0],
        checkOut: outDate.toISOString().split("T")[0],
        nights,
        guestCount: sumBookingGuests(b.bookingRooms),
        totalAmount: Number(b.totalAmount),
        expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
        cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
        roomsSummary: b.bookingRooms.map((br) => ({
          roomId: br.roomId,
          roomNumber: br.room.roomNumber,
          name: br.room.name,
          roomType: br.room.roomType ? br.room.roomType.name : "Standard",
          pricePerNight: Number(br.pricePerNight),
          stayStatus: br.stayStatus,
          checkedInAt: br.checkedInAt ? br.checkedInAt.toISOString() : null,
          checkedOutAt: br.checkedOutAt ? br.checkedOutAt.toISOString() : null,
        })),
      };
    });

    return {
      bookings: formattedBookings,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalItems: total,
        totalPages: Math.ceil(total / currentLimit) || 1,
      },
    };
  }

  /**
   * Retrieves single booking details for Customer (own) or Admin (any)
   * @param {Object} user
   * @param {string} bookingId
   */
  async getBookingDetails(user, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        bookingRooms: {
          include: {
            room: {
              include: {
                roomType: { select: { id: true, name: true, slug: true, lodgeId: true } },
                images: { where: { isPrimary: true }, take: 1 },
              },
            },
          },
        },
        payments: {
          include: {
            refunds: {
              orderBy: { createdAt: "desc" },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    // Access check: Customer can only view own booking; staff (admin / receptionist) can view any
    if (!isStaff(user) && booking.userId !== user.id) {
      throw new AppError("Booking not found", 404);
    }

    const staffIds = [
      booking.createdById,
      ...booking.payments.map((p) => p.collectedById),
      ...booking.payments.flatMap((p) => (p.refunds || []).map((r) => r.processedById)),
    ].filter(Boolean);
    const staffMembers = isStaff(user) && staffIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: [...new Set(staffIds)] } }, select: { id: true, name: true } })
      : [];
    const staffName = (id) => (id ? staffMembers.find((m) => m.id === id)?.name || null : null);

    const inDate = new Date(booking.checkInDate);
    const outDate = new Date(booking.checkOutDate);
    const nights = Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24));

    const successfulPayment = booking.payments.filter(p => p.status === "SUCCESS")
      .sort((a, b) => a.capturedAt - b.capturedAt)[0] || null;

    const allRefunds = booking.payments.flatMap(p => p.refunds.map(r => ({ ...r, payment: { method: p.method } })))
      .sort((a, b) => b.createdAt - a.createdAt);
    const latestRefund = allRefunds[0] || null;
    const refundStatus = refundStage(latestRefund);

    const lodgeId = booking.bookingRooms[0]?.room?.roomType?.lodgeId || booking.bookingRooms[0]?.room?.lodgeId;
    const lodge = lodgeId
      ? await prisma.lodge.findUnique({ where: { id: lodgeId } })
      : null;
    const cancellationRules = lodgeId
      ? await prisma.cancellationRule.findMany({ where: { lodgeId }, orderBy: { minHoursBeforeCheckIn: "desc" } })
      : [];

    const notifications = await prisma.notificationOutbox.findMany({
      where: {
        aggregateType: "BOOKING",
        aggregateId: booking.id,
      },
      select: {
        id: true,
        eventType: true,
        status: true,
        recipientEmail: true,
        recipientName: true,
        sentAt: true,
        lastError: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const policyEval = evaluateCancellationPolicy(booking, lodge, cancellationRules, successfulPayment);

    return {
      id: booking.id,
      bookingNumber: booking.bookingNumber,
      userId: booking.userId,
      user: booking.user,
      status: booking.status,
      stayStatus: booking.stayStatus,
      checkedInAt: booking.checkedInAt ? booking.checkedInAt.toISOString() : null,
      checkedOutAt: booking.checkedOutAt ? booking.checkedOutAt.toISOString() : null,
      noShowAt: booking.noShowAt ? booking.noShowAt.toISOString() : null,
      noShowReason: booking.noShowReason || null,
      checkedInById: booking.checkedInById || null,
      checkedOutById: booking.checkedOutById || null,
      noShowById: booking.noShowById || null,
      contactName: booking.contactName,
      contactPhone: booking.contactPhone,
      contactEmail: booking.contactEmail,
      checkIn: inDate.toISOString().split("T")[0],
      checkOut: outDate.toISOString().split("T")[0],
      nights,
      guestCount: sumBookingGuests(booking.bookingRooms),
      subtotal: Number(booking.subtotal),
      discountAmount: Number(booking.discountAmount),
      totalAmount: Number(booking.totalAmount),
      specialRequest: booking.specialRequest,
      expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null,
      cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
      cancellationReason: booking.cancellationReason,
      cancellationPolicySnapshot: booking.cancellationPolicySnapshot,
      cancellationPolicy: policyEval,
      notifications: notifications.map((n) => ({
        id: n.id,
        eventType: n.eventType,
        status: n.status,
        recipientEmail: n.recipientEmail,
        recipientName: n.recipientName,
        sentAt: n.sentAt ? n.sentAt.toISOString() : null,
        lastError: n.lastError,
        createdAt: n.createdAt.toISOString(),
      })),
      createdAt: booking.createdAt.toISOString(),
      updatedAt: booking.updatedAt.toISOString(),
      source: booking.source,
      createdById: isStaff(user) ? booking.createdById || null : undefined,
      createdByName: isStaff(user) ? staffName(booking.createdById) : undefined,
      paymentState: derivePaymentState(booking, successfulPayment),
      paymentMethod: successfulPayment ? successfulPayment.method : null,
      razorpayPaymentId: successfulPayment ? (successfulPayment.providerPaymentId || null) : null,
      refundStatus,
      ...(user.role === ROLES.ADMIN && successfulPayment ? refundLimits(booking, successfulPayment) : {}),
      rawRefundStatus: latestRefund ? latestRefund.status : null,
      refundAmount: latestRefund ? Number(latestRefund.amount) : null,
      refundReference: latestRefund?.providerRefundId || latestRefund?.id || null,
      refundUpdatedAt: latestRefund ? latestRefund.updatedAt.toISOString() : null,
      refunds: allRefunds.map((r) => ({
        id: r.id,
        paymentId: r.paymentId,
        amount: Number(r.amount),
        refundPercentage: Number(r.refundPercentage),
        status: r.status,
        providerRefundId: r.providerRefundId,
        reason: r.reason,
        completedAt: r.completedAt ? r.completedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      payments: booking.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
        providerOrderId: p.providerOrderId,
        providerPaymentId: p.providerPaymentId,
        referenceNumber: p.referenceNumber || null,
        collectedByName: isStaff(user) ? staffName(p.collectedById) : undefined,
        capturedAt: p.capturedAt ? p.capturedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
        refunds: (p.refunds || []).map((r) => ({
          id: r.id,
          paymentId: r.paymentId,
          amount: Number(r.amount),
          refundPercentage: Number(r.refundPercentage),
          status: r.status,
          providerRefundId: r.providerRefundId,
          reason: r.reason,
          payoutReference: isStaff(user) ? r.payoutReference : undefined,
          approvedAt: isStaff(user) ? r.approvedAt : undefined,
          processedByName: isStaff(user) ? staffName(r.processedById) : undefined,
          completedAt: r.completedAt ? r.completedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
      })),
      rooms: booking.bookingRooms.map((br) => ({
        id: br.room.id,
        roomNumber: br.room.roomNumber,
        name: br.room.name,
        pricePerNightSnapshot: Number(br.pricePerNight),
        roomType: br.room.roomType,
        primaryImage: br.room.images && br.room.images[0] ? br.room.images[0].url : null,
        stayStatus: br.stayStatus,
        checkedInAt: br.checkedInAt ? br.checkedInAt.toISOString() : null,
        checkedOutAt: br.checkedOutAt ? br.checkedOutAt.toISOString() : null,
      })),
    };
  }

  /**
   * Retrieves authoritative data for generating a confirmed booking PDF.
   * Customer may only download their own booking; Admin may download any.
   * Unconfirmed bookings are rejected with 400 Bad Request.
   *
   * @param {Object|null} user - Authenticated user or null for internal system worker
   * @param {string} bookingId
   */
  async getBookingConfirmationPdfData(user, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        bookingRooms: {
          include: {
            room: {
              include: {
                roomType: { select: { id: true, name: true, slug: true, lodgeId: true } },
              },
            },
          },
        },
        payments: {
          where: { status: "SUCCESS" },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    // Role check: If invoked with a customer user, ensure booking belongs to them (staff may print any)
    if (user && !isStaff(user) && booking.userId !== user.id) {
      throw new AppError("Booking not found", 404);
    }

    // Must be CONFIRMED — do not generate confirmed booking PDF for unpaid/pending/cancelled stays
    if (booking.status !== "CONFIRMED") {
      throw new AppError(
        "Booking confirmation PDF is only available for confirmed reservations",
        400
      );
    }

    const inDate = new Date(booking.checkInDate);
    const outDate = new Date(booking.checkOutDate);
    const nights = Math.max(
      1,
      Math.round((outDate.getTime() - inDate.getTime()) / (1000 * 60 * 60 * 24))
    );

    const successfulPayment = booking.payments[0] || null;

    const lodgeId =
      booking.bookingRooms[0]?.room?.roomType?.lodgeId ||
      booking.bookingRooms[0]?.room?.lodgeId;

    const lodge = lodgeId
      ? await prisma.lodge.findUnique({ where: { id: lodgeId } })
      : null;

    return {
      bookingNumber: booking.bookingNumber,
      status: booking.status,
      confirmedAt: successfulPayment?.capturedAt || booking.updatedAt,
      checkInDate: inDate.toISOString().split("T")[0],
      checkOutDate: outDate.toISOString().split("T")[0],
      nights,
      guestCount: sumBookingGuests(booking.bookingRooms) || 1,
      contactName: booking.contactName || booking.user?.name || "Guest",
      contactEmail: booking.contactEmail || booking.user?.email || "",
      contactPhone: booking.contactPhone || booking.user?.phone || "",
      specialRequest: booking.specialRequest,
      subtotal: Number(booking.subtotal),
      discountAmount: Number(booking.discountAmount || 0),
      totalAmount: Number(booking.totalAmount),
      // PAID or PAY_AT_DESK (pay-later walk-in): the PDF must never claim an unpaid booking was paid
      paymentState: derivePaymentState(booking, successfulPayment),
      paymentMethod: successfulPayment ? successfulPayment.method : null,
      paidAt: successfulPayment?.capturedAt || null,
      source: booking.source,
      // Gateway payment id for online payments, the UPI / card slip / bank reference for desk payments
      paymentReference: successfulPayment
        ? successfulPayment.providerPaymentId || successfulPayment.referenceNumber || ""
        : "",
      rooms: booking.bookingRooms.map((br) => ({
        roomNumber: br.room.roomNumber,
        name: br.room.name,
        roomType: br.room.roomType,
        pricePerNightSnapshot: Number(br.pricePerNight),
      })),
      lodge: {
        name: lodge?.name || "Our Lodge",
        addressLine: lodge?.addressLine || "",
        city: lodge?.city || "",
        state: lodge?.state || "",
        pincode: lodge?.pincode || "",
        phone: lodge?.phone || "",
        email: lodge?.email || "",
        checkInTime: lodge?.checkInTime || "14:00",
        checkOutTime: lodge?.checkOutTime || "11:00",
      },
      cancellationPolicy: booking.cancellationPolicySnapshot || null,
    };
  }


  /**
   * Preview cancellation eligibility & estimated refund for a booking
   * @param {Object} user
   * @param {string} bookingId
   */
  async getCancellationPreview(user, bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingRooms: {
          take: 1,
          include: {
            room: { select: { lodgeId: true } },
          },
        },
        payments: {
          where: { status: "SUCCESS" },
          take: 1,
          include: { refunds: true },
        },
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    if (!isStaff(user) && booking.userId !== user.id) {
      throw new AppError("Booking not found", 404);
    }

    const lodgeId = booking.bookingRooms[0]?.room?.lodgeId;
    const lodge = lodgeId
      ? await prisma.lodge.findUnique({ where: { id: lodgeId } })
      : null;

    const cancellationRules = lodgeId
      ? await prisma.cancellationRule.findMany({ where: { lodgeId }, orderBy: { minHoursBeforeCheckIn: "desc" } })
      : [];

    const payment = booking.payments[0] || null;

    if (user.role === "ADMIN") {
      const totalCaptured = payment ? Number(payment.amount) : 0;
      const completedRefunds = (payment?.refunds || [])
        .filter((r) => r.status === "SUCCESS" || r.status === "PROCESSED")
        .reduce((sum, r) => sum + Number(r.amount), 0);
      const pendingRefunds = (payment?.refunds || [])
        .filter((r) => r.status === "PENDING")
        .reduce((sum, r) => sum + Number(r.amount), 0);
      const remainingEligible = Math.max(0, totalCaptured - completedRefunds - pendingRefunds);

      const isCancellable =
        booking.status !== "CANCELLED" &&
        booking.status !== "COMPLETED" &&
        (!booking.stayStatus || booking.stayStatus === "NOT_CHECKED_IN");

      return {
        isCancellable,
        reason: isCancellable ? null : "Booking cannot be cancelled at this time",
        hoursBeforeCheckIn: null,
        applicableRule: null,
        refundPercentage: 100,
        estimatedRefundAmount: remainingEligible,
        policyMessage: "Admin cancellation entitles 100% full refund of eligible captured payment.",
        cancellationType: "ADMIN_CANCELLATION",
        cancellationActor: "ADMIN",
        refundEntitlement: "FULL_REFUND",
        maxRefundable: remainingEligible,
        capturedAmount: totalCaptured,
        alreadyRefunded: completedRefunds + pendingRefunds,
        policySnapshotUsed: Boolean(booking.cancellationPolicySnapshot),
      };
    }

    if (isReceptionist(user)) {
      return evaluateFrontDeskCancellation(booking, lodge, cancellationRules, payment);
    }

    return evaluateCancellationPolicy(booking, lodge, cancellationRules, payment);
  }

  /**
   * Safely cancel a booking with MySQL transactions, row locking, policy evaluation, and inventory release
   * @param {Object} user
   * @param {string} bookingId
   * @param {string} [reason]
   * @param {number} [clientAmount]
   */
  async cancelBooking(user, bookingId, reason, clientAmount) {
    const existingBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        bookingRooms: {
          include: {
            room: { select: { id: true, lodgeId: true } },
          },
        },
        // Same ordering as the re-check under the lock below, so both reads pick the same payment
        payments: { where: { status: "SUCCESS" }, orderBy: { createdAt: "asc" }, take: 1, include: { refunds: true } },
      },
    });

    if (!existingBooking) {
      throw new AppError("Booking not found", 404);
    }

    // Access check: Customer can only cancel own booking; staff can reach any (receptionist rules applied below)
    if (!isStaff(user) && existingBooking.userId !== user.id) {
      throw new AppError("Booking not found", 404);
    }

    // Idempotency check: if already cancelled, return success status cleanly
    if (existingBooking.status === "CANCELLED") {
      logger.info({ event: "booking.cancel.idempotent", bookingId }, "Booking already cancelled");
      return {
        id: existingBooking.id,
        bookingNumber: existingBooking.bookingNumber,
        status: "CANCELLED",
        cancelledAt: existingBooking.cancelledAt ? existingBooking.cancelledAt.toISOString() : new Date().toISOString(),
        cancellationReason: existingBooking.cancellationReason,
        refundPercentage: 0,
        estimatedRefundAmount: 0,
        message: "Booking is already cancelled",
      };
    }

    if (existingBooking.status === "COMPLETED") {
      throw new AppError("Completed stays cannot be cancelled", 400);
    }

    if (existingBooking.stayStatus && existingBooking.stayStatus !== "NOT_CHECKED_IN") {
      throw new AppError(`Cannot cancel booking with stay status ${existingBooking.stayStatus}`, 400);
    }

    const isAdmin = user.role === ROLES.ADMIN;
    const isFrontDesk = isReceptionist(user);
    const cancellationActor = isAdmin ? "ADMIN" : isFrontDesk ? "RECEPTIONIST" : "CUSTOMER";
    const cancellationType = isAdmin
      ? "ADMIN_CANCELLATION"
      : isFrontDesk
      ? "FRONT_DESK_CANCELLATION"
      : "CUSTOMER_CANCELLATION";
    const payment = existingBooking.payments[0] || null;
    const totalCaptured = payment ? Number(payment.amount) : 0;
    const completedRefunds = (payment?.refunds || [])
      .filter((r) => r.status === "SUCCESS" || r.status === "PROCESSED")
      .reduce((sum, r) => sum + Number(r.amount), 0);
    const inFlightPending = (payment?.refunds || [])
      .filter((r) => r.status === "PENDING")
      .reduce((sum, r) => sum + Number(r.amount), 0);
    const adminRemainingEligible = Math.max(0, totalCaptured - completedRefunds - inFlightPending);

    let policyEval;
    if (isAdmin) {
      // RULE 2: When an ADMIN cancels a booking, the refund entitlement is 100% of the eligible amount actually paid and captured for that booking, irrespective of the customer's cancellation policy.
      policyEval = {
        isCancellable: true,
        reason: null,
        refundPercentage: 100,
        estimatedRefundAmount: adminRemainingEligible,
        policyMessage: "Admin cancellation entitles 100% full refund of eligible captured payment.",
        cancellationType: "ADMIN_CANCELLATION",
        cancellationActor: "ADMIN",
        refundEntitlement: "FULL_REFUND",
      };
    } else if (isFrontDesk) {
      const lodgeId = existingBooking.bookingRooms[0]?.room?.lodgeId;
      const lodge = lodgeId ? await prisma.lodge.findUnique({ where: { id: lodgeId } }) : null;
      const cancellationRules = lodgeId
        ? await prisma.cancellationRule.findMany({ where: { lodgeId }, orderBy: { minHoursBeforeCheckIn: "desc" } })
        : [];

      policyEval = evaluateFrontDeskCancellation(existingBooking, lodge, cancellationRules, payment);
      if (!policyEval.isCancellable) {
        throw new AppError(
          policyEval.reason || "Booking cannot be cancelled at this time",
          policyEval.outOfScope ? 403 : 400
        );
      }
    } else {
      // RULE 1: When a CUSTOMER cancels a booking, the backend determines eligible refund from policy snapshot
      const lodgeId = existingBooking.bookingRooms[0]?.room?.lodgeId;
      const lodge = lodgeId
        ? await prisma.lodge.findUnique({ where: { id: lodgeId } })
        : null;

      const cancellationRules = lodgeId
        ? await prisma.cancellationRule.findMany({ where: { lodgeId }, orderBy: { minHoursBeforeCheckIn: "desc" } })
        : [];

      policyEval = evaluateCancellationPolicy(existingBooking, lodge, cancellationRules, payment);

      if (!policyEval.isCancellable) {
        throw new AppError(policyEval.reason || "Booking cannot be cancelled at this time", 400);
      }
      policyEval.cancellationType = "CUSTOMER_CANCELLATION";
      policyEval.cancellationActor = "CUSTOMER";
    }

    // RULE 3: Refund amounts are NEVER editable by customer or admin. Backend is the only authority.
    if (clientAmount !== undefined && clientAmount !== null) {
      if (Math.abs(Number(clientAmount) - policyEval.estimatedRefundAmount) > 0.01) {
        throw new AppError("Refund amounts are non-editable and strictly calculated by backend", 400);
      }
    }

    const sortedRoomIds = existingBooking.bookingRooms.map((br) => br.roomId).sort();
    const now = new Date();

    // Execute safe cancellation inside MySQL transaction with row-level locks
    const result = await prisma.$transaction(
      async (tx) => {
        // Step 1: Acquire exclusive row locks on associated rooms
        for (const roomId of sortedRoomIds) {
          await tx.$executeRaw`SELECT id FROM "Room" WHERE id = ${roomId}::uuid FOR UPDATE`;
        }

        // Step 2: Lock booking row and re-verify status
        await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
        const txBooking = await tx.booking.findUnique({
          where: { id: bookingId },
        });

        if (!txBooking) {
          throw new AppError("Booking not found", 404);
        }

        if (txBooking.status === "CANCELLED") {
          return {
            id: txBooking.id,
            bookingNumber: txBooking.bookingNumber,
            status: "CANCELLED",
            cancelledAt: txBooking.cancelledAt ? txBooking.cancelledAt.toISOString() : now.toISOString(),
            cancellationReason: txBooking.cancellationReason,
            refundPercentage: policyEval.refundPercentage,
            estimatedRefundAmount: policyEval.estimatedRefundAmount,
            message: "Booking is already cancelled",
            createdRefundId: null,
          };
        }

        if (txBooking.status === "COMPLETED") {
          throw new AppError("Completed stays cannot be cancelled", 400);
        }

        if (txBooking.stayStatus && txBooking.stayStatus !== "NOT_CHECKED_IN") {
          throw new AppError(`Cannot cancel booking with stay status ${txBooking.stayStatus}`, 400);
        }

        // The refund decision above was made from a read taken BEFORE these locks. If a payment confirmed the
        // booking in the meantime (Razorpay webhook / verify racing this cancel), that decision ("unpaid hold,
        // nothing to refund") is stale: cancelling now would keep the guest's money with no refund record.
        // Re-check under the lock and make the caller look at the (new) cancellation terms again.
        const txCapturedPayment = await tx.payment.findFirst({
          where: { bookingId, status: "SUCCESS" },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        if (
          txBooking.status !== existingBooking.status ||
          (txCapturedPayment?.id || null) !== (payment?.id || null)
        ) {
          logger.warn(
            {
              event: "booking.cancel.state_changed",
              bookingId,
              statusBefore: existingBooking.status,
              statusNow: txBooking.status,
              paymentBefore: payment?.id || null,
              paymentNow: txCapturedPayment?.id || null,
            },
            "Booking changed while it was being cancelled; cancellation aborted so the refund can be re-evaluated"
          );
          throw new AppError(
            "This booking was just updated (for example, its payment was confirmed). Please review the cancellation terms and try again.",
            409,
            "BOOKING_STATE_CHANGED"
          );
        }

        const cancellationReasonText = reason
          ? reason.trim()
          : isAdmin
          ? "Cancelled by Admin"
          : isFrontDesk
          ? "Cancelled at front desk"
          : "Cancelled by Customer";

        // Step 2b: Reserve the refund under the Payment row lock, in this same transaction. The amount is capped at
        // what is still unreserved (captured - PENDING - SUCCESS refunds), so a refund already in flight (e.g. an
        // earlier admin partial refund) can never be paid out twice. Every amount below uses the reserved value.
        let createdRefund = null;
        if (payment && policyEval.estimatedRefundAmount > 0) {
          const reservation = await paymentService.reserveRefund(tx, {
            paymentId: payment.id,
            amount: policyEval.estimatedRefundAmount,
            refundPercentage: policyEval.refundPercentage,
            reason: cancellationReasonText,
            requiresApproval: isAdmin || isFrontDesk,
            capToAvailable: true,
          });
          createdRefund = reservation.refund;
        }
        const reservedRefundAmount = createdRefund ? Number(createdRefund.amount) : 0;

        // Snapshot preservation: record cancellation actor and entitlement
        const existingSnapshot =
          typeof txBooking.cancellationPolicySnapshot === "object" && txBooking.cancellationPolicySnapshot !== null
            ? txBooking.cancellationPolicySnapshot
            : {};

        const previousReservations = createdRefund
          ? await tx.refund.aggregate({
              where: {
                paymentId: payment.id,
                status: { in: ["SUCCESS", "PENDING"] },
                id: { not: createdRefund.id },
              },
              _sum: { amount: true },
            })
          : null;
        const updatedSnapshot = {
          ...existingSnapshot,
          reservedBeforeCancellation: Number(previousReservations?._sum.amount || 0),
          cancellationActor,
          cancellationType,
          cancelledByUserId: user.id,
          cancelledAt: now.toISOString(),
          cancellationReason: cancellationReasonText,
          refundPercentage: policyEval.refundPercentage,
          refundAmount: reservedRefundAmount,
          refundEntitlement: isAdmin ? "FULL_REFUND" : "POLICY_CALCULATED",
          capturedAmount: totalCaptured,
        };

        // Step 3: Update booking status to CANCELLED and set cancellation metadata
        const updatedBooking = await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancellationReason: cancellationReasonText,
            cancellationPolicySnapshot: updatedSnapshot,
          },
        });

        // Enqueue BOOKING_CANCELLED outbox event
        await notificationOutboxService.enqueueEvent(
          {
            eventType: "BOOKING_CANCELLED",
            aggregateType: "BOOKING",
            aggregateId: bookingId,
            recipientEmail: existingBooking.contactEmail,
            payload: {
              bookingId,
              bookingNumber: existingBooking.bookingNumber,
              customerName: existingBooking.contactName,
              checkInDate: existingBooking.checkInDate,
              checkOutDate: existingBooking.checkOutDate,
              cancellationDate: now,
              refundAmount: reservedRefundAmount,
              refundPercentage: policyEval.refundPercentage,
              refundStage: createdRefund ? refundStage({ ...createdRefund, payment }) : null,
              cancellationActor,
            },
            deduplicationKey: `BOOKING_CANCELLED:${bookingId}`,
          },
          tx
        );

        // Step 4: the refund reserved above (none when the amount is 0) is announced in the same transaction
        if (createdRefund && !createdRefund.requiresApproval && payment.method === "RAZORPAY") {
          // Staff reservations are announced only after submission.
          await notificationOutboxService.enqueueEvent(
            {
              eventType: "REFUND_INITIATED",
              aggregateType: "REFUND",
              aggregateId: createdRefund.id,
              recipientEmail: existingBooking.contactEmail,
              payload: {
                bookingId,
                bookingNumber: existingBooking.bookingNumber,
                refundId: createdRefund.id,
                refundAmount: reservedRefundAmount,
                status: "INITIATED",
                cancellationActor,
              },
              deduplicationKey: `REFUND_INITIATED:${createdRefund.id}`,
            },
            tx
          );
        }

        return {
          id: updatedBooking.id,
          bookingNumber: updatedBooking.bookingNumber,
          status: updatedBooking.status,
          cancelledAt: updatedBooking.cancelledAt.toISOString(),
          cancellationReason: updatedBooking.cancellationReason,
          cancellationActor,
          cancellationType,
          refundPercentage: policyEval.refundPercentage,
          // With a captured payment this is the amount actually reserved (capped by refunds already in flight)
          refundAmount: payment ? reservedRefundAmount : policyEval.estimatedRefundAmount,
          estimatedRefundAmount: payment ? reservedRefundAmount : policyEval.estimatedRefundAmount,
          policyMessage: policyEval.policyMessage,
          createdRefundId: createdRefund ? createdRefund.id : null,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      }
    );

    // Step 5: Post-commit Razorpay refund dispatch:
    // Automatic refund ONLY for customer cancellation (RULE 1)!
    // For ADMIN cancellation (RULE 2), the pending refund record remains unfulfilled until admin explicitly initiates it via admin portal.
    // dispatchRefund marks a definitive rejection FAILED (amount released) and keeps an ambiguous failure PENDING
    // Front-desk cancellations are never dispatched either: walk-in payments are offline and an admin settles them.
    if (!isAdmin && !isFrontDesk && result.createdRefundId && payment) {
      try {
        // Reserved inside the committed transaction above; dispatchRefund is idempotent (X-Refund-Idempotency +
        // lookup by notes.refundId), so a retry or reconcile can never refund twice.
        const { refund: sentRefund } = await paymentService.dispatchRefund(result.createdRefundId);
        const finalStatus = sentRefund.status;
        const razorpayRefund = { id: sentRefund.providerRefundId };

        if (finalStatus === "SUCCESS") {
          await notificationOutboxService.enqueueEvent({
            eventType: "REFUND_COMPLETED",
            aggregateType: "REFUND",
            aggregateId: result.createdRefundId,
            recipientEmail: existingBooking.contactEmail,
            payload: {
              bookingId: result.id,
              bookingNumber: result.bookingNumber,
              refundId: result.createdRefundId,
              refundAmount: result.estimatedRefundAmount,
              providerRefundId: razorpayRefund.id,
            },
            deduplicationKey: `REFUND_COMPLETED:${result.createdRefundId}`,
          });
        }
      } catch (err) {
        logger.warn(
          { event: "razorpay.refund.dispatch_failed", refundId: result.createdRefundId, error: err.message },
          "Automatic Razorpay refund dispatch failed during booking cancellation (PENDING if the outcome is unknown, FAILED if Razorpay rejected it); visible to the admin"
        );
      }
    }

    logger.info(
      {
        event: "booking.cancelled",
        bookingId: result.id,
        bookingNumber: result.bookingNumber,
        cancelledBy: user.id,
        role: user.role,
        refundAmount: result.estimatedRefundAmount,
      },
      `Booking ${result.bookingNumber} was cancelled successfully. Inventory released.`
    );

    return result;
  }

  /**
   * Admin check-in operation for a confirmed booking
   * @param {Object} adminUser - Authenticated admin user
   * @param {string} bookingId - Booking ID
   * @param {string[]} [roomIdsInput] - Optional specific room IDs to check in
   * @param {Date} [now=new Date()] - Reference timestamp
   */
  async checkInBooking(adminUser, bookingId, roomIdsInput = null, now = new Date()) {
    if (!isStaff(adminUser)) {
      throw new AppError("Forbidden: front desk or admin authorization required", 403);
    }

    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            bookingRooms: {
              include: {
                room: true,
              },
            },
          },
        });

        if (!booking) {
          throw new AppError("Booking not found", 404);
        }

        if (booking.status === "PENDING") {
          throw new AppError("Cannot check in a pending-payment booking. Payment confirmation is required.", 400);
        }

        if (booking.status === "CANCELLED") {
          throw new AppError("Cannot check in a cancelled booking.", 400);
        }

        if (booking.status === "COMPLETED") {
          throw new AppError("Booking is already completed.", 400);
        }

        if (booking.status !== "CONFIRMED") {
          throw new AppError("Only confirmed bookings can be checked in.", 400);
        }

        if (booking.stayStatus === "CHECKED_OUT") {
          throw new AppError("Booking is already checked out.", 400);
        }

        if (booking.stayStatus === "NO_SHOW") {
          throw new AppError("Cannot check in a booking marked as no-show.", 400);
        }

        // Check scheduled check-in date (Asia/Kolkata timezone)
        const checkInDateStr = new Date(booking.checkInDate).toISOString().split("T")[0];
        const todayStr = getTodayDateString("Asia/Kolkata");

        if (todayStr < checkInDateStr) {
          throw new AppError("Check-in cannot be performed before scheduled check-in date.", 400);
        }

        if (roomIdsInput && roomIdsInput.length > 0) {
          const foundRoomIds = booking.bookingRooms.map((br) => br.roomId);
          const invalidRoomId = roomIdsInput.find((id) => !foundRoomIds.includes(id));
          if (invalidRoomId) {
            throw new AppError(`Room ID ${invalidRoomId} does not belong to this booking.`, 400);
          }
        }

        const targetBookingRooms = booking.bookingRooms.filter((br) => {
          if (!roomIdsInput || roomIdsInput.length === 0) return true;
          return roomIdsInput.includes(br.roomId);
        });

        for (const br of targetBookingRooms) {
          const maintenanceBlock = await tx.roomBlock.findFirst({
            where: {
              roomId: br.roomId,
              startDate: { lte: now },
              endDate: { gte: now },
            },
          });

          if (maintenanceBlock) {
            throw new AppError(`Room ${br.room.roomNumber} is currently under maintenance block.`, 400);
          }
        }

        const alreadyCheckedIn = targetBookingRooms.every((br) => br.stayStatus === "CHECKED_IN");
        if (alreadyCheckedIn) {
          throw new AppError("Selected room(s) are already checked in.", 400);
        }

        for (const br of targetBookingRooms) {
          await tx.bookingRoom.update({
            where: { id: br.id },
            data: {
              stayStatus: "CHECKED_IN",
              checkedInAt: br.checkedInAt || now,
            },
          });
        }

        const updatedBooking = await tx.booking.update({
          where: { id: bookingId },
          data: {
            stayStatus: "CHECKED_IN",
            checkedInAt: booking.checkedInAt || now,
            checkedInById: adminUser.id,
          },
          include: {
            bookingRooms: {
              include: {
                room: { select: { id: true, roomNumber: true, name: true } },
              },
            },
          },
        });

        logger.info(
          {
            event: "stay.check_in.success",
            bookingId: booking.id,
            bookingNumber: booking.bookingNumber,
            adminId: adminUser.id,
            roomIds: targetBookingRooms.map((br) => br.roomId),
            timestamp: now.toISOString(),
          },
          `Guest checked in to booking ${booking.bookingNumber}`
        );

        return {
          id: updatedBooking.id,
          bookingNumber: updatedBooking.bookingNumber,
          status: updatedBooking.status,
          stayStatus: updatedBooking.stayStatus,
          checkedInAt: updatedBooking.checkedInAt ? updatedBooking.checkedInAt.toISOString() : null,
          checkedInById: updatedBooking.checkedInById,
          rooms: updatedBooking.bookingRooms.map((br) => ({
            id: br.room.id,
            roomNumber: br.room.roomNumber,
            name: br.room.name,
            stayStatus: br.stayStatus,
            checkedInAt: br.checkedInAt ? br.checkedInAt.toISOString() : null,
          })),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      }
    );
  }

  /**
   * Admin check-out operation for a checked-in booking
   * @param {Object} adminUser - Authenticated admin user
   * @param {string} bookingId - Booking ID
   * @param {string[]} [roomIdsInput] - Optional specific room IDs to check out
   * @param {Date} [now=new Date()] - Reference timestamp
   */
  async checkOutBooking(adminUser, bookingId, roomIdsInput = null, now = new Date()) {
    if (!isStaff(adminUser)) {
      throw new AppError("Forbidden: front desk or admin authorization required", 403);
    }

    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            bookingRooms: {
              include: {
                room: true,
              },
            },
          },
        });

        if (!booking) {
          throw new AppError("Booking not found", 404);
        }

        if (booking.status === "CANCELLED") {
          throw new AppError("Cannot check out a cancelled booking.", 400);
        }

        if (booking.status === "PENDING") {
          throw new AppError("Cannot check out an unpaid pending booking.", 400);
        }

        if (booking.stayStatus === "NOT_CHECKED_IN") {
          throw new AppError("Cannot check out a booking that has not checked in.", 400);
        }

        if (booking.stayStatus === "CHECKED_OUT" && booking.status === "COMPLETED") {
          throw new AppError("Booking is already checked out.", 400);
        }

        if (booking.stayStatus === "NO_SHOW") {
          throw new AppError("Cannot check out a no-show booking.", 400);
        }

        // A front-desk booking taken as "pay later" must be settled before the guest leaves
        if (booking.source === "WALK_IN") {
          const paid = await tx.payment.findFirst({
            where: { bookingId, status: "SUCCESS" },
            select: { id: true },
          });
          if (!paid) {
            throw new AppError("Payment has not been collected for this walk-in booking. Record the payment before check-out.", 400);
          }
        }

        if (roomIdsInput && roomIdsInput.length > 0) {
          const foundRoomIds = booking.bookingRooms.map((br) => br.roomId);
          const invalidRoomId = roomIdsInput.find((id) => !foundRoomIds.includes(id));
          if (invalidRoomId) {
            throw new AppError(`Room ID ${invalidRoomId} does not belong to this booking.`, 400);
          }
        }

        const targetBookingRooms = booking.bookingRooms.filter((br) => {
          if (!roomIdsInput || roomIdsInput.length === 0) return true;
          return roomIdsInput.includes(br.roomId);
        });

        const hasCheckedInRoom = targetBookingRooms.some((br) => br.stayStatus === "CHECKED_IN");
        if (!hasCheckedInRoom) {
          throw new AppError("None of the target rooms are currently checked in.", 400);
        }

        for (const br of targetBookingRooms) {
          if (br.stayStatus === "CHECKED_IN") {
            await tx.bookingRoom.update({
              where: { id: br.id },
              data: {
                stayStatus: "CHECKED_OUT",
                checkedOutAt: now,
              },
            });
          }
        }

        const allBookingRooms = await tx.bookingRoom.findMany({
          where: { bookingId },
          include: { room: { select: { id: true, roomNumber: true, name: true } } },
        });

        const allCheckedOut = allBookingRooms.every((br) => br.stayStatus === "CHECKED_OUT");

        const updateData = {
          checkedOutAt: now,
          checkedOutById: adminUser.id,
        };

        if (allCheckedOut) {
          updateData.stayStatus = "CHECKED_OUT";
          updateData.status = "COMPLETED";
        }

        const updatedBooking = await tx.booking.update({
          where: { id: bookingId },
          data: updateData,
        });

        logger.info(
          {
            event: "stay.check_out.success",
            bookingId: booking.id,
            bookingNumber: booking.bookingNumber,
            adminId: adminUser.id,
            roomIds: targetBookingRooms.map((br) => br.roomId),
            isCompleted: allCheckedOut,
            timestamp: now.toISOString(),
          },
          `Guest checked out from booking ${booking.bookingNumber}`
        );

        return {
          id: updatedBooking.id,
          bookingNumber: updatedBooking.bookingNumber,
          status: updatedBooking.status,
          stayStatus: updatedBooking.stayStatus,
          checkedOutAt: updatedBooking.checkedOutAt ? updatedBooking.checkedOutAt.toISOString() : null,
          checkedOutById: updatedBooking.checkedOutById,
          rooms: allBookingRooms.map((br) => ({
            id: br.room.id,
            roomNumber: br.room.roomNumber,
            name: br.room.name,
            stayStatus: br.stayStatus,
            checkedInAt: br.checkedInAt ? br.checkedInAt.toISOString() : null,
            checkedOutAt: br.checkedOutAt ? br.checkedOutAt.toISOString() : null,
          })),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      }
    );
  }

  /**
   * Admin no-show operation for a confirmed booking
   * @param {Object} adminUser - Authenticated admin user
   * @param {string} bookingId - Booking ID
   * @param {string} [reason] - Reason for no-show
   * @param {Date} [now=new Date()] - Reference timestamp
   */
  async noShowBooking(adminUser, bookingId, reason = null, now = new Date()) {
    if (!isStaff(adminUser)) {
      throw new AppError("Forbidden: front desk or admin authorization required", 403);
    }

    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: {
            bookingRooms: {
              include: {
                room: true,
              },
            },
          },
        });

        if (!booking) {
          throw new AppError("Booking not found", 404);
        }

        if (booking.status === "PENDING") {
          throw new AppError("Cannot mark a pending-payment booking as no-show.", 400);
        }

        if (booking.status === "CANCELLED") {
          throw new AppError("Cannot mark a cancelled booking as no-show.", 400);
        }

        if (booking.status === "COMPLETED") {
          throw new AppError("Cannot mark a completed booking as no-show.", 400);
        }

        if (booking.status !== "CONFIRMED") {
          throw new AppError("Only confirmed bookings can be marked as no-show.", 400);
        }

        if (booking.stayStatus === "CHECKED_IN") {
          throw new AppError("Cannot mark a checked-in guest as no-show.", 400);
        }

        if (booking.stayStatus === "CHECKED_OUT") {
          throw new AppError("Cannot mark a checked-out booking as no-show.", 400);
        }

        if (booking.stayStatus === "NO_SHOW") {
          throw new AppError("Booking is already marked as no-show.", 400);
        }

        const checkInDateStr = new Date(booking.checkInDate).toISOString().split("T")[0];
        const todayStr = getTodayDateString("Asia/Kolkata");

        if (todayStr < checkInDateStr) {
          throw new AppError("No-show cannot be marked before scheduled check-in date.", 400);
        }

        await tx.bookingRoom.updateMany({
          where: { bookingId },
          data: {
            stayStatus: "NO_SHOW",
          },
        });

        const updatedBooking = await tx.booking.update({
          where: { id: bookingId },
          data: {
            stayStatus: "NO_SHOW",
            noShowAt: now,
            noShowReason: reason || "Guest did not arrive for scheduled reservation.",
            noShowById: adminUser.id,
          },
          include: {
            bookingRooms: {
              include: {
                room: { select: { id: true, roomNumber: true, name: true } },
              },
            },
          },
        });

        logger.info(
          {
            event: "stay.no_show.marked",
            bookingId: booking.id,
            bookingNumber: booking.bookingNumber,
            adminId: adminUser.id,
            reason: updatedBooking.noShowReason,
            timestamp: now.toISOString(),
          },
          `Booking ${booking.bookingNumber} was marked as no-show`
        );

        return {
          id: updatedBooking.id,
          bookingNumber: updatedBooking.bookingNumber,
          status: updatedBooking.status,
          stayStatus: updatedBooking.stayStatus,
          noShowAt: updatedBooking.noShowAt ? updatedBooking.noShowAt.toISOString() : null,
          noShowReason: updatedBooking.noShowReason,
          noShowById: updatedBooking.noShowById,
          rooms: updatedBooking.bookingRooms.map((br) => ({
            id: br.room.id,
            roomNumber: br.room.roomNumber,
            name: br.room.name,
            stayStatus: br.stayStatus,
          })),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      }
    );
  }

  /**
   * Identifies and transitions expired PENDING booking holds to CANCELLED.
   * Idempotent and concurrency-safe.
   * @param {Date} [referenceTime=new Date()]
   */
  async expirePendingHolds(referenceTime = new Date()) {
    const expiredPendingBookings = await prisma.booking.findMany({
      where: {
        status: "PENDING",
        expiresAt: { lt: referenceTime },
        payments: {
          none: {
            status: "SUCCESS",
          },
        },
      },
      select: { id: true, bookingNumber: true },
    });

    if (expiredPendingBookings.length === 0) {
      return { expiredCount: 0, expiredBookingIds: [] };
    }

    const expiredBookingIds = expiredPendingBookings.map((b) => b.id);

    // Atomically transition status to CANCELLED and record expiration metadata
    const updateResult = await prisma.booking.updateMany({
      where: {
        id: { in: expiredBookingIds },
        status: "PENDING",
      },
      data: {
        status: "CANCELLED",
        cancelledAt: referenceTime,
        cancellationReason: "Reservation hold expired automatically due to payment timeout",
      },
    });

    logger.info(
      {
        event: "booking.holds.expired",
        count: updateResult.count,
        bookingIds: expiredBookingIds,
      },
      `Expired ${updateResult.count} unconfirmed booking holds`
    );

    return {
      expiredCount: updateResult.count,
      expiredBookingIds,
    };
  }
}

export const bookingService = new BookingService();
