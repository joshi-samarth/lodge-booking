import { useState } from 'react';
import { ImageOff, Star, Trash2 } from 'lucide-react';
import PrimaryImageBadge from './PrimaryImageBadge.jsx';
import ImageOrderControls from './ImageOrderControls.jsx';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';

export default function ImageCard({
  image,
  index,
  totalImages,
  onSetPrimary,
  onDelete,
  onMoveLeft,
  onMoveRight,
  isMutating = false,
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <li
      className={`flex flex-col overflow-hidden rounded-xl border bg-surface ${
        image.isPrimary ? 'border-accent ring-2 ring-accent/40' : 'border-border'
      }`}
    >
      <div className="relative flex aspect-4/3 w-full items-center justify-center bg-surface-secondary">
        {imgError ? (
          <div className="flex flex-col items-center gap-1 p-4 text-center text-foreground-secondary">
            <ImageOff className="h-7 w-7" aria-hidden="true" />
            <span className="text-xs font-semibold">Photo could not be loaded</span>
          </div>
        ) : (
          <img
            src={getOptimizedImageUrl(image.url, { width: 500, quality: 'auto', format: 'auto' })}
            decoding="async"
            alt={image.isPrimary ? 'Cover photo' : `Photo ${index + 1}`}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {image.isPrimary && (
          <div className="absolute left-2 top-2 z-10">
            <PrimaryImageBadge />
          </div>
        )}

        <div className="absolute bottom-2 right-2 z-10">
          <ImageOrderControls
            index={index}
            totalImages={totalImages}
            onMoveLeft={() => onMoveLeft(index)}
            onMoveRight={() => onMoveRight(index)}
            disabled={isMutating}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border p-3">
        {!image.isPrimary ? (
          <button
            type="button"
            onClick={() => onSetPrimary(image)}
            disabled={isMutating}
            className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Star className="h-4 w-4 text-accent" aria-hidden="true" /> Make cover photo
          </button>
        ) : (
          <span className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 text-sm font-semibold text-accent">
            <Star className="h-4 w-4 fill-current" aria-hidden="true" /> Cover photo
          </span>
        )}

        <button
          type="button"
          onClick={() => onDelete(image)}
          disabled={isMutating}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground-secondary hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
          aria-label={`Delete photo ${index + 1}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
