import { z } from "zod";
import { isValidCalendarDate } from "../availability/availability.schema.js";

/**
 * Common date range validator helper.
 * Enforces YYYY-MM-DD format, valid calendar date, endDate >= startDate,
 * and maximum reporting window of 366 days.
 */
function applyDateRangeRefinements(schema) {
  return schema
    .refine((data) => data.endDate >= data.startDate, {
      message: "End date cannot be earlier than start date",
      path: ["endDate"],
    })
    .refine(
      (data) => {
        const start = new Date(`${data.startDate}T00:00:00.000Z`);
        const end = new Date(`${data.endDate}T00:00:00.000Z`);
        const diffMs = end.getTime() - start.getTime();
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        return diffDays <= 366;
      },
      {
        message: "Reporting date range cannot exceed 366 days",
        path: ["endDate"],
      }
    );
}

/**
 * Validates date ranges and transforms reporting period parameters.
 * Enforces maximum reporting window of 366 days.
 */
export const analyticsQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
    })
  ),
});

/**
 * Validation schema for time-series trend reporting (revenue & booking trends).
 * Supports granularity: 'day' | 'week' | 'month' (default: 'day').
 */
export const analyticsTrendsQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      granularity: z
        .enum(["day", "week", "month"], {
          errorMap: () => ({ message: "granularity must be 'day', 'week', or 'month'" }),
        })
        .default("day"),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
    })
  ),
});

/**
 * Validation schema for Room Performance reporting.
 * Supports viewing room types, physical rooms, or both, with sorting options.
 */
export const roomPerformanceQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
      view: z
        .enum(["all", "room-types", "rooms"], {
          errorMap: () => ({ message: "view must be 'all', 'room-types', or 'rooms'" }),
        })
        .default("all"),
      sortBy: z
        .enum(["occupancy", "roomNumber", "name", "revenue"], {
          errorMap: () => ({ message: "sortBy must be 'occupancy', 'roomNumber', 'name', or 'revenue'" }),
        })
        .default("occupancy"),
      sortOrder: z
        .enum(["asc", "desc"], {
          errorMap: () => ({ message: "sortOrder must be 'asc' or 'desc'" }),
        })
        .default("desc"),
    })
  ),
});

/**
 * Validation schema for Cancellation Reporting.
 */
export const cancellationReportQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      granularity: z
        .enum(["day", "week", "month"], {
          errorMap: () => ({ message: "granularity must be 'day', 'week', or 'month'" }),
        })
        .default("day"),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
    })
  ),
});

/**
 * Validation schema for Refund Reporting.
 */
export const refundReportQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      granularity: z
        .enum(["day", "week", "month"], {
          errorMap: () => ({ message: "granularity must be 'day', 'week', or 'month'" }),
        })
        .default("day"),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
    })
  ),
});

/**
 * Validation schema for CSV Export endpoint.
 */
