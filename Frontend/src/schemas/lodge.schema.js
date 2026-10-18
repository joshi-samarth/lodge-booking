import { z } from 'zod';

export function isValidGoogleMapsUrl(val) {
  if (val === null || val === undefined || val === '') return true;
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return true;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;

    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (hostname === 'maps.app.goo.gl') return true;
    if (hostname === 'goo.gl' && pathname.startsWith('/maps')) return true;
    if (hostname === 'maps.google.com') return true;
    if ((hostname === 'www.google.com' || hostname === 'google.com') && pathname.startsWith('/maps')) return true;

    return false;
  } catch {
    return false;
  }
}

export function isValidIndianPhone(val) {
  if (!val || typeof val !== 'string') return false;
  const cleaned = val.trim().replace(/[\s\-()]/g, '');
  return /^(\+?91)?([6-9]\d{9})$/.test(cleaned);
}

export const lodgeFormSchema = z.object({
  name: z.string().trim().min(1, 'Lodge name is required'),
  description: z.string().trim().min(1, 'Description is required'),
  phone: z
    .string()
    .trim()
    .refine((val) => isValidIndianPhone(val), 'Must be a valid 10-digit Indian phone number starting with 6-9 (optional +91)'),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  addressLine: z.string().trim().min(1, 'Address is required'),
  city: z.string().trim().min(1, 'City is required'),
  state: z.string().trim().min(1, 'State is required'),
  country: z.string().trim().min(1, 'Country is required'),
  pincode: z.string().trim().min(1, 'Pincode is required'),
  googleMapsUrl: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((val) => isValidGoogleMapsUrl(val), 'Invalid Google Maps URL. Paste a valid share link (e.g. https://maps.app.goo.gl/... or https://maps.google.com/...)'),
  latitude: z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .refine((val) => {
      if (val === undefined || val === null || val === '') return true;
      const num = Number(val);
      return !isNaN(num) && num >= -90 && num <= 90;
    }, 'Latitude must be a valid number between -90 and 90')
    .transform((val) => (val === undefined || val === null || val === '' ? null : Number(val))),
  longitude: z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .refine((val) => {
      if (val === undefined || val === null || val === '') return true;
      const num = Number(val);
      return !isNaN(num) && num >= -180 && num <= 180;
    }, 'Longitude must be a valid number between -180 and 180')
    .transform((val) => (val === undefined || val === null || val === '' ? null : Number(val))),
  checkInTime: z.string().trim().min(1, 'Check-in time is required'),
  checkOutTime: z.string().trim().min(1, 'Check-out time is required'),
  houseRules: z.string().trim().optional().nullable(),
  amenityIds: z.array(z.string()).optional().default([]),
});
