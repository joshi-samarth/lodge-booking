import { z } from 'zod';

export const amenityFormSchema = z.object({
  name: z.string().trim().min(1, 'Amenity name is required'),
  icon: z.string().trim().optional().nullable(),
});
