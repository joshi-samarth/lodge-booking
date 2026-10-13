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

const pricePerNightSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Price per night is required",
      });
      return z.NEVER;
    }
    const num = Number(val);
    if (isNaN(num) || num <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Price per night must be a positive number greater than 0",
      });
      return z.NEVER;
    }
    return num;
  });

const nonNegativeIntegerSchema = (name, defaultMin = 0) =>
  z
    .union([z.number(), z.string()])
    .transform((val, ctx) => {
      if (val === undefined || val === null || val === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${name} is required`,
        });
        return z.NEVER;
      }
      const num = Number(val);
      if (isNaN(num) || !Number.isInteger(num) || num < defaultMin) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${name} must be an integer greater than or equal to ${defaultMin}`,
        });
        return z.NEVER;
      }
      return num;
    });

export const createRoomSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z
    .object({
      roomTypeId: z
        .string({ required_error: "Room type is required" })
        .min(1, "Room type is required"),
      roomNumber: z
        .string({ required_error: "Room number is required" })
        .trim()
        .min(1, "Room number cannot be empty"),
      name: z
        .string({ required_error: "Room name is required" })
        .trim()
        .min(1, "Room name cannot be empty"),
      description: z.string().trim().nullable().optional(),
      pricePerNight: pricePerNightSchema,
      maxAdults: nonNegativeIntegerSchema("Max adults", 1),
      maxChildren: nonNegativeIntegerSchema("Max children", 0),
      maxOccupancy: z
        .union([z.number(), z.string()])
        .optional()
        .transform((val) => (val !== undefined && val !== null && val !== "" ? Number(val) : undefined)),
      bedConfiguration: z.string().trim().nullable().optional(),
      floor: z
        .union([z.number(), z.string()])
        .optional()
        .nullable()
        .transform((val) => (val !== undefined && val !== null && val !== "" ? Number(val) : null)),
      status: roomStatusEnum.optional().default("ACTIVE"),
    })
    .refine(
      (data) => {
        if (data.maxOccupancy !== undefined) {
          return data.maxOccupancy === data.maxAdults + data.maxChildren;
        }
        return true;
      },
      {
        message: "Total max occupancy must equal max adults plus max children",
        path: ["maxOccupancy"],
      }
    ),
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
    pricePerNight: pricePerNightSchema.optional(),
    maxAdults: nonNegativeIntegerSchema("Max adults", 1).optional(),
    maxChildren: nonNegativeIntegerSchema("Max children", 0).optional(),
    maxOccupancy: nonNegativeIntegerSchema("Max occupancy", 1).optional(),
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
