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
import {
  ArrowLeft,
  Hotel,
  Sparkles,
  UploadCloud,
  X,
  CheckCircle2,
  AlertCircle,
  Clock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';

const MAX_PHOTOS = 5;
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

  // 1. Check if a lodge already exists
  const { data: lodgesData, isLoading: isLodgesLoading } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getAllLodges(),
  });

  const existingLodges = lodgesData?.data || [];
  const alreadyHasLodge = existingLodges.length > 0;

  // 2. Fetch All Global Amenities for multi-selection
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
      setPhotoError(`Maximum of ${MAX_PHOTOS} photos allowed for property gallery.`);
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
        err = `"${file.name}" has an unsupported format. Allowed: JPEG, PNG, WebP.`;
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
    setIsSubmitting(true);
    setFeedback(null);
    setPartialFailure(null);
    setUploadProgress(0);

    let createdLodge;

    try {
      // Step 1: Create lodge with common amenities
      const res = await lodgeApi.createLodge(formData);
      createdLodge = res.data;

      // Step 2: Upload common photos if any were selected
      if (createdLodge?.id && selectedPhotos.length > 0) {
        try {
          const uploadFormData = new FormData();
          selectedPhotos.forEach((item) => {
            uploadFormData.append('images', item.file);
          });

          await imageApi.uploadLodgeImages(createdLodge.id, uploadFormData, (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(pct);
            }
          });
        } catch (uploadErr) {
          console.error('Lodge photo upload failed after lodge creation:', uploadErr);
          const uploadErrMsg =
            uploadErr.response?.data?.message || uploadErr.message || 'Photo upload encountered an error.';

          queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });

          setPartialFailure({
            lodgeId: createdLodge.id,
            lodgeName: createdLodge.name,
            message: uploadErrMsg,
          });
          setIsSubmitting(false);
          return;
        }
      }

      // Invalidate relevant query caches
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      queryClient.invalidateQueries({ queryKey: ['lodge'] });

      // Clean up object URLs
      selectedPhotos.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });

      // Navigate back to overview page
      navigate('/admin/lodges');
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || 'Failed to create lodge. Please check your entries.';
      setFeedback({ type: 'danger', message: msg });
      setIsSubmitting(false);
    }
  };

  if (isLodgesLoading || isAmenitiesLoading) {
    return <AuthLoadingSpinner />;
  }

  // Prevent duplicate creation if single lodge policy applies
  if (alreadyHasLodge) {
    return (
      <div className="max-w-2xl mx-auto py-12 font-sans">
        <Card className="p-8 text-center border-sand dark:border-[#394940] bg-white dark:bg-[#202B26]">
          <ShieldCheck className="w-12 h-12 text-forest-700 dark:text-[#6EAA8D] mx-auto mb-4" />
          <h2 className="font-serif text-xl font-bold text-forest-950 dark:text-[#F4F1EA] mb-2">Primary Lodge Already Configured</h2>
          <p className="text-muted dark:text-[#B8C4BB] text-xs leading-relaxed mb-6">
            Your system operates on a single-property architecture, and <strong>{existingLodges[0].name}</strong> is currently active. You can manage or update existing property details directly.
          </p>
          <div className="flex justify-center gap-3">
            <Link to="/admin/lodges">
              <Button type="button" variant="outline">
                View Lodge Overview
              </Button>
            </Link>
            <Link to="/admin/lodge">
              <Button type="button" variant="primary">
                Edit Lodge Details
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 font-sans">
      {/* Top Breadcrumb & Header */}
      <div>
        <Link
          to="/admin/lodges"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted dark:text-[#B8C4BB] hover:text-forest-950 dark:hover:text-[#F4F1EA] transition-colors mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Lodge Overview
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-serif text-2xl font-bold text-forest-950 dark:text-[#F4F1EA]">Add Property / Lodge</h1>
            <p className="text-xs text-muted dark:text-[#B8C4BB] mt-1">
              Initialize primary property details, location, check-in policies, common amenities, and photos.
            </p>
          </div>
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
              <h4 className="text-xs font-bold uppercase tracking-wider">Partial Creation Notice</h4>
              <p className="text-xs mt-1">
                Lodge <strong>{partialFailure.lodgeName}</strong> was created successfully, but photo upload encountered an issue: <em>{partialFailure.message}</em>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Link to="/admin/lodge/images">
              <Button type="button" variant="primary" className="text-xs py-1.5 px-3">
                Upload Photos for {partialFailure.lodgeName}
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
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        {/* Section 1: Property Identity & Contact */}
        <Card className="p-6 sm:p-8 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand dark:border-[#394940]">
            <Hotel className="w-5 h-5 text-forest-800 dark:text-[#6EAA8D]" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950 dark:text-[#F4F1EA]">Section 1 — Property Details & Contact</h2>
              <p className="text-[11px] text-muted dark:text-[#B8C4BB]">Core identity and guest communication channels</p>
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
        <Card className="p-6 sm:p-8 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand dark:border-[#394940]">
            <MapPin className="w-5 h-5 text-forest-800 dark:text-[#6EAA8D]" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950 dark:text-[#F4F1EA]">Section 2 — Physical Address</h2>
              <p className="text-[11px] text-muted dark:text-[#B8C4BB]">Complete location for guest navigability</p>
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
        <Card className="p-6 sm:p-8 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand dark:border-[#394940]">
            <Clock className="w-5 h-5 text-forest-800 dark:text-[#6EAA8D]" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950 dark:text-[#F4F1EA]">Section 3 — Check-In Policies & House Rules</h2>
              <p className="text-[11px] text-muted dark:text-[#B8C4BB]">Operating schedule and guidelines for guests</p>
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
            label="House Rules & Guidelines"
            placeholder="Quiet hours after 10 PM, no indoor smoking, pet policy..."
            rows={3}
            error={errors.houseRules?.message}
            {...register('houseRules')}
          />
        </Card>

        {/* Section 4: Common Lodge Amenities (Part 6) */}
        <Card className="p-6 sm:p-8 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] space-y-6">
          <div className="flex items-center gap-2.5 pb-3 border-b border-sand dark:border-[#394940]">
            <Sparkles className="w-5 h-5 text-forest-800 dark:text-[#6EAA8D]" />
            <div>
              <h2 className="font-serif text-base font-bold text-forest-950 dark:text-[#F4F1EA]">Section 4 — Common Lodge Amenities</h2>
              <p className="text-[11px] text-muted dark:text-[#B8C4BB]">
                Property-wide amenities available to every physical room (e.g. Wi-Fi, Parking, Reception, Security)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {amenities.map((amenity) => {
              const isSelected = selectedAmenityIds.includes(amenity.id);
              return (
                <button
                  key={amenity.id}
                  type="button"
                  onClick={() => handleAmenityToggle(amenity.id)}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border text-left text-xs transition-all ${isSelected
                      ? 'border-forest-800 dark:border-[#6EAA8D] bg-forest-950/5 dark:bg-[#151D1A] text-forest-950 dark:text-[#F4F1EA] font-semibold shadow-xs'
                      : 'border-sand dark:border-[#394940] hover:border-forest-700/40 text-charcoal dark:text-[#B8C4BB] bg-white dark:bg-[#151D1A]'
                    }`}
                >
                  <div
                    className={`w-4 h-4 rounded flex items-center justify-center border text-[10px] ${isSelected
                        ? 'border-forest-800 dark:border-[#6EAA8D] bg-[#23473D] dark:bg-[#6EAA8D] text-white dark:text-[#101A16]'
                        : 'border-sand dark:border-[#394940] bg-white dark:bg-[#202B26]'
                      }`}
                  >
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </div>
                  <span className="truncate">{amenity.name}</span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Section 5: Common Lodge Photos (Part 5) */}
        <Card className="p-6 sm:p-8 border-sand dark:border-[#394940] bg-white dark:bg-[#202B26] space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-sand dark:border-[#394940]">
            <div className="flex items-center gap-2.5">
              <UploadCloud className="w-5 h-5 text-forest-800 dark:text-[#6EAA8D]" />
              <div>
                <h2 className="font-serif text-base font-bold text-forest-950 dark:text-[#F4F1EA]">Section 5 — Property Gallery Photos</h2>
                <p className="text-[11px] text-muted dark:text-[#B8C4BB]">Upload up to 5 photos (exterior, lobby, reception, grounds)</p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${selectedPhotos.length === MAX_PHOTOS
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                  : 'bg-forest-950/5 dark:bg-[#151D1A] text-forest-800 dark:text-[#6EAA8D] border-sand dark:border-[#394940]'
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
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${selectedPhotos.length >= MAX_PHOTOS
                ? 'opacity-60 cursor-not-allowed border-sand dark:border-[#394940] bg-sand/10 dark:bg-[#151D1A]/50'
                : dragOver
                  ? 'border-forest-800 dark:border-[#6EAA8D] bg-forest-950/5 dark:bg-[#151D1A] scale-[0.99]'
                  : 'border-sand dark:border-[#394940] hover:border-forest-700/60 bg-white dark:bg-[#151D1A] hover:bg-forest-950/[0.02]'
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
            <div className="w-10 h-10 rounded-xl bg-forest-950/5 dark:bg-[#202B26] text-forest-800 dark:text-[#6EAA8D] flex items-center justify-center mx-auto mb-2.5">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-charcoal dark:text-[#F4F1EA]">
              {selectedPhotos.length >= MAX_PHOTOS
                ? 'Maximum 5 photos selected'
                : 'Click to browse or drag and drop property photos'}
            </p>
            <p className="text-[11px] text-muted dark:text-[#B8C4BB] mt-1">
              Supports JPEG, PNG, WebP up to 5 MB each
            </p>
          </div>

          {/* Error Message */}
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

          {/* Previews Grid */}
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
                <span>Uploading property photos to Cloudinary...</span>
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
