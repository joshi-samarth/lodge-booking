import multer from "multer";
import { AppError } from "../utils/appError.js";

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file
    files: 8, // 8 files max per request (lodge allows 8 in total; the room limit of 5 is enforced in image.service.js)
  },
  fileFilter: (_req, file, cb) => {
    const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError("Invalid image format. Supported formats: JPEG, PNG, WebP.", 400), false);
    }
  },
}).array("images", 8);

/**
 * Validates actual file buffer headers (magic numbers) for JPEG, PNG, or WebP.
 * @param {Buffer} buffer
 * @returns {boolean}
 */
export function isValidImageBuffer(buffer) {
  if (!buffer || buffer.length < 12) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }

  // WebP: RIFF (0..3) and WEBP (8..11)
  const headerStr = buffer.subarray(0, 4).toString("binary");
  const typeStr = buffer.subarray(8, 12).toString("binary");
  if (headerStr === "RIFF" && typeStr === "WEBP") {
    return true;
  }

  return false;
}

/**
 * Express middleware for parsing and validating multipart image uploads.
 */
export const handleImageUpload = (req, res, next) => {
  upload(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return next(new AppError("File size exceeds maximum limit of 5MB", 400));
        }
        if (err.code === "LIMIT_FILE_COUNT") {
          return next(new AppError("Maximum of 8 images allowed per upload request", 400));
        }
        return next(new AppError("File upload error", 400));
      }
      return next(new AppError(err.message || "Invalid file upload", 400));
    }

    if (!req.files || req.files.length === 0) {
      return next(new AppError("No image file provided in upload request", 400));
    }

    // Validate magic numbers for all uploaded files
    for (const file of req.files) {
      if (!isValidImageBuffer(file.buffer)) {
        return next(new AppError("Uploaded file contains invalid or corrupted image data", 400));
      }
    }

    next();
  });
};
