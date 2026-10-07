/**
 * Converts a string into a clean, URL-friendly kebab-case slug.
 * @param {string} text
 * @returns {string}
 */
export function createSlug(text) {
  if (!text || typeof text !== "string") return "";
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "") // Remove non-alphanumeric except spaces and hyphens
    .replace(/[\s_]+/g, "-")       // Replace spaces and underscores with hyphens
    .replace(/^-+|-+$/g, "");      // Trim leading/trailing hyphens
}
