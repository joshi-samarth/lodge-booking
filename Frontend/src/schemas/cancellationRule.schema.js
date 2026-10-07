import { z } from 'zod';

export const cancellationRuleFormSchema = z.object({
  minHoursBeforeCheckIn: z
    .union([z.number(), z.string()])
    .refine(
      (val) => !isNaN(Number(val)) && Number.isInteger(Number(val)) && Number(val) >= 0,
      'Hours must be a non-negative integer (>= 0)'
    )
    .transform((val) => Number(val)),
  refundPercentage: z
    .union([z.number(), z.string()])
    .refine(
      (val) => !isNaN(Number(val)) && Number(val) >= 0 && Number(val) <= 100,
      'Refund percentage must be between 0 and 100'
    )
    .transform((val) => Number(val)),
});
