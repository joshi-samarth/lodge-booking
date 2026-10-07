import { z } from 'zod';

export const roomBlockFormSchema = z
  .object({
    startDate: z
      .string()
      .trim()
      .min(1, 'Start date is required')
      .refine((val) => !isNaN(Date.parse(val)), 'Invalid start date'),
    endDate: z
      .string()
      .trim()
      .min(1, 'End date is required')
      .refine((val) => !isNaN(Date.parse(val)), 'Invalid end date'),
    reason: z
      .string()
      .trim()
      .max(255, 'Reason cannot exceed 255 characters')
      .optional()
      .nullable(),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      return end > start;
    },
    {
      message: 'End date must be strictly after start date',
      path: ['endDate'],
    }
  );
