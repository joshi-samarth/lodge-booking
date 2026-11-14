import { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ImageOff } from 'lucide-react';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';

/**
 * Auto-rotating photo gallery for public pages.
 * - Crossfade + gentle zoom between photos, pauses on hover/focus/touch, respects reduced motion
 * - Swipe on touch screens, arrows, dots, and a thumbnail rail
 * - thumbsPosition="left": vertical rail beside the photo on large screens (product-page style)
 * - thumbsPosition="bottom": horizontal rail under the photo
 * showThumbs={false} hides the thumbnail rail (arrows and dots remain)
 * `children` is rendered as an overlay on top of the main photo (titles, badges).
 */
export default function PhotoShowcase({
  images = [],
  alt = 'Photo',
  interval = 4500,
  thumbsPosition = 'bottom',
  showThumbs = true,
  aspectClassName = 'aspect-4/3',
  className = '',
  children,
}) {
  const [index, setIndex] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef(null);
  const railRef = useRef(null);
  const thumbRefs = useRef([]);

  const count = images.length;
  const safeIndex = count ? Math.min(index, count - 1) : 0;
  const canRotate = count > 1;
  const playing = canRotate && !hovering && !userPaused && !reducedMotion;

  const goTo = useCallback((i) => setIndex(((i % count) + count) % count), [count]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Advance after `interval`; picking a photo manually restarts the timer
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => goTo(safeIndex + 1), interval);
    return () => clearTimeout(timer);
  }, [playing, safeIndex, interval, goTo]);

  // Keep the active thumbnail visible inside its own rail (never scrolls the page)
  useEffect(() => {
    const rail = railRef.current;
    const thumb = thumbRefs.current[safeIndex];
    if (!rail || !thumb) return;
    const horizontal = rail.scrollWidth > rail.clientWidth;
    if (horizontal) {
      rail.scrollTo({ left: thumb.offsetLeft - rail.clientWidth / 2 + thumb.clientWidth / 2, behavior: 'smooth' });
    } else {
      rail.scrollTo({ top: thumb.offsetTop - rail.clientHeight / 2 + thumb.clientHeight / 2, behavior: 'smooth' });
    }
  }, [safeIndex]);

  const onTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    setHovering(true);
  };
  const onTouchEnd = (e) => {
    const start = touchStartX.current;
    touchStartX.current = null;
    setHovering(false);
    if (start === null || !canRotate) return;
    const delta = e.changedTouches[0].clientX - start;
    if (Math.abs(delta) > 40) goTo(safeIndex + (delta < 0 ? 1 : -1));
  };

  const left = thumbsPosition === 'left';

  return (
    <div className={`${left ? 'lg:flex lg:flex-row-reverse lg:gap-3' : 'space-y-3'} ${className}`}>
      <div
        className={`group relative w-full select-none overflow-hidden rounded-2xl border border-border bg-surface-secondary shadow-md ${aspectClassName} ${
          left ? 'lg:flex-1' : ''
        }`}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
        onFocus={() => setHovering(true)}
        onBlur={() => setHovering(false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        role="group"
        aria-roledescription="carousel"
        aria-label={`${alt} photo gallery`}
      >
        {count === 0 ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-foreground-secondary">
            <ImageOff className="h-10 w-10 opacity-50" aria-hidden="true" />
            <span className="text-xs font-semibold">No photos yet</span>
          </div>
        ) : (
          images.map((img, i) => {
            const active = i === safeIndex;
            return (
              <img
                key={img.id || img.url}
                src={getOptimizedImageUrl(img.url, { width: 1400 })}
                alt={active ? img.altText || `${alt} photo ${i + 1} of ${count}` : ''}
                aria-hidden={!active}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
                decoding="async"
                draggable={false}
                className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 ease-out ${
                  active ? 'scale-100 opacity-100' : 'pointer-events-none scale-105 opacity-0'
                }`}
              />
            );
          })
        )}

        {children && (
          <>
            <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/65 via-black/10 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-4 pb-9 text-white sm:p-6 sm:pb-10">
              {children}
            </div>
          </>
        )}

        {canRotate && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => goTo(safeIndex - 1)}
              className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white opacity-100 backdrop-blur-sm transition hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => goTo(safeIndex + 1)}
              className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white opacity-100 backdrop-blur-sm transition hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
              <span className="rounded-full bg-black/55 px-2.5 py-1 font-mono text-xs font-semibold text-white backdrop-blur-sm">
                {safeIndex + 1} / {count}
              </span>
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {userPaused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-3 z-20 flex justify-center gap-1.5">
              {images.map((img, i) => (
                <button
                  key={img.id || img.url}
                  type="button"
                  aria-label={`Go to photo ${i + 1}`}
                  aria-current={i === safeIndex}
                  onClick={() => goTo(i)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                    i === safeIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {canRotate && showThumbs && (
        // Left rail: the wrapper stretches to the photo's height and the scroller fills it, so a long list scrolls inside instead of stretching the page
        <div className={left ? 'lg:relative lg:w-20 lg:shrink-0' : ''}>
        <div
          ref={railRef}
          className={`relative flex gap-2.5 overflow-x-auto scrollbar-none ${
            left
              ? 'pt-3 lg:absolute lg:inset-0 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:p-0'
              : 'pt-1 pb-1'
          }`}
        >
          {images.map((img, i) => (
            <button
              key={img.id || img.url}
              ref={(el) => {
                thumbRefs.current[i] = el;
              }}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === safeIndex}
              onClick={() => goTo(i)}
              onMouseEnter={left ? () => goTo(i) : undefined}
              className={`relative h-16 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:h-[4.5rem] sm:w-24 ${
                left ? 'lg:h-[4.5rem] lg:w-20' : ''
              } ${
                i === safeIndex
                  ? 'border-accent opacity-100 shadow-sm'
                  : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={getOptimizedImageUrl(img.url, { width: 240 })}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
        </div>
      )}
    </div>
  );
}
