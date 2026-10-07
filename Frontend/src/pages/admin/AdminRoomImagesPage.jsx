import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import ImageUploader from '../../components/image/ImageUploader.jsx';
import ImageGallery from '../../components/image/ImageGallery.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';

export default function AdminRoomImagesPage() {
  const { roomId } = useParams();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState({ type: null, message: '' });
  const [isUploading, setIsUploading] = useState(false);

  // 1. Fetch Physical Room details
  const {
    data: roomData,
    isLoading: isRoomLoading,
    isError: isRoomError,
  } = useQuery({
    queryKey: ['room', roomId],
    queryFn: () => roomApi.getRoomById(roomId),
    enabled: Boolean(roomId),
  });

  const room = roomData?.data;

  // 2. Fetch Room Images
  const {
    data: imagesData,
    isLoading: isImagesLoading,
    isError: isImagesError,
    error: imagesError,
  } = useQuery({
    queryKey: ['images', 'room', roomId],
    queryFn: () => imageApi.getRoomImages(roomId),
    enabled: Boolean(roomId),
  });

  const images = imagesData?.data || [];

  // Mutations
  const primaryMutation = useMutation({
    mutationFn: (imageId) => imageApi.setPrimaryImage(imageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'room', roomId] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      setFeedback({ type: 'success', message: 'Primary cover image for this room updated.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to update primary cover image.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (imageIds) =>
      imageApi.reorderImages({
        ownerType: 'ROOM',
        ownerId: roomId,
        imageIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'room', roomId] });
      setFeedback({ type: 'success', message: 'Room gallery order saved successfully.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to save room gallery order.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (imageId) => imageApi.deleteImage(imageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['images', 'room', roomId] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      setFeedback({ type: 'success', message: 'Room photo deleted successfully.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete room photo.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const handleUpload = async (formData, onProgress) => {
    if (!roomId) return;
    setIsUploading(true);
    setFeedback({ type: null, message: '' });

    try {
      const res = await imageApi.uploadRoomImages(roomId, formData, onProgress);
      queryClient.invalidateQueries({ queryKey: ['images', 'room', roomId] });
      queryClient.invalidateQueries({ queryKey: ['rooms'] });

      const uploadedCount = res?.data?.length || 1;
      setFeedback({
        type: 'success',
        message: `${uploadedCount} ${uploadedCount === 1 ? 'photo' : 'photos'} uploaded successfully to Cloudinary!`,
      });
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to upload room photos.';
      setFeedback({ type: 'error', message: msg });
      throw err;
    } finally {
      setIsUploading(false);
    }
  };

  const isMutating =
    primaryMutation.isPending || reorderMutation.isPending || deleteMutation.isPending || isUploading;

  if (isRoomLoading) {
    return (
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading room information...</p>
      </div>
    );
  }

  if (isRoomError || !room) {
    return (
      <div className="bg-rose-50 p-8 rounded-2xl border border-rose-200 text-rose-900 space-y-4 text-center max-w-xl mx-auto">
        <h2 className="text-lg font-bold">Physical Room Not Found</h2>
        <p className="text-sm text-rose-700">
          The requested physical room ID could not be retrieved from the inventory.
        </p>
        <Link to="/admin/rooms">
          <Button type="button">Back to Physical Rooms</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-600 mb-1">
            <Link to="/admin/rooms" className="hover:underline">
              Rooms Inventory
            </Link>
            <span>/</span>
            <span className="text-slate-500">Room {room.roomNumber} Gallery</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Room {room.roomNumber} — {room.name}
            </h1>
            <Badge status={room.status} />
          </div>
          <p className="text-slate-500 text-sm mt-1">
            {room.roomType?.name ? `Type: ${room.roomType.name} • ` : ''}
            ₹{Number(room.pricePerNight).toLocaleString('en-IN')}/night • Max Occupancy: {room.maxOccupancy} Persons
          </p>
        </div>
        <Link to="/admin/rooms">
          <Button type="button" variant="secondary" className="sm:self-start">
            ← Back to Rooms List
          </Button>
        </Link>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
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
      <ImageUploader onUpload={handleUpload} isUploading={isUploading} />

      {/* Main Image Gallery */}
      {isImagesError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Error Loading Room Gallery</h3>
          <p className="text-sm">{imagesError?.response?.data?.message || 'Could not fetch room gallery photos.'}</p>
        </div>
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
