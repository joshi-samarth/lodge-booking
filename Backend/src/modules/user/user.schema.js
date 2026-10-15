import { z } from "zod";

// Phone regex supporting Indian 10-digit mobile (6-9 followed by 9 digits) and international E.164 (+1 to 15 digits)
const phoneRegex = /^(\+?[1-9]\d{6,14}|[6-9]\d{9})$/;

export const updateProfileSchema = z.object({
  body: z
    .object({
      name: z
        .string({ message: "Name must be a string" })
        .trim()
        .min(1, "Name cannot be empty")
        .max(100, "Name cannot exceed 100 characters")
        .optional(),
      phone: z
        .string({ message: "Phone must be a string" })
        .trim()
        .refine(
          (val) => val === "" || phoneRegex.test(val.replace(/[\s-]/g, "")),
          { message: "Invalid phone number format. Please provide a valid 10-digit mobile or international number with country code." }
        )
        .optional()
        .nullable(),
    })
    .strict("Unknown fields are not allowed in profile update"),
});
