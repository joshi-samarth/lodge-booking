import { z } from 'zod';

export const lodgeFormSchema = z.object({
  name: z.string().trim().min(1, 'Lodge name is required'),
  description: z.string().trim().min(1, 'Description is required'),
  phone: z.string().trim().min(1, 'Phone number is required'),
  email: z.string().trim().email('Invalid email address'),
  addressLine: z.string().trim().min(1, 'Address is required'),
  city: z.string().trim().min(1, 'City is required'),
  state: z.string().trim().min(1, 'State is required'),
  country: z.string().trim().min(1, 'Country is required'),
  pincode: z.string().trim().min(1, 'Pincode is required'),
  latitude: z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .transform((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null)),
  longitude: z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .transform((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null)),
  checkInTime: z.string().trim().min(1, 'Check-in time is required'),
  checkOutTime: z.string().trim().min(1, 'Check-out time is required'),
  houseRules: z.string().trim().optional().nullable(),
});
