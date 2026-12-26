import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema, phoneSchema } from "../auth/auth.schema.js";

const staffIdParams = z.object({
  id: z.string().trim().min(1, "Staff ID is required"),
});

export const listStaffSchema = z.object({
  query: z.object({
    includeInactive: z
      .preprocess((v) => (v === undefined || v === "" ? true : v === true || v === "true"), z.boolean())
      .optional(),
  }),
});

export const createStaffSchema = z.object({
  body: z
    .object({
      name: nameSchema.max(100, "Name cannot exceed 100 characters"),
      email: emailSchema,
      phone: phoneSchema.nullable(),
      password: passwordSchema,
    })
    .strict("Unknown fields are not allowed"),
});

export const updateStaffSchema = z.object({
  params: staffIdParams,
  body: z
    .object({
      name: nameSchema.max(100, "Name cannot exceed 100 characters").optional(),
      phone: phoneSchema.nullable(),
      isActive: z.boolean({ message: "isActive must be true or false" }).optional(),
    })
    .strict("Unknown fields are not allowed"),
});

export const resetStaffPasswordSchema = z.object({
  params: staffIdParams,
  body: z
    .object({
      newPassword: passwordSchema,
    })
    .strict("Unknown fields are not allowed"),
});

export const deleteStaffSchema = z.object({
  params: staffIdParams,
});
