import { z } from "zod";

export const createRoomBlockSchema = z.object({
  params: z.object({
    roomId: z.string().min(1, "Room ID is required"),
  }),
  body: z.object({
    startDate: z
      .string({ required_error: "Start date is required" })
      .refine((val) => !isNaN(Date.parse(val)), "Invalid start date format"),
    endDate: z
      .string({ required_error: "End date is required" })
      .refine((val) => !isNaN(Date.parse(val)), "Invalid end date format"),
    reason: z.string().trim().max(255, "Reason cannot exceed 255 characters").optional().nullable(),
  }),
});

export const updateRoomBlockSchema = z.object({
  params: z.object({
    id: z.string().min(1, "RoomBlock ID is required"),
  }),
  body: z.object({
    startDate: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), "Invalid start date format")
      .optional(),
    endDate: z
      .string()
      .refine((val) => !isNaN(Date.parse(val)), "Invalid end date format")
      .optional(),
    reason: z.string().trim().max(255, "Reason cannot exceed 255 characters").optional().nullable(),
  }),
});

export const getRoomBlocksSchema = z.object({
  params: z.object({
    roomId: z.string().min(1, "Room ID is required"),
  }),
});

export const deleteRoomBlockSchema = z.object({
  params: z.object({
    id: z.string().min(1, "RoomBlock ID is required"),
  }),
});
