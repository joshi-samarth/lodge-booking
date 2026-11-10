import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lodgeApi } from '../../api/lodge.api.js';
import { amenityApi } from '../../api/amenity.api.js';
import { lodgeFormSchema } from '../../schemas/lodge.schema.js';
import Input from '../../components/ui/Input.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Alert from '../../components/ui/Alert.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import AmenitySelector from '../../components/amenities/AmenitySelector.jsx';
import { Camera, ExternalLink } from 'lucide-react';

export default function AdminLodgePage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState(null);
  const [userSelectedAmenityIds, setUserSelectedAmenityIds] = useState(null);

  // Fetch lodges
  const { data: lodgesData, isLoading: lodgesLoading, error: lodgesError } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getLodges(),
  });

  const primaryLodge = lodgesData?.data?.[0];
  const lodgeId = primaryLodge?.id;

  // Fetch global amenities
  const { data: allAmenitiesData } = useQuery({
    queryKey: ['all-amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  // Fetch current lodge amenities
  const { data: lodgeAmenitiesData, isLoading: isLodgeAmenitiesLoading } = useQuery({
    queryKey: ['lodge-amenities', lodgeId],
    queryFn: () => lodgeApi.getLodgeAmenities(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const selectedAmenityIds =
    userSelectedAmenityIds ?? (lodgeAmenitiesData?.data?.map((a) => a.id) ?? []);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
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
      latitude: '',
      longitude: '',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      houseRules: '',
    },
  });

  // Populate form values when lodge data is loaded
  useEffect(() => {
    if (primaryLodge) {
      reset({
        name: primaryLodge.name || '',
        description: primaryLodge.description || '',
        phone: primaryLodge.phone || '',
        email: primaryLodge.email || '',
        addressLine: primaryLodge.addressLine || '',
        city: primaryLodge.city || '',
        state: primaryLodge.state || '',
        country: primaryLodge.country || 'India',
        pincode: primaryLodge.pincode || '',
        googleMapsUrl: primaryLodge.googleMapsUrl || '',
        latitude: primaryLodge.latitude ?? '',
        longitude: primaryLodge.longitude ?? '',
        checkInTime: primaryLodge.checkInTime || '14:00',
        checkOutTime: primaryLodge.checkOutTime || '11:00',
        houseRules: primaryLodge.houseRules || '',
      });
    }
  }, [primaryLodge, reset]);

  // Create/Update Lodge Mutation
  const saveLodgeMutation = useMutation({
    mutationFn: (formData) => {
      if (lodgeId) {
        return lodgeApi.updateLodge(lodgeId, formData);
      }
      return lodgeApi.createLodge(formData);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: res.message || 'Lodge information saved successfully' });
    },
    onError: (err) => {
      setFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Failed to save lodge details' });
    },
  });

  // Lodge Amenities Mutation
  const saveAmenitiesMutation = useMutation({
    mutationFn: (amenityIds) => lodgeApi.updateLodgeAmenities(lodgeId, amenityIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lodge-amenities', lodgeId] });
      setFeedback({ type: 'success', message: 'Property-wide lodge amenities updated successfully' });
    },
    onError: (err) => {
      setFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Failed to update lodge amenities' });
    },
  });

  const onSubmit = (formData) => {
    setFeedback(null);
    saveLodgeMutation.mutate(formData);
  };

  const handleSaveAmenities = () => {
    if (!lodgeId || isLodgeAmenitiesLoading) return;
    setFeedback(null);
    saveAmenitiesMutation.mutate(selectedAmenityIds);
  };

  if (lodgesLoading) {
    return <AuthLoadingSpinner />;
  }

  const allAmenities = allAmenitiesData?.data || [];

  const sectionClass =
    'rounded-xl border border-[#DCD7CF] bg-white p-5 dark:border-[#40515A] dark:bg-[#1B2A32] sm:p-6';
  const saving = isSubmitting || saveLodgeMutation.isPending;

  return (
    <div className="mx-auto max-w-3xl pb-28 sm:pb-10">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F3442] dark:text-[#F7F5F0]">Lodge profile</h1>
          <p className="mt-1 text-sm text-[#38444B] dark:text-[#CDD5D8]">
            {primaryLodge
              ? 'What guests see about your lodge. The profile saves with the Save button at the bottom.'
              : 'Set up your lodge to start adding rooms.'}
          </p>
        </div>
        {primaryLodge && (
          <Link
            to="/admin/lodge/images"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#DCD7CF] bg-white px-4 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
          >
            <Camera className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> Lodge photos
          </Link>
        )}
      </div>

      <div className="space-y-4">
        {feedback && (
          <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
            {feedback.message}
          </Alert>
        )}
        {lodgesError && <Alert variant="danger">{lodgesError.response?.data?.message || lodgesError.message}</Alert>}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-5" noValidate>
        <section className={sectionClass} aria-labelledby="sec-property">
          <h2 id="sec-property" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Property information
          </h2>
          <div className="mt-4 space-y-4">
            <Input label="Lodge name" placeholder="Name shown on the website" error={errors.name?.message} {...register('name')} />
            <Textarea
              label="Description"
              rows={4}
              placeholder="A short introduction: location, atmosphere, who it suits"
              error={errors.description?.message}
              {...register('description')}
            />
          </div>
        </section>

        <section className={sectionClass} aria-labelledby="sec-contact">
          <h2 id="sec-contact" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Contact details
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Phone"
              type="tel"
              inputMode="tel"
              placeholder="+91 98765 43210"
              error={errors.phone?.message}
              {...register('phone')}
            />
            <Input
              label="Email"
              type="email"
              inputMode="email"
              placeholder="stay@yourlodge.com"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>
        </section>

        <section className={sectionClass} aria-labelledby="sec-address">
          <h2 id="sec-address" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Address and map
          </h2>
          <div className="mt-4 space-y-4">
            <Input label="Street address" placeholder="Building, street, area" error={errors.addressLine?.message} {...register('addressLine')} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="City" error={errors.city?.message} {...register('city')} />
              <Input label="State" error={errors.state?.message} {...register('state')} />
              <Input label="Country" error={errors.country?.message} {...register('country')} />
              <Input label="Pincode" inputMode="numeric" error={errors.pincode?.message} {...register('pincode')} />
            </div>
            <div className="space-y-1.5">
              <Input
                label="Google Maps link"
                type="url"
                inputMode="url"
                placeholder="Paste the share link from Google Maps"
                error={errors.googleMapsUrl?.message}
                helperText="In Google Maps, find your lodge, choose Share, then Copy link. Guests use this for directions."
                {...register('googleMapsUrl')}
              />
              {primaryLodge?.googleMapsUrl && (
                <a
                  href={primaryLodge.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#B77952] hover:underline dark:text-[#D79B72]"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open saved location
                </a>
              )}
            </div>
            <details className="rounded-lg border border-[#DCD7CF] p-3 dark:border-[#40515A]">
              <summary className="min-h-8 cursor-pointer text-sm font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                Map coordinates (optional)
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Latitude" inputMode="decimal" placeholder="For example 9.9312" error={errors.latitude?.message} {...register('latitude')} />
                <Input label="Longitude" inputMode="decimal" placeholder="For example 76.2673" error={errors.longitude?.message} {...register('longitude')} />
              </div>
            </details>
          </div>
        </section>

        <section className={sectionClass} aria-labelledby="sec-stay">
          <h2 id="sec-stay" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Check-in, check-out and rules
          </h2>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Check-in time"
                placeholder="14:00"
                helperText="24-hour format, for example 14:00"
                error={errors.checkInTime?.message}
                {...register('checkInTime')}
              />
              <Input
                label="Check-out time"
                placeholder="11:00"
                helperText="24-hour format, for example 11:00"
                error={errors.checkOutTime?.message}
                {...register('checkOutTime')}
              />
            </div>
            <Textarea
              label="House rules (optional)"
              rows={3}
              placeholder="Quiet hours, smoking policy, ID requirements"
              error={errors.houseRules?.message}
              {...register('houseRules')}
            />
          </div>
        </section>

        <div
          className="fixed inset-x-0 bottom-0 z-20 flex justify-end border-t border-[#DCD7CF] bg-white px-4 py-3 dark:border-[#40515A] dark:bg-[#1B2A32] sm:static sm:border-0 sm:bg-transparent sm:p-0 dark:sm:bg-transparent"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1F3442] px-8 text-sm font-semibold text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#B77952] dark:text-[#101A20] sm:w-auto"
          >
            {saving ? 'Saving...' : primaryLodge ? 'Save lodge profile' : 'Create lodge'}
          </button>
        </div>
      </form>

      {primaryLodge && (
        <section className={`${sectionClass} mt-5`} aria-labelledby="sec-amenities">
          <h2 id="sec-amenities" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Lodge amenities
          </h2>
          <p className="mt-1 text-sm text-[#38444B] dark:text-[#CDD5D8]">
            Facilities available to every guest, such as parking or Wi-Fi. These save separately from the profile above.
          </p>
          <div className="mt-4">
            <AmenitySelector
              amenities={allAmenities}
              selectedIds={selectedAmenityIds}
              onChange={setUserSelectedAmenityIds}
              disabled={isLodgeAmenitiesLoading || saveAmenitiesMutation.isPending}
            />
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={handleSaveAmenities}
              disabled={isLodgeAmenitiesLoading || saveAmenitiesMutation.isPending}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1F3442] px-6 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#B77952] dark:text-[#101A20] sm:w-auto"
            >
              {saveAmenitiesMutation.isPending ? 'Saving...' : 'Save amenities'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
