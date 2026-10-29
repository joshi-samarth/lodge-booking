import { useState } from 'react';
import PrimaryImageBadge from './PrimaryImageBadge.jsx';
import ImageOrderControls from './ImageOrderControls.jsx';
import { Star } from 'lucide-react';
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
    <div
      className={`group relative bg-slate-900 rounded-2xl overflow-hidden border transition-all duration-200 flex flex-col justify-between shadow-sm hover:shadow-xl ${
        image.isPrimary ? 'border-purple-500 ring-2 ring-purple-500/40' : 'border-slate-800'
      }`}
    >
      {/* Image Container */}
      <div className="relative aspect-4/3 w-full bg-slate-950 overflow-hidden flex items-center justify-center">
        {imgError ? (
          <div className="flex flex-col items-center justify-center p-4 text-center text-slate-500 space-y-2">
            <svg className="w-8 h-8 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span className="text-xs font-semibold">Image failed to load</span>
          </div>
        ) : (
          <img
            src={getOptimizedImageUrl(image.url, { width: 500, quality: 'auto', format: 'auto' })}
            decoding="async"
            alt={image.isPrimary ? 'Primary Cover Photo' : `Gallery Image ${index + 1}`}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        )}

        {/* Primary Badge Top Left */}
        {image.isPrimary && (
          <div className="absolute top-3 left-3 z-10">
            <PrimaryImageBadge />
          </div>
        )}

        {/* Order Controls Top Right */}
        <div className="absolute top-3 right-3 z-10">
          <ImageOrderControls
            index={index}
            totalImages={totalImages}
            onMoveLeft={() => onMoveLeft(index)}
            onMoveRight={() => onMoveRight(index)}
            disabled={isMutating}
          />
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="p-3 bg-slate-900 border-t border-slate-800/80 flex items-center justify-between gap-2">
        {!image.isPrimary ? (
          <button
            type="button"
            onClick={() => onSetPrimary(image)}
            disabled={isMutating}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-300 hover:text-white bg-slate-800 hover:bg-purple-600 transition-all border border-slate-700/60 disabled:opacity-50"
          >
            <svg className="w-3.5 h-3.5 fill-current text-amber-400" viewBox="0 0 20 20">
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
            Make Primary
          </button>
        ) : (
          <span className="flex-1 inline-flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-purple-400 py-1.5">
            <Star className="w-3.5 h-3.5 fill-current text-purple-400" /> Main Cover Image
          </span>
        )}

        <button
          type="button"
          onClick={() => onDelete(image)}
          disabled={isMutating}
          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 border border-transparent hover:border-rose-900/50 transition-all disabled:opacity-50"
          title="Delete Image"
          aria-label="Delete Image"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
