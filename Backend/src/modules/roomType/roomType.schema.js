import { z } from "zod";

export const createRoomTypeSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    name: z
      .string({ required_error: "Room type name is required" })
      .trim()
      .min(1, "Name cannot be empty"),
    slug: z.string().trim().min(1, "Slug cannot be empty").optional(),
  }),
});

export const updateRoomTypeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room type ID is required"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Name cannot be empty").optional(),
    slug: z.string().trim().min(1, "Slug cannot be empty").optional(),
  }),
});

export const getRoomTypesByLodgeSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
});

export const deleteRoomTypeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Room type ID is required"),
  }),
});
