import { useState, useEffect, useRef, useMemo } from 'react';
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
import AmenitySelector from '../../components/amenities/AmenitySelector.jsx';
import {
  ArrowLeft,
  BedDouble,
  Users,
  UploadCloud,
  X,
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

  // 1b. Fetch Lodge-Wide Amenities for inheritance
  const { data: lodgeAmenitiesData } = useQuery({
    queryKey: ['lodge-amenities', lodge?.id],
    queryFn: () => lodgeApi.getLodgeAmenities(lodge.id),
    enabled: Boolean(lodge?.id),
  });

  const inheritedAmenityIds = useMemo(() => {
    return (lodgeAmenitiesData?.data || []).map((a) => a.id || a.amenityId).filter(Boolean);
  }, [lodgeAmenitiesData]);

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

  // Photo selection & validation
  const [photoErrors, setPhotoErrors] = useState([]);

  const validateAndAddPhotos = (newFileList) => {
    setPhotoError('');
    setPhotoErrors([]);
    const filesArray = Array.from(newFileList);

    if (filesArray.length === 0) return;

    const errors = [];
    const validNewPhotos = [];
    let currentCount = selectedPhotos.length;

    for (const file of filesArray) {
      if (currentCount >= MAX_PHOTOS) {
        errors.push({
          fileName: file.name,
          reason: `Maximum limit of ${MAX_PHOTOS} photos reached per room.`,
        });
        continue;
      }

      if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
        errors.push({
          fileName: file.name,
          reason: 'Invalid file type. Only JPEG, PNG, and WebP are allowed.',
        });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        errors.push({
          fileName: file.name,
          reason: `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 5 MB limit.`,
        });
        continue;
      }

      const isDuplicate = selectedPhotos.some(
        (item) => item.file.name === file.name && item.file.size === file.size
      );
      if (isDuplicate) {
        errors.push({
          fileName: file.name,
          reason: 'Photo already selected in this batch.',
        });
        continue;
      }

      validNewPhotos.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
      currentCount++;
    }

    if (errors.length > 0) {
      setPhotoErrors(errors);
    }

    if (validNewPhotos.length > 0) {
      setSelectedPhotos((prev) => [...prev, ...validNewPhotos]);
    }
  };

  const removePhoto = (idToRemove) => {
    setSelectedPhotos((prev) => {
      const target = prev.find((item) => item.id === idToRemove);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== idToRemove);
    });
    setPhotoErrors([]);
  };

  const onInvalid = (fieldErrors) => {
    const errorKeys = Object.keys(fieldErrors);
    if (errorKeys.length > 0) {
      const firstField = document.querySelector(`[name="${errorKeys[0]}"]`);
      if (firstField) {
        firstField.focus();
        firstField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const retryPhotoUpload = async () => {
    if (!partialFailure?.roomId || selectedPhotos.length === 0) return;
    setIsSubmitting(true);
    setUploadProgress(15);
    try {
      const filesToUpload = selectedPhotos.map((p) => p.file);
      await imageApi.uploadRoomImages(partialFailure.roomId, filesToUpload, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      });
      queryClient.invalidateQueries({ queryKey: ['rooms', lodge.id] });
      queryClient.invalidateQueries({ queryKey: ['public-rooms'] });
      navigate('/admin/rooms', {
        state: {
          successMessage: `Room ${partialFailure.roomNumber} photos uploaded successfully!`,
        },
      });
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || err.message || 'Retry failed. Please try again.';
      setPartialFailure((prev) => ({ ...prev, message: errorMsg }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmit = async (formData) => {
    setFeedback(null);
    setPartialFailure(null);
    setIsSubmitting(true);
    setUploadProgress(0);

    let createdRoom = null;

    try {
      if (!lodge?.id) {
        throw new Error('Lodge ID not available. Please ensure a lodge exists.');
      }

      const roomPayload = {
        roomNumber: formData.roomNumber,
        name: formData.name,
        description: formData.description || null,
        roomTypeId: formData.roomTypeId,
        pricePerNight: parseFloat(formData.pricePerNight),
        maxAdults: parseInt(formData.maxAdults, 10),
        maxChildren: parseInt(formData.maxChildren, 10),
        maxOccupancy: totalMaxGuests,
        bedConfiguration: formData.bedConfiguration || null,
        floor: formData.floor !== '' && formData.floor !== null && formData.floor !== undefined ? parseInt(formData.floor, 10) : null,
        status: formData.status || 'ACTIVE',
        amenityIds: selectedAmenityIds.filter((id) => !inheritedAmenityIds.includes(id)),
      };

      const res = await roomApi.createRoom(lodge.id, roomPayload);
      createdRoom = res?.data || res;
      const roomId = createdRoom?.id;

      if (!roomId) {
        throw new Error('Room created but ID not returned from server.');
      }

      if (selectedPhotos.length > 0) {
        try {
          const filesToUpload = selectedPhotos.map((p) => p.file);
          setUploadProgress(20);

          await imageApi.uploadRoomImages(roomId, filesToUpload, (progressEvent) => {
            if (progressEvent.total) {
              const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(percent);
            }
          });
        } catch (uploadErr) {
          const errorMsg =
            uploadErr.response?.data?.message ||
            uploadErr.message ||
            'Failed to upload room photos.';

          setPartialFailure({
            roomId,
            roomNumber: createdRoom.roomNumber,
            message: errorMsg,
          });
          setIsSubmitting(false);
          return;
        }
      }

      queryClient.invalidateQueries({ queryKey: ['rooms', lodge.id] });
      queryClient.invalidateQueries({ queryKey: ['public-rooms'] });

      navigate('/admin/rooms', {
        state: {
          successMessage: `Room ${createdRoom.roomNumber} created successfully!`,
        },
      });
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        err.message ||
        'An unexpected error occurred while creating the room.';
      setFeedback({ type: 'danger', message: errorMsg });
      setIsSubmitting(false);
    }
  };

  if (isLodgeLoading || isRoomTypesLoading || isAmenitiesLoading) {
    return <AuthLoadingSpinner />;
  }

  if (!lodge) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Alert variant="warning">
          Please configure and initialize your Lodge details before adding physical rooms.
        </Alert>
        <Link to="/admin/lodge">
          <Button type="button" variant="primary">
            Configure Lodge Details
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 font-sans pb-16">
      {/* Page Header */}
      <div>
        <Link
          to="/admin/rooms"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Physical Rooms
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
              Create Physical Room
            </h1>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
              Add a new physical unit (e.g. Room 101, Villa 4) with assigned category, capacity, pricing, and amenities.
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* Partial Failure Warning Banner */}
      {partialFailure && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider">Partial Creation Notice</h4>
              <p className="text-xs mt-1">
                Room <strong>{partialFailure.roomNumber}</strong> was created successfully, but photo upload encountered an issue: <em>{partialFailure.message}</em>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Button
              type="button"
              variant="primary"
              className="text-xs py-1.5 px-3"
              onClick={retryPhotoUpload}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Uploading Photos...' : 'Retry Photo Upload'}
            </Button>
            <Link to={`/admin/rooms/${partialFailure.roomId}/images`}>
              <Button type="button" variant="outline" className="text-xs py-1.5 px-3">
                Manage Photos
              </Button>
            </Link>
            <Link to="/admin/rooms">
              <Button type="button" variant="outline" className="text-xs py-1.5 px-3">
                Go to Rooms Inventory
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Creation Form */}
      <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-8">
        {Object.keys(errors).length > 0 && (
          <Alert
            type="error"
            title="Form Validation Failed"
            message="Please review and resolve the field errors below before creating the room."
          >
            <ul className="list-disc list-inside space-y-1 mt-2 text-xs">
              {Object.entries(errors).map(([field, err]) => (
                <li key={field}>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.querySelector(`[name="${field}"]`);
                      if (el) {
                        el.focus();
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                    className="hover:underline font-semibold text-left cursor-pointer"
                  >
                    {field}: {err?.message || 'Invalid value'}
                  </button>
                </li>
              ))}
            </ul>
          </Alert>
        )}
        {/* Section A: Room Information */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <BedDouble className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section A — Room Information
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Primary room identification, pricing, and category
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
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
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{errors.roomTypeId.message}</p>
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
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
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
            <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
              In-Room Specific Amenities
            </label>
            <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mb-3">
              Select amenities specific to this physical room. Property-wide amenities will be inherited automatically.
            </p>
            <AmenitySelector
              amenities={amenities}
              selectedIds={selectedAmenityIds}
              inheritedIds={inheritedAmenityIds}
              onChange={(ids) => setValue('amenityIds', ids, { shouldValidate: true })}
              gridCols="grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            />
          </div>
        </Card>

        {/* Section B: Occupancy Capacity */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <Users className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section B — Occupancy Capacity
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Define maximum guest limits. Total guest limit is strictly derived.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
                Adults Capacity *
              </label>
              <input
                type="number"
                min="1"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none focus:ring-1 focus:ring-[#B77952] font-sans"
                placeholder="2"
                {...register('maxAdults')}
              />
              {errors.maxAdults && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{errors.maxAdults.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5">
                Children Capacity *
              </label>
              <input
                type="number"
                min="0"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none focus:ring-1 focus:ring-[#B77952] font-sans"
                placeholder="0"
                {...register('maxChildren')}
              />
              {errors.maxChildren && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{errors.maxChildren.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mb-1.5 flex items-center justify-between">
                <span>Total Max Guests</span>
                <span className="text-[10px] text-[#B77952] dark:text-[#D79B72] font-bold uppercase tracking-wider bg-[#B77952]/10 px-1.5 py-0.5 rounded">
                  Read-Only Formula
                </span>
              </label>
              <input
                type="number"
                readOnly
                tabIndex={-1}
                value={totalMaxGuests}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] font-bold cursor-not-allowed select-none font-sans"
              />
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1 flex items-center gap-1">
                <Info className="w-3 h-3 text-[#B77952] dark:text-[#D79B72]" />
                Adults ({computedAdults}) + Children ({computedChildren}) = {totalMaxGuests}
              </p>
            </div>
          </div>
          {errors.maxOccupancy && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{errors.maxOccupancy.message}</p>
          )}
        </Card>

        {/* Section C: Room Photos */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <div className="flex items-center gap-2.5">
              <UploadCloud className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
              <div>
                <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Section C — Room Photos
                </h2>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                  Upload up to 5 photos for this physical room
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                selectedPhotos.length === MAX_PHOTOS
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                  : 'bg-[#F7F5F0] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] border-[#DCD7CF] dark:border-[#40515A]'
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
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              selectedPhotos.length >= MAX_PHOTOS
                ? 'opacity-60 cursor-not-allowed border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/50 dark:bg-[#101A20]/50'
                : dragOver
                ? 'border-[#B77952] dark:border-[#D79B72] bg-[#B77952]/10 dark:bg-[#B77952]/20 scale-[0.99]'
                : 'border-[#DCD7CF] dark:border-[#40515A] hover:border-[#B77952] bg-white dark:bg-[#101A20]'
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
            <div className="w-10 h-10 rounded-xl bg-[#F7F5F0] dark:bg-[#1B2A32] text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto mb-2.5">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              {selectedPhotos.length >= MAX_PHOTOS
                ? 'Maximum 5 photos selected'
                : 'Click to select or drag and drop room photos'}
            </p>
            <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">
              Supports JPEG, PNG, WebP up to 5 MB each
            </p>
          </div>

          {/* Validation error message */}
          {photoError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center justify-between">
              <span>{photoError}</span>
              <button
                type="button"
                onClick={() => setPhotoError('')}
                className="text-rose-600 dark:text-rose-400 hover:text-rose-900 dark:hover:text-rose-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* File-specific photo errors */}
          {photoErrors.length > 0 && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-xs font-medium text-rose-800 dark:text-rose-200 space-y-1">
              <div className="flex items-center justify-between font-bold text-rose-900 dark:text-rose-100">
                <span>File selection notices:</span>
                <button
                  type="button"
                  onClick={() => setPhotoErrors([])}
                  className="text-rose-600 dark:text-rose-400 hover:text-rose-900 dark:hover:text-rose-100 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <ul className="list-disc list-inside space-y-0.5 pl-1">
                {photoErrors.map((err, idx) => (
                  <li key={idx}>
                    <span className="font-semibold">{err.fileName}</span>: {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Photo Previews */}
          {selectedPhotos.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {selectedPhotos.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative group rounded-lg overflow-hidden border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0] dark:bg-[#101A20] aspect-square shadow-2xs"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-1 left-1 bg-[#1F3442]/90 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                      #{idx + 1}
                    </div>
                    <button
                      type="button"
                      onClick={() => removePhoto(item.id)}
                      disabled={isSubmitting}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#1F3442]/90 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shadow-xs"
                      title="Remove photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="absolute bottom-0 inset-x-0 bg-[#1F3442]/90 text-[#F7F5F0] text-[9px] px-1.5 py-0.5 truncate font-mono">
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
              <div className="flex justify-between text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
                <span>Uploading room photos...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#DCD7CF] dark:bg-[#40515A] h-2 rounded-full overflow-hidden">
                <div
                  className="bg-[#B77952] h-full transition-all duration-200 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </Card>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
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
