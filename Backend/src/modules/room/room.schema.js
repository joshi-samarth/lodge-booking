import { z } from "zod";

export const roomStatusEnum = z.enum(["ACTIVE", "MAINTENANCE", "INACTIVE"]);

export const getRoomsQuerySchema = z.object({
  query: z.object({
    lodgeId: z.string().optional(),
    roomTypeId: z.string().optional(),
    minPrice: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 0, "minPrice must be non-negative")
      .optional(),
    maxPrice: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 0, "maxPrice must be non-negative")
      .optional(),
    maxAdults: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 0, "maxAdults must be non-negative")
      .optional(),
    maxChildren: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 0, "maxChildren must be non-negative")
      .optional(),
    status: roomStatusEnum.optional(),
    page: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 1, "page must be at least 1")
      .optional()
      .default("1"),
    limit: z
      .string()
      .transform((val) => Number(val))
      .refine((n) => !isNaN(n) && n >= 1 && n <= 50, "limit must be between 1 and 50")
      .optional()
      .default("10"),
  }),
});

export const createRoomSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z
    .object({
      roomTypeId: z
        .string({ required_error: "Room type ID is required" })
        .min(1, "Room type ID is required"),
      roomNumber: z
        .string({ required_error: "Room number is required" })
        .trim()
        .min(1, "Room number cannot be empty"),
      name: z
        .string({ required_error: "Room name is required" })
        .trim()
        .min(1, "Room name cannot be empty"),
      description: z.string().trim().nullable().optional(),
      pricePerNight: z
        .union([z.number(), z.string()])
        .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "Price per night must be a non-negative number"),
      maxAdults: z
        .union([z.number(), z.string()])
        .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "maxAdults must be a non-negative integer")
        .transform((val) => Number(val)),
      maxChildren: z
        .union([z.number(), z.string()])
        .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "maxChildren must be a non-negative integer")
        .transform((val) => Number(val)),
      maxOccupancy: z
        .union([z.number(), z.string()])
        .refine((val) => !isNaN(Number(val)) && Number(val) > 0, "maxOccupancy must be a positive integer")
        .transform((val) => Number(val)),
      bedConfiguration: z.string().trim().nullable().optional(),
      floor: z
        .union([z.number(), z.string()])
        .optional()
        .nullable()
        .transform((val) => (val !== undefined && val !== null && val !== "" ? Number(val) : null)),
      status: roomStatusEnum.optional().default("ACTIVE"),
    })
    .refine((data) => data.maxOccupancy >= data.maxAdults, {
      message: "maxOccupancy must be greater than or equal to maxAdults",
      path: ["maxOccupancy"],
    }),
});

export const updateRoomSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room ID is required"),
  }),
  body: z.object({
    roomTypeId: z.string().trim().min(1, "Room type ID cannot be empty").optional(),
    roomNumber: z.string().trim().min(1, "Room number cannot be empty").optional(),
    name: z.string().trim().min(1, "Room name cannot be empty").optional(),
    description: z.string().trim().nullable().optional(),
    pricePerNight: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "Price per night must be a non-negative number")
      .optional(),
    maxAdults: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "maxAdults must be a non-negative integer")
      .transform((val) => Number(val))
      .optional(),
    maxChildren: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) >= 0, "maxChildren must be a non-negative integer")
      .transform((val) => Number(val))
      .optional(),
    maxOccupancy: z
      .union([z.number(), z.string()])
      .refine((val) => !isNaN(Number(val)) && Number(val) > 0, "maxOccupancy must be a positive integer")
      .transform((val) => Number(val))
      .optional(),
    bedConfiguration: z.string().trim().nullable().optional(),
    floor: z
      .union([z.number(), z.string()])
      .optional()
      .nullable()
      .transform((val) => (val !== undefined && val !== null && val !== "" ? Number(val) : null)),
    status: roomStatusEnum.optional(),
  }),
});

export const updateRoomStatusSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room ID is required"),
  }),
  body: z.object({
    status: roomStatusEnum,
  }),
});

export const getRoomByIdSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room ID is required"),
  }),
});

export const getRoomsByLodgeSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
});

export const deleteRoomSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room ID is required"),
  }),
});
