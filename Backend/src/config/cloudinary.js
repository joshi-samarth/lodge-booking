import { v2 as cloudinary } from "cloudinary";
import { config } from "./index.js";
import { logger } from "../utils/logger.js";
import { Readable } from "node:stream";

const { cloudName, apiKey, apiSecret } = config.cloudinary;

if (cloudName && apiKey && apiSecret) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

/**
 * Uploads a file buffer to Cloudinary using stream upload.
 * If credentials are invalid/missing or in mock test environment, supports mock mode.
 * @param {Buffer} buffer
 * @param {Object} options - { folder, publicId }
 * @returns {Promise<{ url: string, publicId: string }>}
 */
export async function uploadToCloudinary(buffer, options = {}) {
  const isMockMode =
    process.env.MOCK_CLOUDINARY === "true" ||
    process.env.NODE_ENV === "test" ||
    !cloudName ||
    !apiKey ||
    !apiSecret ||
    apiKey.includes("your_");

  if (isMockMode) {
    const mockId = `${options.folder || "uploads"}/mock_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const mockUrl = `https://res.cloudinary.com/demo/image/upload/v1234567890/${mockId}.jpg`;

    logger.info({ event: "cloudinary.upload.mock", folder: options.folder, publicId: mockId }, "Cloudinary stream upload (mock mode).");
    return {
      url: mockUrl,
      publicId: mockId,
    };
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder || "lodge-booking",
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          logger.error({ event: "cloudinary.upload.failed", error }, "Cloudinary upload stream error.");
          return reject(error);
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    Readable.from(buffer).pipe(uploadStream);
  });
}

/**
 * Deletes an asset from Cloudinary by public ID.
 * @param {string} publicId
 * @returns {Promise<boolean>}
 */
export async function deleteFromCloudinary(publicId) {
  const isMockMode =
    process.env.MOCK_CLOUDINARY === "true" ||
    process.env.NODE_ENV === "test" ||
    !cloudName ||
    !apiKey ||
    !apiSecret ||
    apiKey.includes("your_") ||
    publicId.includes("mock_");

  if (isMockMode) {
    logger.info({ event: "cloudinary.delete.mock", publicId }, "Cloudinary asset deletion (mock mode).");
    return true;
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId);
    logger.info({ event: "cloudinary.delete.success", publicId, result }, "Cloudinary asset deleted successfully.");
    return result.result === "ok" || result.result === "not found";
  } catch (error) {
    logger.error({ event: "cloudinary.delete.error", publicId, error }, "Cloudinary asset deletion failed.");
    return false;
  }
}

export { cloudinary };
