import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";

export class ReviewService {
  /**
   * Creates a verified guest review for a completed booking
   */
  async createReview(user, data) {
    const { bookingId, rating, title, comment } = data;

    // 1. Fetch booking
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        review: true,
      },
    });

    if (!booking) {
      throw new AppError("Booking not found", 404);
    }

    // 2. Ownership check: Only the verified guest who booked may write a review
    if (booking.userId !== user.id) {
      throw new AppError("You are not authorized to review this booking", 403);
    }

    // 3. Stay Completion check: Must be COMPLETED or stayStatus === CHECKED_OUT
    const isCompleted = booking.status === "COMPLETED" || booking.stayStatus === "CHECKED_OUT";
    if (!isCompleted) {
      throw new AppError("Only completed stays can be reviewed", 400);
    }

    // 4. Duplicate review check
    if (booking.review) {
      throw new AppError("A review has already been submitted for this booking", 409);
    }

    // 5. Create Review
    const review = await prisma.review.create({
      data: {
        bookingId: booking.id,
        userId: user.id,
        rating,
        title: title ? title.trim() : null,
        comment: comment ? comment.trim() : null,
        isPublished: true,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        booking: { select: { id: true, bookingNumber: true, checkInDate: true, checkOutDate: true } },
      },
    });

    return review;
  }

  /**
   * Updates an existing review
   */
  async updateReview(user, reviewId, data) {
    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!existing) {
      throw new AppError("Review not found", 404);
    }

    // Only the authoring customer may edit their review content
    if (existing.userId !== user.id) {
      throw new AppError("You are not authorized to edit this review", 403);
    }

    const updateData = {};
    if (data.rating !== undefined) updateData.rating = data.rating;
    if (data.title !== undefined) updateData.title = data.title ? data.title.trim() : null;
    if (data.comment !== undefined) updateData.comment = data.comment ? data.comment.trim() : null;

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: updateData,
      include: {
        user: { select: { id: true, name: true } },
        booking: { select: { id: true, bookingNumber: true } },
      },
    });

    return updated;
  }

  /**
   * Deletes a review
   */
  async deleteReview(user, reviewId) {
    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!existing) {
      throw new AppError("Review not found", 404);
    }

    if (existing.userId !== user.id && user.role !== "ADMIN") {
      throw new AppError("You are not authorized to delete this review", 403);
    }

    await prisma.review.delete({
      where: { id: reviewId },
    });

    return { message: "Review deleted successfully" };
  }

  /**
   * Gets authenticated user's own reviews
   */
  async getUserReviews(userId) {
    const reviews = await prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        booking: {
          select: {
            id: true,
            bookingNumber: true,
            checkInDate: true,
            checkOutDate: true,
            bookingRooms: {
              include: {
                room: {
                  select: {
                    id: true,
                    name: true,
                    lodge: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    return reviews.map((r) => {
      const lodgeName = r.booking?.bookingRooms?.[0]?.room?.lodge?.name || "Our Lodge";
      return {
        id: r.id,
        bookingId: r.bookingId,
        bookingNumber: r.booking?.bookingNumber,
        lodgeName,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        isPublished: r.isPublished,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  }

  /**
   * Gets public published reviews for a lodge
   */
  async getLodgeReviews(lodgeId, queryParams) {
    const { page = 1, limit = 10, rating } = queryParams;

    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Math.min(Math.max(1, Number(limit) || 10), 50);
    const skip = (currentPage - 1) * currentLimit;

    const where = {
      isPublished: true,
      booking: {
        bookingRooms: {
          some: {
            room: {
              lodgeId,
            },
          },
        },
      },
    };

    if (rating && !isNaN(Number(rating))) {
      where.rating = Number(rating);
    }

    const [total, rawReviews] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
    ]);

    const formattedReviews = rawReviews.map((r) => {
      // Obfuscate customer display name for privacy (e.g. Samarth J. or Guest)
      const parts = (r.user?.name || "Guest").split(" ");
      const displayName = parts.length > 1 ? `${parts[0]} ${parts[1].charAt(0)}.` : parts[0];

      return {
        id: r.id,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        customerName: displayName,
        verifiedStay: true,
        createdAt: r.createdAt.toISOString(),
      };
    });

    return {
      reviews: formattedReviews,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalItems: total,
        totalPages: Math.ceil(total / currentLimit) || 1,
      },
    };
  }

  /**
   * Gets rating summary (average, count, star distribution) for a lodge
   */
  async getLodgeRatingSummary(lodgeId) {
    const where = {
      isPublished: true,
      booking: {
        bookingRooms: {
          some: {
            room: {
              lodgeId,
            },
          },
        },
      },
    };

    const reviews = await prisma.review.findMany({
      where,
      select: { rating: true },
    });

    const totalReviews = reviews.length;
    if (totalReviews === 0) {
      return {
        averageRating: 0,
        totalReviews: 0,
        starDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      };
    }

    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const averageRating = Number((sum / totalReviews).toFixed(1));

    const starDistribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      if (starDistribution[r.rating] !== undefined) {
        starDistribution[r.rating] += 1;
      }
    });

    return {
      averageRating,
      totalReviews,
      starDistribution,
    };
  }

  /**
   * Admin list all reviews for moderation
   */
  async getAdminReviews(queryParams) {
    const { page = 1, limit = 10, status, rating, search } = queryParams;

    const currentPage = Math.max(1, Number(page) || 1);
    const currentLimit = Math.min(Math.max(1, Number(limit) || 10), 50);
    const skip = (currentPage - 1) * currentLimit;

    const where = {};

    if (status === "PUBLISHED") {
      where.isPublished = true;
    } else if (status === "HIDDEN") {
      where.isPublished = false;
    }

    if (rating && !isNaN(Number(rating))) {
      where.rating = Number(rating);
    }

    if (search) {
      const term = search.trim();
      where.OR = [
        { comment: { contains: term } },
        { title: { contains: term } },
        { user: { name: { contains: term } } },
        { user: { email: { contains: term } } },
        { booking: { bookingNumber: { contains: term } } },
      ];
    }

    const [total, rawReviews] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        skip,
        take: currentLimit,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          booking: {
            select: {
              id: true,
              bookingNumber: true,
              bookingRooms: {
                include: {
                  room: { select: { name: true, lodge: { select: { name: true } } } },
                },
              },
            },
          },
        },
      }),
    ]);

    const formattedReviews = rawReviews.map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      bookingNumber: r.booking?.bookingNumber,
      lodgeName: r.booking?.bookingRooms?.[0]?.room?.lodge?.name || "Our Lodge",
      customerName: r.user?.name,
      customerEmail: r.user?.email,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      isPublished: r.isPublished,
      moderatedAt: r.moderatedAt ? r.moderatedAt.toISOString() : null,
      moderationReason: r.moderationReason,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      reviews: formattedReviews,
      pagination: {
        page: currentPage,
        limit: currentLimit,
        totalItems: total,
        totalPages: Math.ceil(total / currentLimit) || 1,
      },
    };
  }

  /**
   * Admin moderate (hide/restore) review
   */
  async moderateReview(adminId, reviewId, data) {
    const { isPublished, moderationReason } = data;

    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!existing) {
      throw new AppError("Review not found", 404);
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: {
        isPublished,
        moderatedAt: new Date(),
        moderatedById: adminId,
        moderationReason: moderationReason ? moderationReason.trim() : null,
      },
    });

    return updated;
  }
}

export const reviewService = new ReviewService();
