import { prisma } from "../../config/prisma.js";
import { logger } from "../../utils/logger.js";

export class AvailabilityService {
  /**
   * Search date-based availability for physical rooms.
   * Public endpoint - returns available physical rooms for requested dates.
   *
   * A room is available only if:
   * 1. Status is ACTIVE.
   * 2. Matches lodgeId / roomTypeId if provided.
   * 3. Satisfies guest capacity requirements (maxAdults, maxChildren, maxOccupancy).
   * 4. Has no overlapping RoomBlock (maintenance).
   * 5. Has no overlapping inventory-consuming Booking (status PENDING, CONFIRMED, COMPLETED).
   *
   * @param {Object} queryParams
   */
  async getAvailability(queryParams) {
    const {
      checkIn,
      checkOut,
      adults,
      children,
      roomTypeId,
      lodgeId,
      page = 1,
      limit = 10,
    } = queryParams;

    const reqCheckIn = new Date(`${checkIn}T00:00:00.000Z`);
    const reqCheckOut = new Date(`${checkOut}T00:00:00.000Z`);

    const nights = Math.round(
      (reqCheckOut.getTime() - reqCheckIn.getTime()) / (1000 * 60 * 60 * 24)
    );

    const numAdults = adults !== undefined ? Number(adults) : undefined;
    const numChildren = children !== undefined ? Number(children) : undefined;
    const totalGuests = (numAdults || 0) + (numChildren || 0);

    const where = {
      // 1. Status rule: strictly ACTIVE for public booking
      status: "ACTIVE",

      // 2. Lodge filter if provided
      ...(lodgeId ? { lodgeId } : {}),

      // 3. RoomType filter if provided
      ...(roomTypeId
        ? {
            roomType: {
              OR: [{ id: roomTypeId }, { slug: roomTypeId }],
            },
          }
        : {}),

      // 4. Capacity filters
      ...(numAdults !== undefined ? { maxAdults: { gte: numAdults } } : {}),
      ...(numChildren !== undefined ? { maxChildren: { gte: numChildren } } : {}),
      ...(totalGuests > 0 ? { maxOccupancy: { gte: totalGuests } } : {}),

      // 5. Exclude rooms with overlapping RoomBlocks (maintenance)
      // Half-open interval overlap: block.startDate < reqCheckOut AND block.endDate > reqCheckIn
      roomBlocks: {
        none: {
          startDate: { lt: reqCheckOut },
          endDate: { gt: reqCheckIn },
        },
      },

      // 6. Exclude rooms with overlapping inventory-consuming Bookings
      // Inventory-consuming statuses: CONFIRMED, COMPLETED, or unexpired PENDING hold
      bookingRooms: {
        none: {
          booking: {
            checkInDate: { lt: reqCheckOut },
            checkOutDate: { gt: reqCheckIn },
            OR: [
              { status: { in: ["CONFIRMED", "COMPLETED"] } },
              {
                status: "PENDING",
                OR: [
                  { expiresAt: null },
                  { expiresAt: { gt: new Date() } },
                ],
              },
            ],
          },
        },
      },
    };

    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Math.min(Math.max(1, Number(limit) || 10), 100);
    const skip = (currentPage - 1) * currentLimit;

    const [totalItems, rawRooms] = await Promise.all([
      prisma.room.count({ where }),
      prisma.room.findMany({
        where,
        skip,
        take: currentLimit,
        include: {
          roomType: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          amenities: {
            include: {
              amenity: {
                select: {
                  id: true,
                  name: true,
                  icon: true,
                },
              },
            },
          },
          images: {
            orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
            select: {
              id: true,
              url: true,
              isPrimary: true,
              sortOrder: true,
            },
          },
        },
        orderBy: [{ roomType: { name: "asc" } }, { roomNumber: "asc" }],
      }),
    ]);

    // Format response rooms
    const formattedRooms = rawRooms.map((room) => {
      const pricePerNightNum = Number(room.pricePerNight);
      const estimatedSubtotal = Number((pricePerNightNum * nights).toFixed(2));

      const primaryImage = room.images.find((img) => img.isPrimary) || room.images[0] || null;
      const amenitiesList = room.amenities.map((ra) => ra.amenity);

      return {
        id: room.id,
        lodgeId: room.lodgeId,
        roomTypeId: room.roomTypeId,
        roomNumber: room.roomNumber,
        name: room.name,
        description: room.description,
        pricePerNight: pricePerNightNum,
        estimatedSubtotal,
        maxAdults: room.maxAdults,
        maxChildren: room.maxChildren,
        maxOccupancy: room.maxOccupancy,
        bedConfiguration: room.bedConfiguration,
        floor: room.floor,
        status: room.status,
        roomType: room.roomType,
        primaryImage: primaryImage
          ? {
              id: primaryImage.id,
              url: primaryImage.url,
              isPrimary: primaryImage.isPrimary,
            }
          : null,
        amenities: amenitiesList,
      };
    });

    const totalPages = Math.ceil(totalItems / currentLimit) || 1;

    logger.info(
      {
        event: "availability.search",
        checkIn,
        checkOut,
        nights,
        adults: numAdults || null,
        children: numChildren !== undefined ? numChildren : null,
        roomTypeId: roomTypeId || null,
        foundRooms: totalItems,
      },
      `Availability search completed for ${checkIn} to ${checkOut} (${totalItems} rooms available)`
    );

    return {
      search: {
        checkIn,
        checkOut,
        nights,
        adults: numAdults || null,
        children: numChildren !== undefined ? numChildren : null,
        roomTypeId: roomTypeId || null,
        lodgeId: lodgeId || null,
      },
      rooms: formattedRooms,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalItems,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPrevPage: currentPage > 1,
      },
    };
  }
}

export const availabilityService = new AvailabilityService();
