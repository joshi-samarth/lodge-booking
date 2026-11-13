import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { lodgeApi } from '../../api/lodge.api.js';
import { imageApi } from '../../api/image.api.js';
import ImageUploader from '../../components/image/ImageUploader.jsx';
import ImageGallery from '../../components/image/ImageGallery.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';

export default function AdminLodgeImagesPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState({ type: null, message: '' });
  const [isUploading, setIsUploading] = useState(false);

  // 1. Fetch Lodge info
  const { data: lodgesData, isLoading: isLodgeLoading } = useQuery({
    // Own key: ['admin-lodges'] is shared with pages that cache a different shape, which hid the photos until a refresh
    queryKey: ['admin-primary-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgesData;
  const lodgeId = lodge?.id;

  // 2. Fetch Lodge Images
  const {
    data: imagesData,
    isLoading: isImagesLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['images', 'lodge', lodgeId],
    queryFn: () => imageApi.getLodgeImages(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const images = imagesData?.data || [];

  // Mutations
  const primaryMutation = useMutation({
    mutationFn: (imageId) => imageApi.setPrimaryImage(imageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'lodge', lodgeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: 'Primary cover image updated.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to update primary cover image.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (imageIds) =>
      imageApi.reorderImages({
        ownerType: 'LODGE',
        ownerId: lodgeId,
        imageIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'lodge', lodgeId] });
      setFeedback({ type: 'success', message: 'Gallery order saved successfully.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to save gallery order.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (imageId) => imageApi.deleteImage(imageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'lodge', lodgeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: 'Image deleted successfully.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete image.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const handleUpload = async (formData, onProgress) => {
    if (!lodgeId) return;
    setIsUploading(true);
    setFeedback({ type: null, message: '' });

    try {
      const res = await imageApi.uploadLodgeImages(lodgeId, formData, onProgress);
      queryClient.invalidateQueries({ queryKey: ['images', 'lodge', lodgeId] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });

      const uploadedCount = res?.data?.length || 1;
      setFeedback({
        type: 'success',
        message: `${uploadedCount} ${uploadedCount === 1 ? 'image' : 'images'} uploaded successfully to Cloudinary!`,
      });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to upload images to Cloudinary.';
      setFeedback({ type: 'error', message: msg });
      throw err;
    } finally {
      setIsUploading(false);
    }
  };

  const isMutating =
    primaryMutation.isPending || reorderMutation.isPending || deleteMutation.isPending || isUploading;

  if (isLodgeLoading) {
    return (
      <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
        <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading lodge settings...</p>
      </Card>
    );
  }

  if (!lodge) {
    return (
      <Card className="p-8 border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 space-y-4 text-center max-w-xl mx-auto">
        <h2 className="font-serif text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">Lodge Profile Required</h2>
        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
          Please create your lodge profile before managing lodge gallery photos.
        </p>
        <Link to="/admin/lodge">
          <Button type="button" variant="primary">Configure Lodge Details</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#D79B72] mb-1">
            <Link to="/admin/lodge" className="hover:underline">
              Lodge Details
            </Link>
            <span>/</span>
            <span className="text-[#38444B] dark:text-[#CDD5D8]">Gallery</span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
            Lodge Property Gallery — {lodge.name}
          </h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Upload and arrange photos of property exterior, lobby, parking, and common areas.
          </p>
        </div>
        <Link to="/admin/lodge">
          <Button type="button" variant="outline" className="sm:self-start">
            ← Back to Lodge Details
          </Button>
        </Link>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900/60'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback({ type: null, message: '' })}
            className="text-xs opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Image Upload Form */}
      <ImageUploader
        onUpload={handleUpload}
        isUploading={isUploading}
        maxAllowed={8}
        currentImageCount={images.length}
      />

      {/* Main Image Gallery */}
      {isError ? (
        <Card className="p-6 border-rose-200 text-rose-700 bg-rose-50">
          <h3 className="font-bold text-base mb-1">Error Loading Gallery</h3>
          <p className="text-xs">{error?.response?.data?.message || 'Could not fetch lodge gallery images.'}</p>
        </Card>
      ) : (
        <ImageGallery
          images={images}
          onSetPrimary={(img) => primaryMutation.mutate(img.id)}
          onReorder={(imageIds) => reorderMutation.mutate(imageIds)}
          onDelete={(imageId) => deleteMutation.mutateAsync(imageId)}
          isMutating={isMutating}
          isLoading={isImagesLoading}
        />
      )}
    </div>
  );
}