export const analyticsExportQuerySchema = z.object({
  query: applyDateRangeRefinements(
    z.object({
      reportType: z.enum(
        ["revenue", "bookings", "room-performance", "cancellations", "refunds"],
        {
          errorMap: () => ({
            message: "reportType must be one of: 'revenue', 'bookings', 'room-performance', 'cancellations', 'refunds'",
          }),
        }
      ),
      startDate: z
        .string({ required_error: "startDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid startDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      endDate: z
        .string({ required_error: "endDate is required" })
        .trim()
        .refine((val) => isValidCalendarDate(val), {
          message: "Invalid endDate format or impossible calendar date (YYYY-MM-DD required)",
        }),
      granularity: z
        .enum(["day", "week", "month"], {
          errorMap: () => ({ message: "granularity must be 'day', 'week', or 'month'" }),
        })
        .default("day"),
      lodgeId: z
        .string()
        .trim()
        .min(1, "lodgeId cannot be empty")
        .optional(),
      roomTypeId: z
        .string()
        .trim()
        .min(1, "roomTypeId cannot be empty")
        .optional(),
    })
  ),
});

/**
 * Computes exact boundaries for transaction timestamps and stay-date night intervals.
 * Default timezone: 'Asia/Kolkata' (+05:30)
 *
 * @param {string} startDateStr - YYYY-MM-DD
 * @param {string} endDateStr - YYYY-MM-DD
 * @param {string} [timeZone='Asia/Kolkata']
 */
export function parseAnalyticsDates(startDateStr, endDateStr, timeZone = "Asia/Kolkata") {
  // Stay window: hotel [checkIn, checkOut) night interval
  const stayStartDate = new Date(`${startDateStr}T00:00:00.000Z`);
  const stayEndDate = new Date(`${endDateStr}T00:00:00.000Z`);

  const stayNightsCount = Math.max(
    0,
    Math.round((stayEndDate.getTime() - stayStartDate.getTime()) / (1000 * 60 * 60 * 24))
  );

  // Transaction window: inclusive local day in lodge timezone
  // For Asia/Kolkata (+05:30)
  const tzOffset = "+05:30";
  const transactionStart = new Date(`${startDateStr}T00:00:00${tzOffset}`);
  const transactionEnd = new Date(`${endDateStr}T23:59:59.999${tzOffset}`);

  return {
    startDateStr,
    endDateStr,
    timeZone,
    stayStartDate,
    stayEndDate,
    stayNightsCount,
    transactionStart,
    transactionEnd,
  };
}

/**
 * Returns the calendar date string (YYYY-MM-DD) for a given UTC Date in the lodge's timezone.
 * Asia/Kolkata is UTC+05:30 (330 minutes).
 */
export function getLocalDateStr(date, _timeZone = "Asia/Kolkata") {
  const offsetMs = (5 * 60 + 30) * 60 * 1000;
  const localDate = new Date(date.getTime() + offsetMs);
  return localDate.toISOString().split("T")[0];
}

/**
 * Computes the Monday and Sunday boundary strings for the week containing dateStr.
 * Weekly buckets start on Monday and end on Sunday.
 *
 * @param {string} dateStr - YYYY-MM-DD
 * @returns {{ mondayStr: string, sundayStr: string }}
 */
export function getWeekRange(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(d.getTime() - diffToMonday * 24 * 60 * 60 * 1000);
  const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);
  return {
    mondayStr: monday.toISOString().split("T")[0],
    sundayStr: sunday.toISOString().split("T")[0],
  };
}

/**
 * Generates continuous time series buckets covering the entire date window.
 * Avoids sparse gaps by creating zero-initialized periods for day, week, or month.
 *
 * @param {string} startDateStr - YYYY-MM-DD
 * @param {string} endDateStr - YYYY-MM-DD
 * @param {"day"|"week"|"month"} granularity
 * @returns {Array<{ key: string, period: string, startDate: string, endDate: string, label: string }>}
 */
export function generateTimeBuckets(startDateStr, endDateStr, granularity = "day") {
  const buckets = [];

  if (granularity === "day") {
    const cur = new Date(`${startDateStr}T00:00:00.000Z`);
    const end = new Date(`${endDateStr}T00:00:00.000Z`);
    while (cur <= end) {
      const dayStr = cur.toISOString().split("T")[0];
      buckets.push({
        key: dayStr,
        period: dayStr,
        startDate: dayStr,
        endDate: dayStr,
        label: dayStr,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  } else if (granularity === "week") {
    const { mondayStr: startMonday } = getWeekRange(startDateStr);
    let curMonday = new Date(`${startMonday}T00:00:00.000Z`);
    const endLimit = new Date(`${endDateStr}T00:00:00.000Z`);

    while (curMonday <= endLimit) {
      const sunday = new Date(curMonday.getTime() + 6 * 24 * 60 * 60 * 1000);
      const mondayStr = curMonday.toISOString().split("T")[0];
      const sundayStr = sunday.toISOString().split("T")[0];
      buckets.push({
        key: mondayStr,
        period: `${mondayStr} to ${sundayStr}`,
        startDate: mondayStr,
        endDate: sundayStr,
        label: `${mondayStr} to ${sundayStr}`,
      });
      curMonday.setUTCDate(curMonday.getUTCDate() + 7);
    }
  } else if (granularity === "month") {
    const [startYear, startMonth] = startDateStr.split("-").map(Number);
    const [endYear, endMonth] = endDateStr.split("-").map(Number);
    let y = startYear;
    let m = startMonth;

    while (y < endYear || (y === endYear && m <= endMonth)) {
      const monthStr = `${y}-${String(m).padStart(2, "0")}`;
      const firstDay = `${monthStr}-01`;
      const lastDayDate = new Date(Date.UTC(y, m, 0));
      const lastDayStr = lastDayDate.toISOString().split("T")[0];
      buckets.push({
        key: monthStr,
        period: monthStr,
        startDate: firstDay,
        endDate: lastDayStr,
        label: monthStr,
      });
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  }

  return buckets;
}

/**
 * Returns the matching bucket key for a timestamp based on granularity in Asia/Kolkata timezone.
 *
 * @param {Date} date
 * @param {"day"|"week"|"month"} granularity
 * @returns {string}
 */
export function getBucketKeyForDate(date, granularity = "day") {
  const localDateStr = getLocalDateStr(date);
  if (granularity === "day") {
    return localDateStr;
  }
  if (granularity === "week") {
    return getWeekRange(localDateStr).mondayStr;
  }
  if (granularity === "month") {
    return localDateStr.substring(0, 7);
  }
  return localDateStr;
}
