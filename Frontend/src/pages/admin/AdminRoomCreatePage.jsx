import { useState, useEffect, useRef, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, UploadCloud, X, Camera, Info } from 'lucide-react';
import { roomApi } from '../../api/room.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { amenityApi } from '../../api/amenity.api.js';
import { imageApi } from '../../api/image.api.js';
import { roomFormSchema } from '../../schemas/room.schema.js';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Alert from '../../components/ui/Alert.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import AmenitySelector from '../../components/amenities/AmenitySelector.jsx';

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const EMPTY_VALUES = {
  roomNumber: '',
  name: '',
  description: '',
  roomTypeId: '',
  pricePerNight: '',
  maxAdults: 2,
  maxChildren: 0,
  maxOccupancy: 2,
  bedConfiguration: '',
  floor: '',
  status: 'ACTIVE',
  amenityIds: [],
};

function FormSection({ title, description, children }) {
  return (
    <section className="rounded-xl border border-[#DCD7CF] bg-white p-5 dark:border-[#40515A] dark:bg-[#1B2A32] sm:p-6">
      <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-[#38444B] dark:text-[#CDD5D8]">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

/**
 * One form for adding and editing a room. Editing reuses this page (route /admin/rooms/:roomId/edit),
 * so there is a single place to learn instead of a page for adding and a pop-up for editing.
 */
export default function AdminRoomCreatePage() {
  const { roomId } = useParams();
  const isEdit = Boolean(roomId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [feedback, setFeedback] = useState(null);
  const [partialFailure, setPartialFailure] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [photoErrors, setPhotoErrors] = useState([]);
  const [dragOver, setDragOver] = useState(false);

  const { data: lodgesData, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getAllLodges(),
  });
  const lodge = lodgesData?.data?.[0];

  const { data: lodgeAmenitiesData } = useQuery({
    queryKey: ['lodge-amenities', lodge?.id],
    queryFn: () => lodgeApi.getLodgeAmenities(lodge.id),
    enabled: Boolean(lodge?.id),
  });
  const inheritedAmenityIds = useMemo(
    () => (lodgeAmenitiesData?.data || []).map((a) => a.id || a.amenityId).filter(Boolean),
    [lodgeAmenitiesData]
  );

  const { data: roomTypesData, isLoading: isRoomTypesLoading } = useQuery({
    queryKey: ['room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });
  const roomTypes = useMemo(() => roomTypesData?.data || [], [roomTypesData]);

  const { data: amenitiesData, isLoading: isAmenitiesLoading } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });
  const amenities = amenitiesData?.data || [];

  // Edit mode data
  const { data: roomData, isLoading: isRoomLoading, isError: isRoomError } = useQuery({
    queryKey: ['admin-room', roomId],
    queryFn: () => roomApi.getRoomById(roomId),
    enabled: isEdit,
  });
  const { data: roomAmenitiesData, isLoading: isRoomAmenitiesLoading } = useQuery({
    queryKey: ['admin-room-amenities', roomId],
    queryFn: () => roomApi.getRoomAmenities(roomId),
    enabled: isEdit,
  });
  const { data: roomImagesData } = useQuery({
    queryKey: ['admin-room-images', roomId],
    queryFn: () => imageApi.getRoomImages(roomId),
    enabled: isEdit,
  });
  const existingPhotoCount = roomImagesData?.data?.length ?? 0;

  // Form values come from the server in edit mode, or sensible defaults when adding
  const formValues = useMemo(() => {
    if (isEdit) {
      const room = roomData?.data;
      if (!room || !roomAmenitiesData) return undefined;
      const current = (roomAmenitiesData.data || []).map((a) => a.id || a.amenityId).filter(Boolean);
      return {
        roomNumber: room.roomNumber || '',
        name: room.name || '',
        description: room.description || '',
        roomTypeId: room.roomTypeId || '',
        pricePerNight: room.pricePerNight ?? '',
        maxAdults: room.maxAdults ?? 2,
        maxChildren: room.maxChildren ?? 0,
        maxOccupancy: room.maxOccupancy ?? 2,
        bedConfiguration: room.bedConfiguration || '',
        floor: room.floor ?? '',
        status: room.status || 'ACTIVE',
        amenityIds: Array.from(new Set([...current, ...inheritedAmenityIds])),
      };
    }
    return {
      ...EMPTY_VALUES,
      roomTypeId: roomTypes[0]?.id || '',
      amenityIds: [...inheritedAmenityIds],
    };
  }, [isEdit, roomData, roomAmenitiesData, inheritedAmenityIds, roomTypes]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(roomFormSchema),
    defaultValues: EMPTY_VALUES,
    values: formValues,
    resetOptions: { keepDirtyValues: true },
  });

  const watchedAdults = watch('maxAdults');
  const watchedChildren = watch('maxChildren');
  const selectedAmenityIds = watch('amenityIds') || [];

  // Total guests is always adults plus children; the backend enforces the same rule
  const computedAdults = Math.max(1, parseInt(watchedAdults, 10) || 1);
  const computedChildren = Math.max(0, parseInt(watchedChildren, 10) || 0);
  const totalMaxGuests = computedAdults + computedChildren;

  useEffect(() => {
    setValue('maxOccupancy', totalMaxGuests, { shouldValidate: false });
  }, [totalMaxGuests, setValue]);

  // Release photo preview URLs
  useEffect(() => {
    return () => {
      selectedPhotos.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
    };
  }, [selectedPhotos]);

  const validateAndAddPhotos = (newFileList) => {
    setPhotoErrors([]);
    const filesArray = Array.from(newFileList);
    if (filesArray.length === 0) return;

    const issues = [];
    const accepted = [];
    let count = selectedPhotos.length;

    for (const file of filesArray) {
      if (count >= MAX_PHOTOS) {
        issues.push({ fileName: file.name, reason: `A room can have at most ${MAX_PHOTOS} photos.` });
        continue;
      }
      if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
        issues.push({ fileName: file.name, reason: 'Only JPEG, PNG and WebP images are allowed.' });
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        issues.push({
          fileName: file.name,
          reason: `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit is 5 MB.`,
        });
        continue;
      }
      if (selectedPhotos.some((item) => item.file.name === file.name && item.file.size === file.size)) {
        issues.push({ fileName: file.name, reason: 'This photo is already selected.' });
        continue;
      }
      accepted.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
      count += 1;
    }

    if (issues.length > 0) setPhotoErrors(issues);
    if (accepted.length > 0) setSelectedPhotos((prev) => [...prev, ...accepted]);
  };

  const removePhoto = (idToRemove) => {
    setSelectedPhotos((prev) => prev.filter((item) => item.id !== idToRemove));
    setPhotoErrors([]);
  };

  const onInvalid = (fieldErrors) => {
    const first = Object.keys(fieldErrors)[0];
    const el = first ? document.querySelector(`[name="${first}"]`) : null;
    if (el) {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const uploadProgressHandler = (e) => {
    if (e.total) setUploadProgress(Math.round((e.loaded * 100) / e.total));
  };

  const retryPhotoUpload = async () => {
    if (!partialFailure?.roomId || selectedPhotos.length === 0) return;
    setIsSubmitting(true);
    setUploadProgress(15);
    try {
      await imageApi.uploadRoomImages(
        partialFailure.roomId,
        selectedPhotos.map((p) => p.file),
        uploadProgressHandler
      );
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['public-rooms'] });
      navigate('/admin/rooms', {
        state: { successMessage: `Room ${partialFailure.roomNumber} saved and photos uploaded.` },
      });
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'The upload failed. Please try again.';
      setPartialFailure((prev) => ({ ...prev, message }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildPayload = (formData) => ({
    roomNumber: formData.roomNumber,
    name: formData.name,
    description: formData.description || null,
    roomTypeId: formData.roomTypeId,
    pricePerNight: parseFloat(formData.pricePerNight),
    maxAdults: parseInt(formData.maxAdults, 10),
    maxChildren: parseInt(formData.maxChildren, 10),
    maxOccupancy: totalMaxGuests,
    bedConfiguration: formData.bedConfiguration || null,
    floor:
      formData.floor !== '' && formData.floor !== null && formData.floor !== undefined
        ? parseInt(formData.floor, 10)
        : null,
    status: formData.status || 'ACTIVE',
  });

  const roomSpecificAmenityIds = () => selectedAmenityIds.filter((id) => !inheritedAmenityIds.includes(id));

  const onSubmit = async (formData) => {
    setFeedback(null);
    setPartialFailure(null);
    setIsSubmitting(true);
    setUploadProgress(0);

    try {
      if (!lodge?.id) throw new Error('Set up the lodge profile before adding rooms.');

      if (isEdit) {
        await roomApi.updateRoom(roomId, buildPayload(formData));
        try {
          await roomApi.updateRoomAmenities(roomId, roomSpecificAmenityIds());
        } catch (amenityErr) {
          setFeedback({
            type: 'error',
            message:
              (amenityErr.response?.data?.message || 'Amenities could not be saved.') +
              ' The other room details were saved. Press Save again to retry the amenities.',
          });
          setIsSubmitting(false);
          return;
        }
        queryClient.invalidateQueries({ queryKey: ['rooms'] });
        queryClient.invalidateQueries({ queryKey: ['admin-room', roomId] });
        queryClient.invalidateQueries({ queryKey: ['admin-room-amenities', roomId] });
        queryClient.invalidateQueries({ queryKey: ['public-rooms'] });
        navigate('/admin/rooms', { state: { successMessage: `Room ${formData.roomNumber} updated.` } });
        return;
      }

      const res = await roomApi.createRoom(lodge.id, { ...buildPayload(formData), amenityIds: roomSpecificAmenityIds() });
      const created = res?.data || res;
      if (!created?.id) throw new Error('The room was created but the server did not return its ID.');

      if (selectedPhotos.length > 0) {
        try {
          setUploadProgress(20);
          await imageApi.uploadRoomImages(created.id, selectedPhotos.map((p) => p.file), uploadProgressHandler);
        } catch (uploadErr) {
          setPartialFailure({
            roomId: created.id,
            roomNumber: created.roomNumber,
            message: uploadErr.response?.data?.message || uploadErr.message || 'Photo upload failed.',
          });
          setIsSubmitting(false);
          return;
        }
      }

      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['public-rooms'] });
      navigate('/admin/rooms', { state: { successMessage: `Room ${created.roomNumber} added.` } });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || err.message || 'Something went wrong while saving the room.',
      });
      setIsSubmitting(false);
    }
  };

  if (isLodgeLoading || isRoomTypesLoading || isAmenitiesLoading || (isEdit && (isRoomLoading || isRoomAmenitiesLoading))) {
    return <AuthLoadingSpinner label="Loading room form" />;
  }

  if (!lodge) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert type="warning" message="Set up the lodge profile before adding rooms." />
        <Link
          to="/admin/lodge"
          className="inline-flex min-h-11 items-center rounded-lg bg-[#1F3442] px-5 text-sm font-semibold text-white dark:bg-[#B77952] dark:text-[#101A20]"
        >
          Go to lodge profile
        </Link>
      </div>
    );
  }

  if (isEdit && (isRoomError || !roomData?.data)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Alert type="error" message="This room could not be found. It may have been deleted." />
        <Link to="/admin/rooms" className="text-sm font-semibold underline underline-offset-2">
          Back to rooms
        </Link>
      </div>
    );
  }

  const errorEntries = Object.entries(errors);
  const submitLabel = isSubmitting ? 'Saving...' : isEdit ? 'Save changes' : 'Add room';

  return (
    <div className="mx-auto max-w-3xl pb-28 sm:pb-12">
      <Link
        to="/admin/rooms"
        className="mb-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#38444B] hover:text-[#1F3442] dark:text-[#CDD5D8] dark:hover:text-[#F7F5F0]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to rooms
      </Link>
      <h1 className="text-2xl font-bold tracking-tight text-[#1F3442] dark:text-[#F7F5F0]">
        {isEdit ? `Edit room ${roomData.data.roomNumber}` : 'Add a room'}
      </h1>
      <p className="mt-1 text-sm text-[#38444B] dark:text-[#CDD5D8]">
        {isEdit
          ? 'Update the details guests see and the price they pay for new bookings.'
          : 'Fill in the details guests will see. You can add photos now or later.'}
      </p>

      <div className="mt-6 space-y-4">
        {feedback && <Alert type={feedback.type} message={feedback.message} onClose={() => setFeedback(null)} />}

        {partialFailure && (
          <Alert
            type="warning"
            title="Room added, photos not uploaded"
            message={`Room ${partialFailure.roomNumber} was added, but its photos failed: ${partialFailure.message}`}
            action={
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={retryPhotoUpload}
                  disabled={isSubmitting}
                  className="min-h-10 cursor-pointer rounded-lg bg-[#1F3442] px-4 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#B77952] dark:text-[#101A20]"
                >
                  {isSubmitting ? 'Uploading...' : 'Retry upload'}
                </button>
                <Link
                  to={`/admin/rooms/${partialFailure.roomId}/images`}
                  className="inline-flex min-h-10 items-center rounded-lg border border-current px-4 text-xs font-semibold"
                >
                  Manage photos
                </Link>
                <Link to="/admin/rooms" className="inline-flex min-h-10 items-center px-2 text-xs font-semibold underline">
                  Go to rooms
                </Link>
              </div>
            }
          />
        )}

        {errorEntries.length > 0 && (
          <Alert
            type="error"
            title="Please fix the highlighted fields"
            message={
              <ul className="mt-1 list-inside list-disc space-y-1">
                {errorEntries.map(([field, err]) => (
                  <li key={field}>{err?.message || 'Invalid value'}</li>
                ))}
              </ul>
            }
          />
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="mt-6 space-y-5" noValidate>
        <FormSection title="Basic information" description="How this room is identified and shown to guests.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Select
              label="Room type"
              {...register('roomTypeId')}
              error={errors.roomTypeId?.message}
              options={
                roomTypes.length > 0
                  ? roomTypes.map((rt) => ({ value: rt.id, label: rt.name }))
                  : [{ value: '', label: 'No room types yet' }]
              }
            />
            <Input
              label="Room number"
              placeholder="For example 101"
              autoComplete="off"
              error={errors.roomNumber?.message}
              {...register('roomNumber')}
            />
            <Input
              label="Room name"
              placeholder="For example Deluxe Double"
              autoComplete="off"
              error={errors.name?.message}
              {...register('name')}
            />
            <Input
              label="Floor (optional)"
              type="number"
              inputMode="numeric"
              placeholder="For example 1"
              error={errors.floor?.message}
              {...register('floor')}
            />
            <div className="sm:col-span-2">
              <Input
                label="Bed setup (optional)"
                placeholder="For example 1 king bed, or 2 single beds"
                error={errors.bedConfiguration?.message}
                {...register('bedConfiguration')}
              />
            </div>
          </div>
          <Textarea
            label="Description (optional)"
            placeholder="What makes this room special: view, size, furnishings"
            rows={3}
            error={errors.description?.message}
            {...register('description')}
          />
          {roomTypes.length === 0 && (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              You need at least one room type first.{' '}
              <Link to="/admin/room-types" className="font-semibold underline">
                Add a room type
              </Link>
            </p>
          )}
        </FormSection>

        <FormSection title="Price" description="The price for one night. Guests see this on the website.">
          <div className="max-w-xs">
            <Input
              label="Price per night (INR)"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="For example 3500"
              error={errors.pricePerNight?.message}
              {...register('pricePerNight')}
            />
          </div>
        </FormSection>

        <FormSection title="Guests" description="The most people this room can hold.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Input
              label="Adults"
              type="number"
              inputMode="numeric"
              min="1"
              error={errors.maxAdults?.message}
              {...register('maxAdults')}
            />
            <Input
              label="Children"
              type="number"
              inputMode="numeric"
              min="0"
              error={errors.maxChildren?.message}
              {...register('maxChildren')}
            />
            <div className="space-y-1">
              <label htmlFor="total-guests" className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                Total guests
              </label>
              <input
                id="total-guests"
                type="number"
                readOnly
                tabIndex={-1}
                value={totalMaxGuests}
                className="block min-h-11 w-full cursor-not-allowed rounded-lg border border-[#DCD7CF] bg-[#F0EBE4] px-3.5 py-2.5 text-base font-bold text-[#1F3442] dark:border-[#40515A] dark:bg-[#243640] dark:text-[#F7F5F0] sm:min-h-10 sm:text-sm"
              />
              <p className="flex items-center gap-1 text-xs text-[#38444B] dark:text-[#CDD5D8]">
                <Info className="h-3 w-3 shrink-0 text-[#B77952]" aria-hidden="true" />
                Calculated: {computedAdults} adults + {computedChildren} children
              </p>
            </div>
          </div>
          {errors.maxOccupancy && <p className="text-xs text-[#DC2626]">{errors.maxOccupancy.message}</p>}
        </FormSection>

        <FormSection
          title="Room features"
          description="Choose what this room offers. Features shared by the whole lodge are included automatically."
        >
          <AmenitySelector
            amenities={amenities}
            selectedIds={selectedAmenityIds}
            inheritedIds={inheritedAmenityIds}
            onChange={(ids) => setValue('amenityIds', ids, { shouldDirty: true })}
            gridCols="grid-cols-1 sm:grid-cols-2"
          />
        </FormSection>

        <FormSection
          title="Photos"
          description={isEdit ? 'Add, remove or reorder photos on the photos page.' : `Up to ${MAX_PHOTOS} photos, JPEG, PNG or WebP, 5 MB each.`}
        >
          {isEdit ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F7F5F0] p-4 dark:bg-[#101A20]">
              <p className="text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                {existingPhotoCount} of {MAX_PHOTOS} photos added
              </p>
              <Link
                to={`/admin/rooms/${roomId}/images`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#DCD7CF] bg-white px-4 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" /> Manage photos
              </Link>
            </div>
          ) : (
            <>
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
                className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  dragOver
                    ? 'border-[#B77952] bg-[#B77952]/10'
                    : 'border-[#DCD7CF] bg-white dark:border-[#40515A] dark:bg-[#101A20]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="room-photos"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    if (e.target.files) validateAndAddPhotos(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                  disabled={selectedPhotos.length >= MAX_PHOTOS || isSubmitting}
                />
                <UploadCloud className="mx-auto h-7 w-7 text-[#B77952]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                  {selectedPhotos.length} of {MAX_PHOTOS} photos selected
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={selectedPhotos.length >= MAX_PHOTOS || isSubmitting}
                  className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[#DCD7CF] bg-white px-5 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
                >
                  Choose photos
                </button>
                <p className="mt-2 hidden text-xs text-[#38444B] dark:text-[#CDD5D8] sm:block">or drag them here</p>
              </div>

              {photoErrors.length > 0 && (
                <Alert
                  type="error"
                  title="Some photos were not added"
                  onClose={() => setPhotoErrors([])}
                  message={
                    <ul className="list-inside list-disc space-y-0.5">
                      {photoErrors.map((e, i) => (
                        <li key={i}>
                          <span className="font-semibold">{e.fileName}</span>: {e.reason}
                        </li>
                      ))}
                    </ul>
                  }
                />
              )}

              {selectedPhotos.length > 0 && (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                  {selectedPhotos.map((item, idx) => (
                    <li
                      key={item.id}
                      className="relative aspect-square overflow-hidden rounded-lg border border-[#DCD7CF] bg-[#F7F5F0] dark:border-[#40515A] dark:bg-[#101A20]"
                    >
                      <img src={item.previewUrl} alt={`Selected photo ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(item.id)}
                        disabled={isSubmitting}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute right-1 top-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#1F3442]/90 text-white hover:bg-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {isSubmitting && selectedPhotos.length > 0 && (
                <div className="space-y-1.5" role="status">
                  <div className="flex justify-between text-xs font-semibold text-[#B77952]">
                    <span>Uploading photos</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCD7CF] dark:bg-[#40515A]">
                    <div className="h-full rounded-full bg-[#B77952] transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}
            </>
          )}
        </FormSection>

        <FormSection title="Availability" description="Decide whether guests can book this room.">
          <div className="max-w-md">
            <Select
              label="Status"
              {...register('status')}
              error={errors.status?.message}
              options={[
                { value: 'ACTIVE', label: 'Active - guests can book it' },
                { value: 'MAINTENANCE', label: 'Under maintenance - not bookable for now' },
                { value: 'INACTIVE', label: 'Inactive - hidden from guests' },
              ]}
            />
          </div>
        </FormSection>

        <div
          className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-3 border-t border-[#DCD7CF] bg-white px-4 py-3 dark:border-[#40515A] dark:bg-[#1B2A32] sm:static sm:border-0 sm:bg-transparent sm:p-0 dark:sm:bg-transparent"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => navigate('/admin/rooms')}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-[#DCD7CF] bg-white px-5 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] disabled:opacity-50 dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex min-h-11 min-w-32 cursor-pointer items-center justify-center rounded-lg bg-[#1F3442] px-6 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#B77952] dark:text-[#101A20]"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
