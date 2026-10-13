import { z } from "zod";
import { isValidGoogleMapsUrl, isValidPhone, normalizePhone } from "../../utils/validators.js";

const latitudeSchema = z
  .union([z.number(), z.string()])
  .optional()
  .nullable()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === "") return null;
    const num = Number(val);
    if (isNaN(num) || num < -90 || num > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Latitude must be a valid number between -90 and 90",
      });
      return z.NEVER;
    }
    return num;
  });

const longitudeSchema = z
  .union([z.number(), z.string()])
  .optional()
  .nullable()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === "") return null;
    const num = Number(val);
    if (isNaN(num) || num < -180 || num > 180) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Longitude must be a valid number between -180 and 180",
      });
      return z.NEVER;
    }
    return num;
  });

const googleMapsUrlSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === "") return null;
    if (!isValidGoogleMapsUrl(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid Google Maps share URL. Please provide a valid HTTPS Google Maps link.",
      });
      return z.NEVER;
    }
    return val;
  });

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
      .refine((val) => isValidPhone(val), "Invalid phone number")
      .transform((val) => normalizePhone(val)),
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
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    googleMapsUrl: googleMapsUrlSchema,
    checkInTime: z
      .string({ required_error: "Check-in time is required" })
      .trim()
      .min(1, "Check-in time is required"),
    checkOutTime: z
      .string({ required_error: "Check-out time is required" })
      .trim()
      .min(1, "Check-out time is required"),
    houseRules: z.string().trim().nullable().optional(),
    amenityIds: z.array(z.string()).optional(),
  }),
});

export const updateLodgeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Lodge ID is required"),
  }),
  body: z.object({
    name: z.string().trim().min(1, "Lodge name cannot be empty").optional(),
    description: z.string().trim().min(1, "Description cannot be empty").optional(),
    phone: z
      .string()
      .trim()
      .refine((val) => isValidPhone(val), "Invalid phone number")
      .transform((val) => normalizePhone(val))
      .optional(),
    email: z.string().trim().toLowerCase().email("Invalid email format").optional(),
    addressLine: z.string().trim().min(1, "Address line cannot be empty").optional(),
    city: z.string().trim().min(1, "City cannot be empty").optional(),
    state: z.string().trim().min(1, "State cannot be empty").optional(),
    country: z.string().trim().min(1, "Country cannot be empty").optional(),
    pincode: z.string().trim().min(1, "Pincode cannot be empty").optional(),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    googleMapsUrl: googleMapsUrlSchema,
    checkInTime: z.string().trim().min(1, "Check-in time is required").optional(),
    checkOutTime: z.string().trim().min(1, "Check-out time is required").optional(),
    houseRules: z.string().trim().nullable().optional(),
    amenityIds: z.array(z.string()).optional(),
  }),
});

export const getLodgeByIdSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Lodge ID is required"),
  }),
});
