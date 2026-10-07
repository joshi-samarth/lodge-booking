import { useState, useMemo } from 'react';
import ImageCard from './ImageCard.jsx';
import ConfirmModal from '../ui/ConfirmModal.jsx';

export default function ImageGallery({
  images = [],
  onSetPrimary,
  onReorder,
  onDelete,
  isMutating = false,
  isLoading = false,
}) {
  const [deletingImage, setDeletingImage] = useState(null);

  // Sort images by sortOrder ascending
  const sortedImages = useMemo(() => {
    return [...images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [images]);

  // Handle reorder swap (Move Left / Move Right)
  const handleMove = (currentIndex, targetIndex) => {
    if (targetIndex < 0 || targetIndex >= sortedImages.length || isMutating) return;

    const newArr = [...sortedImages];
    const [movedItem] = newArr.splice(currentIndex, 1);
    newArr.splice(targetIndex, 0, movedItem);

    const newOrderedIds = newArr.map((img) => img.id);
    onReorder(newOrderedIds);
  };

  const handleConfirmDelete = async () => {
    if (!deletingImage) return;
    try {
      await onDelete(deletingImage.id);
    } finally {
      setDeletingImage(null);
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading photo gallery...</p>
      </div>
    );
  }

  if (sortedImages.length === 0) {
    return (
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        </div>
        <h3 className="text-base font-bold text-slate-800">No Photos Uploaded Yet</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Use the uploader above to add high-quality photos for your gallery.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-sm font-bold text-slate-900">
          Saved Gallery Images ({sortedImages.length})
        </h3>
        <p className="text-xs text-slate-400">
          Use arrows to reorder photo display sequence.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {sortedImages.map((img, idx) => (
          <ImageCard
            key={img.id}
            image={img}
            index={idx}
            totalImages={sortedImages.length}
            onSetPrimary={onSetPrimary}
            onDelete={(imageToDelete) => setDeletingImage(imageToDelete)}
            onMoveLeft={(currentIndex) => handleMove(currentIndex, currentIndex - 1)}
            onMoveRight={(currentIndex) => handleMove(currentIndex, currentIndex + 1)}
            isMutating={isMutating}
          />
        ))}
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmModal
        isOpen={!!deletingImage}
        onClose={() => setDeletingImage(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Gallery Photo"
        message="Are you sure you want to delete this photo from Cloudinary storage? This action cannot be undone."
        confirmText="Delete Photo"
        variant="danger"
        isLoading={isMutating}
      />
    </div>
  );
}
