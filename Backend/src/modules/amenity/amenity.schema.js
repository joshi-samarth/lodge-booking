import { z } from "zod";

export const createAmenitySchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Amenity name is required" })
      .trim()
      .min(1, "Amenity name cannot be empty"),
    icon: z.string().trim().nullable().optional(),
  }),
});

export const updateAmenitySchema = z.object({
  params: z.object({
    id: z.string().min(1, "Amenity ID is required"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Amenity name cannot be empty").optional(),
    icon: z.string().trim().nullable().optional(),
  }),
});

export const getAmenityByIdSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Amenity ID is required"),
  }),
});

export const deleteAmenitySchema = z.object({
  params: z.object({
    id: z.string().min(1, "Amenity ID is required"),
  }),
});

export const assignRoomAmenitiesSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room ID is required"),
  }),
  body: z.object({
    amenityIds: z
      .array(z.string().min(1, "Amenity ID must not be empty"))
      .refine((items) => items !== undefined, "amenityIds array is required"),
  }),
});

export const assignLodgeAmenitiesSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    amenityIds: z
      .array(z.string().min(1, "Amenity ID must not be empty"))
      .refine((items) => items !== undefined, "amenityIds array is required"),
  }),
});
