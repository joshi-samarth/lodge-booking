import { z } from 'zod';

export const roomTypeFormSchema = z.object({
  name: z.string().trim().min(1, 'Room type name is required'),
});
