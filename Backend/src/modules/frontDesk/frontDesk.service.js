import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { isUuid } from "../../utils/validators.js";
import { logger } from "../../utils/logger.js";
import { notificationOutboxService } from "../../services/notificationOutbox.service.js";
import { allocateGuestsToRooms, isRetryableTransactionError } from "../booking/booking.service.js";
import { ROLES, WALK_IN_GUEST_EMAIL, isStaff } from "../../utils/roles.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toPaise(amount) {
  return Math.round(Number(amount) * 100);
}

function newBookingNumber() {
  return `BK-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

/**
 * Finds the account a front-desk booking belongs to.
 *  - With an email: the guest's existing CUSTOMER account, or a new passwordless one they can claim later by
 *    registering (or resetting the password) with that email. Staff emails are refused so a booking can never be
 *    attached to an admin/receptionist account.
 *  - Without an email: the shared, inactive walk-in account (it can never log in).
 */
async function resolveGuestAccount(tx, { guestName, guestPhone, guestEmail }) {
  if (!guestEmail) {
    return tx.user.upsert({
      where: { email: WALK_IN_GUEST_EMAIL },
      update: {},
      create: {
        name: "Walk-in Guest",
        email: WALK_IN_GUEST_EMAIL,
        passwordHash: null,
        role: ROLES.CUSTOMER,
        emailVerified: false,
        isActive: false,
      },
    });
  }

  const account = await tx.user.upsert({
    where: { email: guestEmail },
    update: {},
    create: {
      name: guestName,
      email: guestEmail,
      phone: guestPhone,
      passwordHash: null,
      role: ROLES.CUSTOMER,
      emailVerified: false,
      authProvider: "LOCAL",
    },
  });

  if (account.role !== ROLES.CUSTOMER) {
    throw new AppError("This email belongs to a staff account. Use the guest's own email address.", 400);
  }
  return account;
}

export class FrontDeskService {
  /**
   * Books rooms for a guest at the front desk (walk-in or phone booking).
   *
   * Unlike the online flow there is no unpaid hold: the rooms are confirmed straight away. The payment is either
   * recorded in the same transaction (PAY_NOW: cash / UPI / card / bank transfer) or collected later
   * (PAY_LATER, see recordDeskPayment); check-out is refused until it is paid.
   * Inventory checks use the same row locks as online bookings, so the desk and the website can never double-book.
   */
  async createWalkInBooking(staffUser, input) {
    if (!isStaff(staffUser)) {
      throw new AppError("Only front desk staff can create walk-in bookings", 403);
    }

    const {
      checkIn,
      checkOut,
      roomIds,
      guestCount,
      guestName,
      guestPhone,
      guestEmail,
      specialRequest,
      paymentMode,
      paymentMethod,
      paymentReference,
    } = input;

    if (roomIds.some((id) => !isUuid(id))) {
      throw new AppError("One or more selected rooms do not exist", 404);
    }

    const reqCheckIn = new Date(`${checkIn}T00:00:00.000Z`);
    const reqCheckOut = new Date(`${checkOut}T00:00:00.000Z`);
    const nights = Math.round((reqCheckOut.getTime() - reqCheckIn.getTime()) / MS_PER_DAY);
    const sortedRoomIds = [...roomIds].sort();
    const payNow = paymentMode === "PAY_NOW";

    const MAX_RETRIES = 3;
    for (let attempt = 1; ; attempt += 1) {
      try {
        const result = await prisma.$transaction(
          async (tx) => {
            const now = new Date();

            for (const roomId of sortedRoomIds) {
              await tx.$executeRaw`SELECT id FROM "Room" WHERE id = ${roomId}::uuid FOR UPDATE`;
            }

            const rooms = await tx.room.findMany({
              where: { id: { in: sortedRoomIds } },
              include: { roomType: { select: { id: true, name: true, slug: true } } },
            });
            if (rooms.length !== sortedRoomIds.length) {
              throw new AppError("One or more selected rooms do not exist", 404);
            }

            const inactiveRoom = rooms.find((r) => r.status !== "ACTIVE");
            if (inactiveRoom) {
              throw new AppError(`Room ${inactiveRoom.roomNumber} is currently not available for booking`, 400);
            }

            const totalCapacity = rooms.reduce((sum, r) => sum + r.maxOccupancy, 0);
            if (totalCapacity < guestCount) {
              throw new AppError(
                `Selected rooms hold at most ${totalCapacity} guests, not enough for ${guestCount}`,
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
                "One or more selected rooms are blocked for maintenance during these dates",
                409,
                "ROOM_NOT_AVAILABLE"
              );
            }

            // Confirmed stays and live online holds both keep the room taken
            const overlappingBooking = await tx.bookingRoom.findFirst({
              where: {
                roomId: { in: sortedRoomIds },
                booking: {
                  checkInDate: { lt: reqCheckOut },
                  checkOutDate: { gt: reqCheckIn },
                  OR: [
                    { status: { in: ["CONFIRMED", "COMPLETED"] } },
                    { status: "PENDING", expiresAt: { gt: now } },
                  ],
                },
              },
            });
            if (overlappingBooking) {
              throw new AppError(
                "One or more selected rooms are no longer available for these dates",
                409,
                "ROOM_NOT_AVAILABLE"
              );
            }

            const guestAccount = await resolveGuestAccount(tx, { guestName, guestPhone, guestEmail });

            let subtotal = new Prisma.Decimal(0);
            const guestAllocation = allocateGuestsToRooms(rooms, guestCount);
            const bookingRoomsData = rooms.map((room) => {
              const price = new Prisma.Decimal(room.pricePerNight.toString());
              subtotal = subtotal.add(price.mul(nights));
              const { adults, children } = guestAllocation.get(room.id);
              return { roomId: room.id, pricePerNight: price, adults, children };
            });

            const lodge = await tx.lodge.findUnique({
              where: { id: rooms[0].lodgeId },
              include: { cancellationRules: { orderBy: { minHoursBeforeCheckIn: "desc" } } },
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

            const contactEmail = guestEmail || "";
            const booking = await tx.booking.create({
              data: {
                bookingNumber: newBookingNumber(),
                userId: guestAccount.id,
                contactName: guestName,
                contactPhone: guestPhone,
                contactEmail,
                checkInDate: reqCheckIn,
                checkOutDate: reqCheckOut,
                status: "CONFIRMED",
                confirmedAt: now,
                source: "WALK_IN",
                createdById: staffUser.id,
                subtotal,
                totalAmount: subtotal,
                specialRequest: specialRequest ? specialRequest.trim() : null,
                expiresAt: null,
                cancellationPolicySnapshot: policySnapshot,
              },
            });

            await tx.bookingRoom.createMany({
              data: bookingRoomsData.map((br) => ({ ...br, bookingId: booking.id })),
            });

            let payment = null;
            if (payNow) {
              payment = await tx.payment.create({
                data: {
                  bookingId: booking.id,
                  amount: subtotal,
                  method: paymentMethod,
                  status: "SUCCESS",
                  referenceNumber: paymentReference ? paymentReference.trim() : null,
                  collectedById: staffUser.id,
                  capturedAt: now,
                },
              });
            }

            // Skipped automatically when the guest gave no email (see notificationOutboxService.enqueueEvent)
            await notificationOutboxService.enqueueEvent(
              {
                eventType: "BOOKING_CONFIRMED",
                aggregateType: "BOOKING",
                aggregateId: booking.id,
                recipientEmail: contactEmail,
                payload: {
                  bookingId: booking.id,
                  bookingNumber: booking.bookingNumber,
                  customerName: guestName,
                  checkInDate: booking.checkInDate,
                  checkOutDate: booking.checkOutDate,
                  totalAmount: booking.totalAmount,
                },
                deduplicationKey: `BOOKING_CONFIRMED:${booking.id}`,
              },
              tx
            );
            const reminderAt = new Date(reqCheckIn.getTime() - MS_PER_DAY);
            if (reminderAt > now) {
              await notificationOutboxService.enqueueEvent(
                {
                  eventType: "ARRIVAL_REMINDER",
                  aggregateType: "BOOKING",
                  aggregateId: booking.id,
                  recipientEmail: contactEmail,
                  payload: {
                    bookingId: booking.id,
                    bookingNumber: booking.bookingNumber,
                    customerName: guestName,
                    checkInDate: booking.checkInDate,
                    checkOutDate: booking.checkOutDate,
                  },
                  deduplicationKey: `ARRIVAL_REMINDER:${booking.id}`,
                  nextAttemptAt: reminderAt,
                },
                tx
              );
            }

            return {
              id: booking.id,
              bookingNumber: booking.bookingNumber,
              status: booking.status,
              source: booking.source,
              paymentState: payment ? "PAID" : "PAY_AT_DESK",
              guestAccountLinked: Boolean(guestEmail),
              contactName: booking.contactName,
              contactPhone: booking.contactPhone,
              contactEmail: booking.contactEmail || null,
              checkIn,
              checkOut,
              nights,
              guestCount,
              totalAmount: Number(subtotal.toFixed(2)),
              payment: payment
                ? {
                    id: payment.id,
                    method: payment.method,
                    amount: Number(payment.amount),
                    referenceNumber: payment.referenceNumber,
                  }
                : null,
              rooms: rooms.map((room) => ({
                id: room.id,
                roomNumber: room.roomNumber,
                name: room.name,
                pricePerNight: Number(room.pricePerNight),
                roomType: room.roomType,
              })),
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10000 }
        );

        logger.info(
          {
            event: "frontdesk.booking.created",
            bookingId: result.id,
            bookingNumber: result.bookingNumber,
            staffId: staffUser.id,
            staffRole: staffUser.role,
            paymentState: result.paymentState,
            paymentMethod: result.payment?.method || null,
          },
          `Front-desk booking ${result.bookingNumber} created`
        );
        return result;
      } catch (err) {
        if (err instanceof AppError) throw err;
        // P2002: two desks created the same new guest account at once; on retry the account exists
        if ((isRetryableTransactionError(err) || err?.code === "P2002") && attempt < MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, 50 * attempt + Math.floor(Math.random() * 25)));
          continue;
        }
        throw err;
      }
    }
  }

  /**
   * Records the payment for a front-desk booking that was taken as "pay later".
   * Full payment only (amount must equal the booking total), recorded once: the Booking row lock makes two
   * receptionists pressing the button at the same time produce one payment, not two.
   */
  async recordDeskPayment(staffUser, bookingId, { method, amount, referenceNumber }) {
    if (!isStaff(staffUser)) {
      throw new AppError("Only front desk staff can record desk payments", 403);
    }
    if (!isUuid(bookingId)) {
      throw new AppError("Booking not found", 404);
    }

    const payment = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { payments: { where: { status: "SUCCESS" }, select: { id: true } } },
      });

      if (!booking) {
        throw new AppError("Booking not found", 404);
      }
      if (booking.source !== "WALK_IN") {
        throw new AppError("Desk payments can only be recorded for front-desk bookings. Online bookings are paid online.", 400);
      }
      if (booking.status === "CANCELLED") {
        throw new AppError("Cannot record a payment for a cancelled booking", 400);
      }
      if (booking.stayStatus === "NO_SHOW") {
        throw new AppError("Cannot record a payment for a no-show booking", 400);
      }
      if (booking.payments.length > 0) {
        throw new AppError("This booking has already been paid", 409);
      }
      if (toPaise(amount) !== toPaise(booking.totalAmount)) {
        throw new AppError(
          `Amount must equal the booking total of ₹${Number(booking.totalAmount).toFixed(2)} (partial payments are not supported)`,
          400
        );
      }

      return tx.payment.create({
        data: {
          bookingId,
          amount: booking.totalAmount,
          method,
          status: "SUCCESS",
          referenceNumber: referenceNumber ? referenceNumber.trim() : null,
          collectedById: staffUser.id,
          capturedAt: new Date(),
        },
      });
    });

    logger.info(
      { event: "frontdesk.payment.recorded", bookingId, paymentId: payment.id, method, staffId: staffUser.id, staffRole: staffUser.role },
      `Desk ${method} payment recorded for booking ${bookingId}`
    );

    return {
      id: payment.id,
      bookingId,
      method: payment.method,
      amount: Number(payment.amount),
      referenceNumber: payment.referenceNumber,
      status: payment.status,
      capturedAt: payment.capturedAt.toISOString(),
    };
  }
}

export const frontDeskService = new FrontDeskService();
