import { z } from "zod";
import { isValidCalendarDate, getTodayDateString } from "../availability/availability.schema.js";
import { OFFLINE_PAYMENT_METHODS } from "../../utils/roles.js";

// Indian 10-digit mobile or international E.164 (same rule as online bookings)
const phoneRegex = /^(\+?[1-9]\d{6,14}|[6-9]\d{9})$/;

const paymentMethodSchema = z.enum(OFFLINE_PAYMENT_METHODS, {
  errorMap: () => ({ message: `Payment method must be one of: ${OFFLINE_PAYMENT_METHODS.join(", ")}` }),
});

const referenceSchema = z
  .string()
  .trim()
  .max(100, "Payment reference cannot exceed 100 characters")
  .optional()
  .nullable();

/** Card, UPI and bank payments must carry a reference so the money can be traced; cash may not have one. */
function requireReferenceForNonCash(method, reference, ctx, path) {
  if (method && method !== "CASH" && !(reference && reference.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "A transaction / reference number is required for UPI, card and bank payments",
      path,
    });
  }
}

export const createWalkInBookingSchema = z.object({
  body: z
    .object({
      checkIn: z
        .string({ required_error: "checkIn date is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), { message: "Invalid checkIn date (YYYY-MM-DD required)" }),
      checkOut: z
        .string({ required_error: "checkOut date is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), { message: "Invalid checkOut date (YYYY-MM-DD required)" }),
      roomIds: z
        .array(z.string().trim().min(1, "Room ID cannot be empty"), { required_error: "roomIds array is required" })
        .min(1, "Select at least one room")
        .max(15, "Cannot book more than 15 rooms in one booking")
        .refine((arr) => new Set(arr).size === arr.length, { message: "Duplicate room IDs are not allowed" }),
      guestCount: z.coerce
        .number({ required_error: "guestCount is required" })
        .int("Guest count must be an integer")
        .min(1, "Guest count must be at least 1"),
      guestName: z.string({ required_error: "Guest name is required" }).trim().min(2, "Guest name is required").max(120),
      guestPhone: z
        .string({ required_error: "Guest phone is required" })
        .trim()
        .refine((val) => phoneRegex.test(val.replace(/[\s-]/g, "")), { message: "Invalid guest phone number" }),
      guestEmail: z
        .string()
        .trim()
        .toLowerCase()
        .email("Invalid guest email")
        .optional()
        .nullable()
        .or(z.literal("").transform(() => null)),
      specialRequest: z.string().trim().max(1000, "Special request cannot exceed 1000 characters").optional().nullable(),
      // PAY_NOW records the payment immediately; PAY_LATER confirms the rooms and the payment is taken later
      paymentMode: z.enum(["PAY_NOW", "PAY_LATER"], {
        errorMap: () => ({ message: "paymentMode must be PAY_NOW or PAY_LATER" }),
      }),
      paymentMethod: paymentMethodSchema.optional().nullable(),
      paymentReference: referenceSchema,
    })
    .superRefine((data, ctx) => {
      const { checkIn, checkOut } = data;
      if (isValidCalendarDate(checkIn) && isValidCalendarDate(checkOut)) {
        if (checkOut <= checkIn) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Check-out must be after check-in", path: ["checkOut"] });
        }
        if (checkIn < getTodayDateString("Asia/Kolkata")) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Check-in date cannot be in the past", path: ["checkIn"] });
        }
        const nights = Math.round(
          (new Date(`${checkOut}T00:00:00.000Z`) - new Date(`${checkIn}T00:00:00.000Z`)) / (1000 * 60 * 60 * 24)
        );
        if (nights > 30) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Maximum stay duration is 30 nights", path: ["checkOut"] });
        }
      }

      if (data.paymentMode === "PAY_NOW") {
        if (!data.paymentMethod) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Choose how the guest paid", path: ["paymentMethod"] });
        }
        requireReferenceForNonCash(data.paymentMethod, data.paymentReference, ctx, ["paymentReference"]);
      }
    }),
});

export const recordDeskPaymentSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      method: paymentMethodSchema,
      // The amount the receptionist actually collected; must equal the booking total (no partial payments)
      amount: z.coerce.number({ required_error: "amount is required" }).positive("Amount must be positive"),
      referenceNumber: referenceSchema,
    })
    .superRefine((data, ctx) => requireReferenceForNonCash(data.method, data.referenceNumber, ctx, ["referenceNumber"])),
});
