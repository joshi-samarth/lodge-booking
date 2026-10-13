import { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { roomApi } from '../../api/room.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { amenityApi } from '../../api/amenity.api.js';
import { imageApi } from '../../api/image.api.js';
import { roomFormSchema } from '../../schemas/room.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import {
  ArrowLeft,
  BedDouble,
  Users,
  UploadCloud,
  X,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Info,
} from 'lucide-react';

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function AdminRoomCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [feedback, setFeedback] = useState(null);
  const [partialFailure, setPartialFailure] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Photos state
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [photoError, setPhotoError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  // 1. Fetch Lodge info
  const { data: lodgesData, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getAllLodges(),
  });

  const lodge = lodgesData?.data?.[0];

  // 2. Fetch Room Types for the lodge
  const { data: roomTypesData, isLoading: isRoomTypesLoading } = useQuery({
    queryKey: ['room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });

  const roomTypes = roomTypesData?.data || [];

  // 3. Fetch All Amenities
  const { data: amenitiesData, isLoading: isAmenitiesLoading } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  const amenities = amenitiesData?.data || [];

  // Form setup
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(roomFormSchema),
    defaultValues: {
      roomNumber: '',
      name: '',
      description: '',
      roomTypeId: '',
      pricePerNight: '',
      maxAdults: 2,
      maxChildren: 0,
      maxOccupancy: 2,
      bedConfiguration: '1 King Bed',
      floor: 1,
      status: 'ACTIVE',
      amenityIds: [],
    },
  });

  // Watch capacity fields for auto-calculation
  const watchedAdults = watch('maxAdults');
  const watchedChildren = watch('maxChildren');
  const selectedAmenityIds = watch('amenityIds') || [];

  // Automatically update maxOccupancy whenever maxAdults or maxChildren changes
  const computedAdults = Math.max(1, parseInt(watchedAdults, 10) || 1);
  const computedChildren = Math.max(0, parseInt(watchedChildren, 10) || 0);
  const totalMaxGuests = computedAdults + computedChildren;

  useEffect(() => {
    setValue('maxOccupancy', totalMaxGuests, { shouldValidate: true });
  }, [totalMaxGuests, setValue]);

  // Set default room type when loaded
  useEffect(() => {
    if (roomTypes.length > 0) {
      setValue('roomTypeId', (currentVal) => currentVal || roomTypes[0].id);
    }
  }, [roomTypes, setValue]);

  // Clean up photo object URLs on unmount
  useEffect(() => {
    return () => {
      selectedPhotos.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [selectedPhotos]);

  // Amenity toggle handler
  const handleAmenityToggle = (amenityId) => {
    if (selectedAmenityIds.includes(amenityId)) {
      setValue(
        'amenityIds',
        selectedAmenityIds.filter((id) => id !== amenityId),
        { shouldValidate: true }
      );
    } else {
      setValue('amenityIds', [...selectedAmenityIds, amenityId], { shouldValidate: true });
    }
  };

  // Photo selection & validation
  const validateAndAddPhotos = (newFileList) => {
    setPhotoError('');
    const filesArray = Array.from(newFileList);

    if (filesArray.length === 0) return;

    if (selectedPhotos.length + filesArray.length > MAX_PHOTOS) {
      setPhotoError(`Maximum of ${MAX_PHOTOS} photos allowed per physical room.`);
      return;
    }

    const validNewItems = [];
    let err = '';

    for (const file of filesArray) {
      const ext = file.name.split('.').pop().toLowerCase();
      const isValidMime =
        ALLOWED_MIME_TYPES.includes(file.type.toLowerCase()) ||
        ['jpeg', 'jpg', 'png', 'webp'].includes(ext);

      if (!isValidMime) {
        err = `"${file.name}" has an unsupported format. Allowed formats: JPEG, PNG, WebP.`;
        break;
      }

      if (file.size > MAX_FILE_SIZE) {
        err = `"${file.name}" exceeds the maximum size limit of 5 MB.`;
        break;
      }

      const isDuplicate = selectedPhotos.some(
        (item) => item.file.name === file.name && item.file.size === file.size
      );
      if (isDuplicate) {
        err = `"${file.name}" has already been selected.`;
        break;
      }

      validNewItems.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (err) {
      setPhotoError(err);
    } else {
      setSelectedPhotos((prev) => [...prev, ...validNewItems]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removePhoto = (idToRemove) => {
    setSelectedPhotos((prev) => {
      const itemToRemove = prev.find((item) => item.id === idToRemove);
      if (itemToRemove?.previewUrl) {
        URL.revokeObjectURL(itemToRemove.previewUrl);
      }
      return prev.filter((item) => item.id !== idToRemove);
    });
  };

  // Safe Submission Flow
  const onSubmit = async (formData) => {
    if (!lodge?.id) {
      setFeedback({ type: 'danger', message: 'No lodge found. Please configure a lodge first.' });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);
    setPartialFailure(null);
    setUploadProgress(0);

    const { amenityIds, ...roomPayload } = formData;
    // Ensure maxOccupancy matches computed total
    roomPayload.maxOccupancy = totalMaxGuests;

    let createdRoom = null;

    try {
      // Step 1: Create room record in backend
      const res = await roomApi.createRoom(lodge.id, roomPayload);
      createdRoom = res.data;

      // Step 2: Assign room amenities if any were selected
      if (createdRoom?.id && amenityIds && amenityIds.length > 0) {
        try {
          await roomApi.updateRoomAmenities(createdRoom.id, amenityIds);
        } catch (amenityErr) {
          console.warn('Amenity assignment warning:', amenityErr);
        }
      }

      // Step 3: Upload photos if any were selected
      if (createdRoom?.id && selectedPhotos.length > 0) {
        try {
          const uploadFormData = new FormData();
          selectedPhotos.forEach((item) => {
            uploadFormData.append('images', item.file);
          });

          await imageApi.uploadRoomImages(createdRoom.id, uploadFormData, (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(pct);
            }
          });
        } catch (uploadErr) {
          console.error('Room photo upload failed after room creation:', uploadErr);
          const uploadErrMsg =
            uploadErr.response?.data?.message || uploadErr.message || 'Photo upload encountered an error.';

          // Partial failure: Room was created, but photos failed to upload
          queryClient.invalidateQueries({ queryKey: ['rooms'] });
          queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });

          setPartialFailure({
            roomId: createdRoom.id,
            roomNumber: createdRoom.roomNumber,
            message: uploadErrMsg,
          });
          setIsSubmitting(false);
          return;
        }
      }

      // Invalidate relevant caches
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });

      // Clean up object URLs
      selectedPhotos.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });

      // Navigate back with success state
      navigate('/admin/rooms', {
        state: {
          successMessage: `Physical Room #${createdRoom.roomNumber} created successfully!`,
        },
      });
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to create room. Please check the form and try again.';
      setFeedback({ type: 'danger', message: msg });
      setIsSubmitting(false);
    }
  };

  if (isLodgeLoading || isRoomTypesLoading || isAmenitiesLoading) {
    return <AuthLoadingSpinner />;
  }

  if (!lodge) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <Card className="p-8 text-center border-sand">
          <AlertCircle className="w-12 h-12 text-forest-600 mx-auto mb-4" />
          <h2 className="font-serif text-xl font-bold text-forest-950 mb-2">No Lodge Configured</h2>
          <p className="text-muted text-xs mb-6">
            You must create and configure a primary lodge before adding physical rooms.
          </p>
          <Link to="/admin/lodges">
            <Button type="button" variant="primary">
              Configure Lodge First
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 font-sans">
      {/* Top Navigation & Header */}
      <div>
        <Link
          to="/admin/rooms"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-forest-950 transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Physical Rooms
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-forest-950">Add Physical Room</h1>
            <p className="text-xs text-muted mt-1">
              Configure room inventory details, occupancy capacity, amenities, and gallery photos.
            </p>
          </div>
          <span className="self-start text-[11px] font-semibold px-3 py-1 rounded-full bg-forest-950/5 text-forest-800 border border-sand">
            Lodge: {lodge.name}
          </span>
        </div>
      </div>

      {/* Global Alerts */}
      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* Partial Failure Warning Banner */}
      {partialFailure && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider">Partial Creation Warning</h4>
              <p className="text-xs mt-1">
                Room <strong>#{partialFailure.roomNumber}</strong> was saved in the database, but photo upload encountered an issue: <em>{partialFailure.message}</em>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Link to={`/admin/rooms/${partialFailure.roomId}/images`}>
              <Button type="button" variant="primary" className="text-xs py-1.5 px-3">
                Manage Photos for Room #{partialFailure.roomNumber}
              </Button>
            </Link>
            <Link to="/admin/rooms">
              <Button type="button" variant="outline" className="text-xs py-1.5 px-3">
                Return to Rooms Inventory
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Main Creation Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        {/* Section A: Room Information */}
        <Card className="p-6 sm:p-8 border-sand space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand">
            <BedDouble className="w-5 h-5 text-forest-800" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950">Section A — Room Information</h2>
              <p className="text-[11px] text-muted">Primary room identification, pricing, and category</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5">
                Room Type *
              </label>
              <Select
                {...register('roomTypeId')}
                error={errors.roomTypeId?.message}
                options={roomTypes.map((rt) => ({
                  value: rt.id,
                  label: `${rt.name} (${rt.code || rt.slug || ''})`,
                }))}
              />
              {errors.roomTypeId && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.roomTypeId.message}</p>
              )}
            </div>

            <Input
              label="Room Number *"
              placeholder="e.g. 101, Villa A-2"
              error={errors.roomNumber?.message}
              {...register('roomNumber')}
            />

            <Input
              label="Room Display Name *"
              placeholder="e.g. Deluxe Forest View Suite"
              error={errors.name?.message}
              {...register('name')}
            />

            <Input
              label="Floor Level"
              type="number"
              placeholder="e.g. 1"
              error={errors.floor?.message}
              {...register('floor')}
            />

            <Input
              label="Price Per Night (INR) *"
              type="number"
              placeholder="e.g. 3500"
              error={errors.pricePerNight?.message}
              {...register('pricePerNight')}
            />

            <Input
              label="Bed Configuration"
              placeholder="e.g. 1 King Bed, or 2 Twin Beds"
              error={errors.bedConfiguration?.message}
              {...register('bedConfiguration')}
            />

            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5">
                Operational Status *
              </label>
              <Select
                {...register('status')}
                error={errors.status?.message}
                options={[
                  { value: 'ACTIVE', label: 'Active (Available for booking)' },
                  { value: 'MAINTENANCE', label: 'Maintenance (Temporarily unavailable)' },
                  { value: 'INACTIVE', label: 'Inactive (Hidden from public)' },
                ]}
              />
            </div>
          </div>

          <Textarea
            label="Room Description"
            placeholder="Highlight unique features, views, balconies, or furnishings for this physical room..."
            rows={3}
            error={errors.description?.message}
            {...register('description')}
          />

          {/* Room Specific Amenities Selection */}
          <div className="pt-2">
            <label className="block text-xs font-semibold text-charcoal mb-1.5">
              In-Room Specific Amenities
            </label>
            <p className="text-[11px] text-muted mb-3">
              Select amenities specific to this physical room. Property-wide amenities will be inherited automatically.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {amenities.map((amenity) => {
                const isSelected = selectedAmenityIds.includes(amenity.id);
                return (
                  <button
                    key={amenity.id}
                    type="button"
                    onClick={() => handleAmenityToggle(amenity.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left text-xs transition-all ${isSelected
                        ? 'border-forest-800 bg-forest-950/5 text-forest-950 font-semibold shadow-xs'
                        : 'border-sand hover:border-forest-700/40 text-charcoal bg-white'
                      }`}
                  >
                    <div
                      className={`w-4 h-4 rounded flex items-center justify-center border text-[10px] ${isSelected
                          ? 'border-forest-800 bg-forest-800 text-white'
                          : 'border-sand bg-white'
                        }`}
                    >
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </div>
                    <span className="truncate">{amenity.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Section B: Occupancy Capacity */}
        <Card className="p-6 sm:p-8 border-sand space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand">
            <Users className="w-5 h-5 text-forest-800" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950">Section B — Occupancy Capacity</h2>
              <p className="text-[11px] text-muted">
                Define maximum guest limits. Total guest limit is strictly derived.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5">
                Adults Capacity *
              </label>
              <input
                type="number"
                min="1"
                className="w-full px-3 py-2 text-xs rounded-lg border border-sand bg-white focus:outline-none focus:ring-1 focus:ring-forest-800 focus:border-forest-800 font-sans"
                placeholder="2"
                {...register('maxAdults')}
              />
              {errors.maxAdults && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.maxAdults.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5">
                Children Capacity *
              </label>
              <input
                type="number"
                min="0"
                className="w-full px-3 py-2 text-xs rounded-lg border border-sand bg-white focus:outline-none focus:ring-1 focus:ring-forest-800 focus:border-forest-800 font-sans"
                placeholder="0"
                {...register('maxChildren')}
              />
              {errors.maxChildren && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.maxChildren.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-charcoal mb-1.5 flex items-center justify-between">
                <span>Total Max Guests</span>
                <span className="text-[10px] text-forest-800 font-bold uppercase tracking-wider bg-forest-950/5 px-1.5 py-0.5 rounded">
                  Read-Only Formula
                </span>
              </label>
              <input
                type="number"
                readOnly
                tabIndex={-1}
                value={totalMaxGuests}
                className="w-full px-3 py-2 text-xs rounded-lg border border-sand bg-sand/30 text-forest-950 font-bold cursor-not-allowed select-none font-sans"
              />
              <p className="text-[11px] text-muted mt-1 flex items-center gap-1">
                <Info className="w-3 h-3 text-forest-700" />
                Adults ({computedAdults}) + Children ({computedChildren}) = {totalMaxGuests}
              </p>
            </div>
          </div>
          {errors.maxOccupancy && (
            <p className="text-[11px] text-rose-600 mt-1">{errors.maxOccupancy.message}</p>
          )}
        </Card>

        {/* Section C: Room Photos */}
        <Card className="p-6 sm:p-8 border-sand space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-sand">
            <div className="flex items-center gap-2.5">
              <UploadCloud className="w-5 h-5 text-forest-800" />
              <div>
                <h2 className="font-serif text-base font-bold text-forest-950">Section C — Room Photos</h2>
                <p className="text-[11px] text-muted">Upload up to 5 photos for this physical room</p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${selectedPhotos.length === MAX_PHOTOS
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-forest-950/5 text-forest-800 border-sand'
                }`}
            >
              {selectedPhotos.length} / {MAX_PHOTOS} Photos Selected
            </span>
          </div>

          {/* Drag & Drop Upload Zone */}
          <div
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files) validateAndAddPhotos(e.dataTransfer.files);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => {
              if (selectedPhotos.length < MAX_PHOTOS) {
                fileInputRef.current?.click();
              }
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${selectedPhotos.length >= MAX_PHOTOS
                ? 'opacity-60 cursor-not-allowed border-sand bg-sand/10'
                : dragOver
                  ? 'border-forest-800 bg-forest-950/5 scale-[0.99]'
                  : 'border-sand hover:border-forest-700/60 bg-white hover:bg-forest-950/[0.02]'
              }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => {
                if (e.target.files) validateAndAddPhotos(e.target.files);
              }}
              className="hidden"
              disabled={selectedPhotos.length >= MAX_PHOTOS || isSubmitting}
            />
            <div className="w-10 h-10 rounded-xl bg-forest-950/5 text-forest-800 flex items-center justify-center mx-auto mb-2.5">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-charcoal">
              {selectedPhotos.length >= MAX_PHOTOS
                ? 'Maximum 5 photos selected'
                : 'Click to select or drag and drop room photos'}
            </p>
            <p className="text-[11px] text-muted mt-1">
              Supports JPEG, PNG, WebP up to 5 MB each
            </p>
          </div>

          {/* Validation error message */}
          {photoError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-800 flex items-center justify-between">
              <span>{photoError}</span>
              <button
                type="button"
                onClick={() => setPhotoError('')}
                className="text-rose-600 hover:text-rose-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Photo Previews */}
          {selectedPhotos.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {selectedPhotos.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative group rounded-lg overflow-hidden border border-sand bg-sand/20 aspect-square shadow-2xs"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-1 left-1 bg-forest-950/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                      #{idx + 1}
                    </div>
                    <button
                      type="button"
                      onClick={() => removePhoto(item.id)}
                      disabled={isSubmitting}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-forest-950/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shadow-xs"
                      title="Remove photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="absolute bottom-0 inset-x-0 bg-forest-950/80 text-ivory text-[9px] px-1.5 py-0.5 truncate font-mono">
                      {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upload Progress Bar during submission */}
          {isSubmitting && selectedPhotos.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-semibold text-forest-800">
                <span>Uploading room photos to Cloudinary...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-sand/40 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-forest-800 h-full transition-all duration-200 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </Card>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-sand">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => navigate('/admin/rooms')}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
            className="min-w-[140px] justify-center inline-flex items-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Creating Room...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Create Room</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
