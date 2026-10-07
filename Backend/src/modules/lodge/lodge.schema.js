import { z } from "zod";

export const createLodgeSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Lodge name is required" })
      .trim()
      .min(1, "Lodge name cannot be empty"),
    description: z
      .string({ required_error: "Description is required" })
      .trim()
      .min(1, "Description cannot be empty"),
    phone: z
      .string({ required_error: "Phone is required" })
      .trim()
      .min(5, "Invalid phone number"),
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .toLowerCase()
      .email("Invalid email format"),
    addressLine: z
      .string({ required_error: "Address line is required" })
      .trim()
      .min(1, "Address line cannot be empty"),
    city: z
      .string({ required_error: "City is required" })
      .trim()
      .min(1, "City cannot be empty"),
    state: z
      .string({ required_error: "State is required" })
      .trim()
      .min(1, "State cannot be empty"),
    country: z
      .string({ required_error: "Country is required" })
      .trim()
      .min(1, "Country cannot be empty"),
    pincode: z
      .string({ required_error: "Pincode is required" })
      .trim()
      .min(1, "Pincode cannot be empty"),
    latitude: z
      .union([z.number(), z.string().transform((val) => Number(val))])
      .nullable()
      .optional(),
    longitude: z
      .union([z.number(), z.string().transform((val) => Number(val))])
      .nullable()
      .optional(),
    checkInTime: z
      .string({ required_error: "Check-in time is required" })
      .trim()
      .min(1, "Check-in time is required"),
    checkOutTime: z
      .string({ required_error: "Check-out time is required" })
      .trim()
      .min(1, "Check-out time is required"),
    houseRules: z.string().trim().nullable().optional(),
  }),
});

export const updateLodgeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Lodge name cannot be empty").optional(),
    description: z.string().trim().min(1, "Description cannot be empty").optional(),
    phone: z.string().trim().min(5, "Invalid phone number").optional(),
    email: z.string().trim().toLowerCase().email("Invalid email format").optional(),
    addressLine: z.string().trim().min(1, "Address line cannot be empty").optional(),
    city: z.string().trim().min(1, "City cannot be empty").optional(),
    state: z.string().trim().min(1, "State cannot be empty").optional(),
    country: z.string().trim().min(1, "Country cannot be empty").optional(),
    pincode: z.string().trim().min(1, "Pincode cannot be empty").optional(),
    latitude: z
      .union([z.number(), z.string().transform((val) => Number(val))])
      .nullable()
      .optional(),
    longitude: z
      .union([z.number(), z.string().transform((val) => Number(val))])
      .nullable()
      .optional(),
    checkInTime: z.string().trim().min(1, "Check-in time is required").optional(),
    checkOutTime: z.string().trim().min(1, "Check-out time is required").optional(),
    houseRules: z.string().trim().nullable().optional(),
  }),
});

export const getLodgeByIdSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Lodge ID is required"),
  }),
});
