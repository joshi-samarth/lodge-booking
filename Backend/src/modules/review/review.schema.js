import { z } from "zod";

export const createReviewSchema = z.object({
  body: z.object({
    bookingId: z.string().min(1, "Booking ID is required"),
    rating: z.number().int().min(1, "Rating must be between 1 and 5").max(5, "Rating must be between 1 and 5"),
    title: z.string().max(100, "Title cannot exceed 100 characters").optional().nullable(),
    comment: z.string().min(3, "Review comment must be at least 3 characters").max(2000, "Review comment cannot exceed 2000 characters"),
  }),
});

export const updateReviewSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Review ID is required"),
  }),
  body: z.object({
    rating: z.number().int().min(1).max(5).optional(),
    title: z.string().max(100).optional().nullable(),
    comment: z.string().min(3).max(2000).optional(),
  }),
});

export const deleteReviewSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Review ID is required"),
  }),
});

export const getLodgeReviewsSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    rating: z.string().optional(),
  }),
});

export const getAdminReviewsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    status: z.enum(["PUBLISHED", "HIDDEN", "ALL"]).optional(),
    rating: z.string().optional(),
    search: z.string().optional(),
  }),
});

export const moderateReviewSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Review ID is required"),
  }),
  body: z.object({
    isPublished: z.boolean(),
    moderationReason: z.string().max(500).optional().nullable(),
  }),
});
