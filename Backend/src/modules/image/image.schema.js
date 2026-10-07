import { z } from "zod";

export const getLodgeImagesSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
});

export const getRoomImagesSchema = z.object({
  params: z.object({
    roomId: z.string().min(1, "Room ID is required"),
  }),
});

export const uploadLodgeImagesSchema = z.object({
  params: z.object({
    lodgeId: z.string().min(1, "Lodge ID is required"),
  }),
});

export const uploadRoomImagesSchema = z.object({
  params: z.object({
    roomId: z.string().min(1, "Room ID is required"),
  }),
});

export const setPrimaryImageSchema = z.object({
  params: z.object({
    imageId: z.string().min(1, "Image ID is required"),
  }),
});

export const deleteImageSchema = z.object({
  params: z.object({
    imageId: z.string().min(1, "Image ID is required"),
  }),
});

export const reorderImagesSchema = z.object({
  body: z.object({
    ownerType: z.enum(["LODGE", "ROOM"], {
      required_error: "ownerType must be either LODGE or ROOM",
    }),
    ownerId: z.string({ required_error: "ownerId is required" }).min(1, "ownerId is required"),
    imageIds: z
      .array(z.string().min(1, "Image ID cannot be empty"), {
        required_error: "imageIds array is required",
      })
      .min(1, "imageIds array must contain at least one image ID"),
  }),
});
