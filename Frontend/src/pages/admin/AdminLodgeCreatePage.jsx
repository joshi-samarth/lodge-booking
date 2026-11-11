import { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lodgeApi } from '../../api/lodge.api.js';
import { amenityApi } from '../../api/amenity.api.js';
import { imageApi } from '../../api/image.api.js';
import { lodgeFormSchema } from '../../schemas/lodge.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import AmenitySelector from '../../components/amenities/AmenitySelector.jsx';
import {
  ArrowLeft,
  Hotel,
  Sparkles,
  UploadCloud,
  X,
  AlertCircle,
  Clock,
  MapPin,
} from 'lucide-react';

const MAX_PHOTOS = 8;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function AdminLodgeCreatePage() {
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

  // Fetch all global amenities
  const { data: amenitiesData, isLoading: isAmenitiesLoading } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  const amenities = amenitiesData?.data || [];

  // Form Setup
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(lodgeFormSchema),
    defaultValues: {
      name: '',
      description: '',
      phone: '',
      email: '',
      addressLine: '',
      city: '',
      state: '',
      country: 'India',
      pincode: '',
      googleMapsUrl: '',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      houseRules: '',
      amenityIds: [],
    },
  });

  const selectedAmenityIds = watch('amenityIds') || [];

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
          reason: `Maximum limit of ${MAX_PHOTOS} photos allowed for property gallery.`,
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
    if (!partialFailure?.lodgeId || selectedPhotos.length === 0) return;
    setIsSubmitting(true);
    setUploadProgress(15);
    try {
      const filesToUpload = selectedPhotos.map((p) => p.file);
      await imageApi.uploadLodgeImages(partialFailure.lodgeId, filesToUpload, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      queryClient.invalidateQueries({ queryKey: ['lodges'] });
      navigate('/admin/lodges', {
        state: {
          successMessage: `Lodge "${partialFailure.lodgeName}" photos uploaded successfully!`,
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

    let createdLodge = null;

    try {
      const lodgePayload = {
        name: formData.name,
        description: formData.description,
        phone: formData.phone,
        email: formData.email,
        addressLine: formData.addressLine,
        city: formData.city,
        state: formData.state,
        country: formData.country,
        pincode: formData.pincode,
        googleMapsUrl: formData.googleMapsUrl || null,
        checkInTime: formData.checkInTime,
        checkOutTime: formData.checkOutTime,
        houseRules: formData.houseRules || null,
      };

      const res = await lodgeApi.createLodge(lodgePayload);
      createdLodge = res?.data || res;
      const lodgeId = createdLodge?.id;

      if (!lodgeId) {
        throw new Error('Lodge created but ID not returned from server.');
      }

      if (selectedAmenityIds.length > 0) {
        try {
          await lodgeApi.updateLodgeAmenities(lodgeId, selectedAmenityIds);
        } catch {
          // Log and continue with photo upload
        }
      }

      if (selectedPhotos.length > 0) {
        try {
          const filesToUpload = selectedPhotos.map((p) => p.file);
          setUploadProgress(20);

          await imageApi.uploadLodgeImages(lodgeId, filesToUpload, (progressEvent) => {
            if (progressEvent.total) {
              const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(percent);
            }
          });
        } catch (uploadErr) {
          const errorMsg =
            uploadErr.response?.data?.message ||
            uploadErr.message ||
            'Failed to upload property photos.';

          setPartialFailure({
            lodgeId,
            lodgeName: createdLodge.name,
            message: errorMsg,
          });
          setIsSubmitting(false);
          return;
        }
      }

      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      queryClient.invalidateQueries({ queryKey: ['lodges'] });

      navigate('/admin/lodges', {
        state: {
          successMessage: `Lodge "${createdLodge.name}" created successfully with amenities and gallery photos!`,
        },
      });
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        err.message ||
        'An unexpected error occurred while creating the lodge.';
      setFeedback({ type: 'danger', message: errorMsg });
      setIsSubmitting(false);
    }
  };

  if (isAmenitiesLoading) {
    return <AuthLoadingSpinner />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 font-sans pb-16">
      {/* Page Header */}
      <div>
        <Link
          to="/admin/lodges"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Lodges Overview
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
              Create New Property
            </h1>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
              Add a physical lodge, define property-wide amenities, operating rules, and gallery images.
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
                Lodge <strong>{partialFailure.lodgeName}</strong> was created successfully, but photo upload encountered an issue: <em>{partialFailure.message}</em>.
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
            <Link to="/admin/lodge/images">
              <Button type="button" variant="outline" className="text-xs py-1.5 px-3">
                Manage Photos
              </Button>
            </Link>
            <Link to="/admin/lodges">
              <Button type="button" variant="outline" className="text-xs py-1.5 px-3">
                Go to Lodges Overview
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
            message="Please review and correct the marked fields below before creating the lodge."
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
        {/* Section 1: Property Identity & Contact */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <Hotel className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section 1 — Property Details &amp; Contact
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Core identity and guest communication channels
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Input
              label="Lodge Name *"
              placeholder="e.g. Pinecrest Mountain Lodge"
              error={errors.name?.message}
              {...register('name')}
            />

            <Input
              label="Contact Phone Number *"
              placeholder="e.g. 9876543210 (10-digit Indian mobile)"
              error={errors.phone?.message}
              {...register('phone')}
            />

            <Input
              label="Official Contact Email *"
              type="email"
              placeholder="contact@pinecrestlodge.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Google Maps Share Link"
              placeholder="https://maps.app.goo.gl/..."
              error={errors.googleMapsUrl?.message}
              {...register('googleMapsUrl')}
            />
          </div>

          <Textarea
            label="Property Description *"
            placeholder="Introduce the lodge, surrounding nature, hospitality ethos, and experience..."
            rows={3}
            error={errors.description?.message}
            {...register('description')}
          />
        </Card>

        {/* Section 2: Address & Location */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <MapPin className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section 2 — Physical Address
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Complete location for guest navigability
              </p>
            </div>
          </div>

          <Input
            label="Street Address Line *"
            placeholder="e.g. Hilltop Valley Road, Near Tea Gardens"
            error={errors.addressLine?.message}
            {...register('addressLine')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5">
            <Input
              label="City *"
              placeholder="e.g. Munnar"
              error={errors.city?.message}
              {...register('city')}
            />

            <Input
              label="State / Province *"
              placeholder="e.g. Kerala"
              error={errors.state?.message}
              {...register('state')}
            />

            <Input
              label="Pincode / Postal Code *"
              placeholder="e.g. 685612"
              error={errors.pincode?.message}
              {...register('pincode')}
            />

            <Input
              label="Country *"
              placeholder="India"
              error={errors.country?.message}
              {...register('country')}
            />
          </div>
        </Card>

        {/* Section 3: Operating Policies & Check-in Times */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <Clock className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section 3 — Check-In Policies &amp; House Rules
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Operating schedule and guidelines for guests
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Input
              label="Check-In Time *"
              type="time"
              error={errors.checkInTime?.message}
              {...register('checkInTime')}
            />

            <Input
              label="Check-Out Time *"
              type="time"
              error={errors.checkOutTime?.message}
              {...register('checkOutTime')}
            />
          </div>

          <Textarea
            label="House Rules &amp; Guidelines"
            placeholder="Quiet hours after 10 PM, no indoor smoking, pet policy..."
            rows={3}
            error={errors.houseRules?.message}
            {...register('houseRules')}
          />
        </Card>

        {/* Section 4: Common Lodge Amenities */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <Sparkles className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
            <div>
              <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                Section 4 — Common Lodge Amenities
              </h2>
              <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                Property-wide amenities available to every physical room (e.g. Wi-Fi, Parking, Reception, Security)
              </p>
            </div>
          </div>

          <AmenitySelector
            amenities={amenities}
            selectedIds={selectedAmenityIds}
            onChange={(ids) => setValue('amenityIds', ids, { shouldValidate: true })}
            gridCols="grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
          />
        </Card>

        {/* Section 5: Common Lodge Photos */}
        <Card className="p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCD7CF] dark:border-[#40515A]">
            <div className="flex items-center gap-2.5">
              <UploadCloud className="w-5 h-5 text-[#B77952] dark:text-[#D79B72]" />
              <div>
                <h2 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  Section 5 — Property Gallery Photos
                </h2>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                  Upload up to {MAX_PHOTOS} photos (exterior, lobby, reception, grounds)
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

          {/* Drag & Drop Zone */}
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
                ? `Maximum ${MAX_PHOTOS} photos selected`
                : 'Click to browse or drag and drop property photos'}
            </p>
            <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">
              Supports JPEG, PNG, WebP up to 5 MB each
            </p>
          </div>

          {/* Error Message */}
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

          {/* Previews Grid */}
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

          {/* Upload Progress Bar */}
          {isSubmitting && selectedPhotos.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
                <span>Uploading property photos...</span>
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
            onClick={() => navigate('/admin/lodges')}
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
                <span>Creating Lodge...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Create Lodge</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
