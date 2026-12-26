import { z } from "zod";
import { isValidCalendarDate, getTodayDateString } from "../availability/availability.schema.js";

// Phone regex supporting Indian 10-digit mobile (6-9 followed by 9 digits) and international E.164 (+1 to 15 digits)
const phoneRegex = /^(\+?[1-9]\d{6,14}|[6-9]\d{9})$/;

export const createBookingSchema = z.object({
  body: z
    .object({
      checkIn: z
        .string({ required_error: "checkIn date is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid checkIn date format or impossible calendar date (YYYY-MM-DD required)",
        }),
      checkOut: z
        .string({ required_error: "checkOut date is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid checkOut date format or impossible calendar date (YYYY-MM-DD required)",
        }),
      acceptedPolicy: z.object({
        lodgeId: z.string().uuid(),
        checkInTime: z.string(),
        rules: z.array(z.object({
          minHoursBeforeCheckIn: z.number().int(),
          refundPercentage: z.number(),
        })),
      }).optional(),
      roomIds: z
        .array(z.string().trim().min(1, "Room ID cannot be empty"), {
          required_error: "roomIds array is required",
        })
        .min(1, "At least one room ID must be selected")
        .max(15, "Cannot book more than 15 rooms in a single transaction")
        .refine((arr) => new Set(arr).size === arr.length, {
          message: "Duplicate room IDs are not allowed",
        }),
      guestCount: z.coerce
        .number({ required_error: "guestCount is required" })
        .int("Guest count must be an integer")
        .min(1, "Guest count must be at least 1"),
      contactName: z.string().trim().min(1, "Contact name cannot be empty").optional().nullable(),
      contactPhone: z
        .string({ message: "Contact phone must be a string" })
        .trim()
        .min(1, "Contact phone cannot be empty")
        .refine(
          (val) => !val || phoneRegex.test(val.replace(/[\s-]/g, "")),
          { message: "Invalid contact phone number format" }
        )
        .optional()
        .nullable(),
      contactEmail: z.string().trim().email("Invalid contact email format").optional().nullable(),
      specialRequest: z.string().trim().max(1000, "Special request cannot exceed 1000 characters").optional().nullable(),
    })
    .superRefine((data, ctx) => {
      const { checkIn, checkOut } = data;

      if (!isValidCalendarDate(checkIn) || !isValidCalendarDate(checkOut)) {
        return;
      }

      if (checkOut <= checkIn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Check-out date must be strictly after check-in date",
          path: ["checkOut"],
        });
        return;
      }

      const todayStr = getTodayDateString("Asia/Kolkata");
      if (checkIn < todayStr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Check-in date cannot be in the past",
          path: ["checkIn"],
        });
      }

      const inDate = new Date(`${checkIn}T00:00:00.000Z`);
      const outDate = new Date(`${checkOut}T00:00:00.000Z`);
      const diffMs = outDate.getTime() - inDate.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays > 30) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Maximum stay duration is 30 nights",
          path: ["checkOut"],
        });
      }
    }),
});

export const getUserBookingsSchema = z.object({
  query: z.object({
    page: z.preprocess(
      (val) => (val === "" || val === undefined ? 1 : Number(val)),
      z.number().int().min(1, "Page must be at least 1").default(1)
    ),
    limit: z.preprocess(
      (val) => (val === "" || val === undefined ? 10 : Number(val)),
      z.number().int().min(1, "Limit must be at least 1").max(50, "Limit cannot exceed 50").default(10)
    ),
    status: z
      .enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"], {
        errorMap: () => ({ message: "Invalid booking status filter" }),
      })
      .optional(),
  }),
});

export const getAdminBookingsSchema = z.object({
  query: z.object({
    page: z.preprocess(
      (val) => (val === "" || val === undefined ? 1 : Number(val)),
      z.number().int().min(1, "Page must be at least 1").default(1)
    ),
    limit: z.preprocess(
      (val) => (val === "" || val === undefined ? 10 : Number(val)),
      z.number().int().min(1, "Limit must be at least 1").max(50, "Limit cannot exceed 50").default(10)
    ),
    status: z
      .enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"], {
        errorMap: () => ({ message: "Invalid booking status filter" }),
      })
      .optional(),
    stayStatus: z
      .enum(["NOT_CHECKED_IN", "CHECKED_IN", "CHECKED_OUT", "NO_SHOW"], {
        errorMap: () => ({ message: "Invalid stay status filter" }),
      })
      .optional(),
    filter: z
      .enum(["todayArrivals", "todayDepartures", "currentlyCheckedIn", "noShows", "manualPayouts"], {
        errorMap: () => ({ message: "Invalid operational filter" }),
      })
      .optional(),
    search: z.string().trim().optional(),
    source: z
      .enum(["ONLINE", "WALK_IN"], {
        errorMap: () => ({ message: "Invalid booking source filter" }),
      })
      .optional(),
  }),
});

export const getBookingDetailsSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
});

export const cancelBookingSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      reason: z.string().trim().max(500, "Cancellation reason cannot exceed 500 characters").optional().nullable(),
      amount: z.coerce.number().optional().nullable(),
      refundAmount: z.coerce.number().optional().nullable(),
    })
    .optional()
    .nullable(),
});

export const checkInBookingSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      roomIds: z
        .array(z.string().trim().min(1, "Room ID cannot be empty"))
        .min(1, "At least one room ID must be specified")
        .optional()
        .nullable(),
    })
    .optional()
    .nullable(),
});

export const checkOutBookingSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      roomIds: z
        .array(z.string().trim().min(1, "Room ID cannot be empty"))
        .min(1, "At least one room ID must be specified")
        .optional()
        .nullable(),
    })
    .optional()
    .nullable(),
});

export const noShowBookingSchema = z.object({
  params: z.object({
    bookingId: z.string().trim().min(1, "Booking ID is required"),
  }),
  body: z
    .object({
      reason: z.string().trim().max(500, "No-show reason cannot exceed 500 characters").optional().nullable(),
    })
    .optional()
    .nullable(),
});
