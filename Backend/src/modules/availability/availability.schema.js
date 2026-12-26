import { z } from "zod";

/**
 * Validates strict YYYY-MM-DD format and real calendar date (handles leap years, month length, etc.)
 * @param {string} dateStr
 * @returns {boolean}
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  // Create UTC Date object and verify component identity
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Returns today's YYYY-MM-DD in the specified timezone (default 'Asia/Kolkata')
 * @param {string} timeZone
 * @returns {string} YYYY-MM-DD
 */
export function getTodayDateString(timeZone = "Asia/Kolkata") {
  return new Date().toLocaleDateString("en-CA", { timeZone });
}

export const getAvailabilitySchema = z.object({
  query: z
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
      adults: z.preprocess(
        (val) => (val === "" || val === undefined ? undefined : Number(val)),
        z.number().int("Adults must be an integer").min(1, "Adults must be at least 1").optional()
      ),
      children: z.preprocess(
        (val) => (val === "" || val === undefined ? undefined : Number(val)),
        z.number().int("Children must be an integer").min(0, "Children cannot be negative").optional()
      ),
      roomIds: z.string().refine(value => {
        const ids = value.split(",");
        return ids.length <= 15 && ids.every(id => z.string().uuid().safeParse(id).success);
      }, "Select up to 15 valid room IDs").optional(),
      roomTypeId: z.string().trim().min(1, "Invalid roomTypeId").optional().nullable(),
      lodgeId: z.string().trim().min(1, "Invalid lodgeId").optional().nullable(),
      page: z.preprocess(
        (val) => (val === "" || val === undefined ? 1 : Number(val)),
        z.number().int("Page must be an integer").min(1, "Page must be at least 1").default(1)
      ),
      limit: z.preprocess(
        (val) => (val === "" || val === undefined ? 10 : Number(val)),
        z.number().int("Limit must be an integer").min(1, "Limit must be at least 1").max(100, "Limit cannot exceed 100").default(10)
      ),
    })
    .superRefine((data, ctx) => {
      const { checkIn, checkOut } = data;

      if (!isValidCalendarDate(checkIn) || !isValidCalendarDate(checkOut)) {
        return; // Individual field refinements handle format errors
      }

      // Check-out must be strictly after check-in
      if (checkOut <= checkIn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Check-out date must be strictly after check-in date",
          path: ["checkOut"],
        });
        return;
      }

      // Past check-in validation relative to lodge timezone (Asia/Kolkata)
      const todayStr = getTodayDateString("Asia/Kolkata");
      if (checkIn < todayStr) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Check-in date cannot be in the past",
          path: ["checkIn"],
        });
      }

      // Maximum stay duration (30 nights)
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
