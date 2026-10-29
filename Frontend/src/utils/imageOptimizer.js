/**
 * Cloudinary & CDN image optimization utility.
 * Transforms remote image URLs to use automatic format (WebP/AVIF),
 * automatic compression quality, and responsive width limits.
 *
 * @param {string} url - Original image URL
 * @param {Object} options - { width: number, quality: string|number, format: string }
 * @returns {string} Optimized image URL
 */
export function getOptimizedImageUrl(url, options = {}) {
  if (!url || typeof url !== 'string') return url;

  const { width = 800, quality = 'auto', format = 'auto' } = options;

  // Cloudinary image transformation
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    // If transformations already present, don't duplicate
    if (url.includes('/f_auto') || url.includes('/q_auto')) {
      return url;
    }
    const transform = `f_${format},q_${quality}${width ? `,w_${width},c_limit` : ''}`;
    return url.replace('/upload/', `/upload/${transform}/`);
  }

  // Unsplash image transformation
  if (url.includes('images.unsplash.com')) {
    try {
      const parsed = new URL(url);
      parsed.searchParams.set('auto', 'format');
      if (width) parsed.searchParams.set('w', String(width));
      parsed.searchParams.set('q', quality === 'auto' ? '75' : String(quality));
      return parsed.toString();
    } catch {
      return url;
    }
  }

  return url;
}

