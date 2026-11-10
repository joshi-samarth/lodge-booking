import { useState, useMemo } from 'react';
import { ImageIcon } from 'lucide-react';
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

  const sortedImages = useMemo(
    () => [...images].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [images]
  );

  const handleMove = (currentIndex, targetIndex) => {
    if (targetIndex < 0 || targetIndex >= sortedImages.length || isMutating) return;
    const next = [...sortedImages];
    const [moved] = next.splice(currentIndex, 1);
    next.splice(targetIndex, 0, moved);
    onReorder(next.map((img) => img.id));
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
      <div className="rounded-xl border border-border bg-surface p-12 text-center" role="status">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-border border-t-accent motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground-secondary">Loading photos</p>
      </div>
    );
  }

  if (sortedImages.length === 0) {
    return (
      <div className="space-y-3 rounded-xl border border-border bg-surface p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-surface-secondary text-accent">
          <ImageIcon className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-foreground">No photos yet</h3>
        <p className="mx-auto max-w-sm text-sm text-foreground-secondary">Add photos above. The first one becomes the cover photo.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-base font-bold text-foreground">Saved photos ({sortedImages.length})</h3>
        <p className="text-sm text-foreground-secondary">Use the arrows on a photo to change the order guests see.</p>
      </div>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
      </ul>

      <ConfirmModal
        isOpen={!!deletingImage}
        onClose={() => setDeletingImage(null)}
        onConfirm={handleConfirmDelete}
        title="Delete this photo?"
        message="The photo will be permanently removed and guests will no longer see it. This cannot be undone."
        confirmText="Delete photo"
        variant="danger"
        isLoading={isMutating}
      />
    </div>
  );
}
