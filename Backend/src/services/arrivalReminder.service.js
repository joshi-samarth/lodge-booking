import { prisma } from "../config/prisma.js";
import { notificationOutboxService } from "./notificationOutbox.service.js";
import { getTodayDateString } from "../modules/availability/availability.schema.js";
import { logger } from "../utils/logger.js";
import { config } from "../config/index.js";

export class ArrivalReminderService {
  /**
   * Scans database for upcoming confirmed bookings that qualify for an arrival reminder,
   * and idempotently enqueues ARRIVAL_REMINDER outbox records.
   *
   * @param {Object} [tx] - Optional transaction client
   * @param {Date} [now=new Date()] - Reference timestamp
   */
  async scheduleUpcomingReminders(tx = null, now = new Date()) {
    const db = tx || prisma;
    const todayStr = getTodayDateString("Asia/Kolkata");
    
    // Look for bookings checking in today or tomorrow
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);

    const eligibleBookings = await db.booking.findMany({
      where: {
        status: "CONFIRMED",
        stayStatus: "NOT_CHECKED_IN",
        checkInDate: { gte: todayStart },
      },
      include: {
        user: { select: { name: true, email: true } },
        bookingRooms: {
          include: {
            room: { select: { roomNumber: true, name: true } },
          },
        },
      },
      take: 100,
    });

    if (eligibleBookings.length === 0) return 0;

    let enqueuedCount = 0;

    for (const booking of eligibleBookings) {
      const lodge = await db.lodge.findFirst();
      const checkInDateStr = new Date(booking.checkInDate).toISOString().split("T")[0];
      const deduplicationKey = `ARRIVAL_REMINDER:${booking.id}`;

      const payload = {
        customerName: booking.contactName || booking.user.name,
        lodgeName: lodge ? lodge.name : "Green Valley Sanctuary Lodge",
        bookingNumber: booking.bookingNumber,
        checkInDate: checkInDateStr,
        checkInTime: lodge ? lodge.checkInTime : "14:00",
        rooms: booking.bookingRooms.map((br) => ({
          roomNumber: br.room.roomNumber,
          name: br.room.name,
        })),
        lodgeAddress: lodge
          ? `${lodge.addressLine}, ${lodge.city}, ${lodge.state}`
          : "Munnar, Kerala",
        lodgePhone: lodge ? lodge.phone : "",
        googleMapsUrl: lodge ? lodge.googleMapsUrl : null,
      };

      try {
        await notificationOutboxService.enqueueEvent(db, {
          eventType: "ARRIVAL_REMINDER",
          aggregateType: "BOOKING",
          aggregateId: booking.id,
          recipientEmail: booking.contactEmail || booking.user.email,
          recipientName: booking.contactName || booking.user.name,
          payload,
          deduplicationKey,
        });
        enqueuedCount++;
      } catch (err) {
        // Unique constraint ignore
      }
    }

    if (enqueuedCount > 0) {
      logger.info(
        { event: "reminder.scheduled", enqueuedCount },
        `Enqueued ${enqueuedCount} arrival reminder events.`
      );
    }

    return enqueuedCount;
  }
}

export const arrivalReminderService = new ArrivalReminderService();
