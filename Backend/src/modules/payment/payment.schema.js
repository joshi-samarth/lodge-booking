import { z } from "zod";

export const createPaymentOrderSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    razorpay_order_id: z.string().trim().min(1, "razorpay_order_id is required"),
    razorpay_payment_id: z.string().trim().min(1, "razorpay_payment_id is required"),
    razorpay_signature: z.string().trim().min(1, "razorpay_signature is required"),
  }),
});

export const webhookSchema = z.object({
  body: z.object({
    event: z.string().min(1, "Event is required"),
  }).passthrough(),
});

export const adminRefundSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      discretionary: z.boolean().optional(),
      payoutReference: z.string().trim().min(1).max(150).optional(),
      amount: z.coerce.number().positive("Refund amount must be positive").optional(),
      reason: z.string().trim().max(500, "Reason cannot exceed 500 characters").optional().nullable(),
    })
    .optional(),
});

export const reconcileSchema = z.object({
  body: z
    .object({
      bookingId: z.string().trim().optional(),
      lookupOnly: z.boolean().optional(),
    })
    .optional(),
});
