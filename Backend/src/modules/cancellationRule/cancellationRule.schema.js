import { z } from "zod";

export const getCancellationRulesByLodgeSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
});

export const createCancellationRuleSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    minHoursBeforeCheckIn: z
      .number({ required_error: "minHoursBeforeCheckIn is required" })
      .int("minHoursBeforeCheckIn must be an integer")
      .min(0, "minHoursBeforeCheckIn must be an integer >= 0"),
    refundPercentage: z
      .union([z.number(), z.string()])
      .refine(
        (val) => !isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 100,
        "refundPercentage must be a number between 0 and 100"
      ),
  }),
});

export const updateCancellationRuleSchema = z.object({
  params: z.object({
    id: z.string().min(1, "CancellationRule ID is required"),
  }),
  body: z.object({
    minHoursBeforeCheckIn: z
      .number()
      .int("minHoursBeforeCheckIn must be an integer")
      .min(0, "minHoursBeforeCheckIn must be an integer >= 0")
      .optional(),
    refundPercentage: z
      .union([z.number(), z.string()])
      .refine(
        (val) => !isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 100,
        "refundPercentage must be a number between 0 and 100"
      )
      .optional(),
  }),
});

export const deleteCancellationRuleSchema = z.object({
  params: z.object({
    id: z.string().min(1, "CancellationRule ID is required"),
  }),
});

export const previewCancellationRuleSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    checkInDate: z
      .string({ required_error: "checkInDate is required" })
      .refine((val) => !isNaN(Date.parse(val)), "Invalid checkInDate format"),
    cancellationTime: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), "Invalid cancellationTime format")
      .optional(),
  }),
});
