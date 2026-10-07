import { z } from 'zod';

export const roomStatusEnum = z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']);

export const roomFormSchema = z
  .object({
    roomNumber: z.string().trim().min(1, 'Room number is required'),
    name: z.string().trim().min(1, 'Room name is required'),
    description: z.string().trim().optional().nullable(),
    roomTypeId: z.string().min(1, 'Please select a room type'),
    pricePerNight: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, 'Price per night must be a non-negative number'),
    maxAdults: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, 'Max adults must be a non-negative integer')
      .transform((val) => Number(val)),
    maxChildren: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, 'Max children must be a non-negative integer')
      .transform((val) => Number(val)),
    maxOccupancy: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) > 0, 'Max occupancy must be a positive integer')
      .transform((val) => Number(val)),
    bedConfiguration: z.string().trim().optional().nullable(),
    floor: z
      .union([z.number(), z.string()])
      .optional()
      .nullable()
      .transform((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null)),
    status: roomStatusEnum.default('ACTIVE'),
    amenityIds: z.array(z.string()).optional().default([]),
  })
  .refine((data) => data.maxOccupancy >= data.maxAdults, {
    message: 'Max occupancy must be greater than or equal to max adults',
    path: ['maxOccupancy'],
  });
