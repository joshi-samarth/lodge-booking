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
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Card from '../../components/ui/Card.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';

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

  // Populate amenity selections when fetched
  useEffect(() => {
    if (lodgeAmenitiesData?.data && userSelectedAmenityIds === null) {
      const fetchedIds = lodgeAmenitiesData.data.map((a) => a.id);
      setUserSelectedAmenityIds(fetchedIds);
    }
  }, [lodgeAmenitiesData, userSelectedAmenityIds]);

  const selectedAmenityIds = userSelectedAmenityIds ?? [];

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

  const handleAmenityToggle = (id) => {
    setUserSelectedAmenityIds((prev) => {
      const current = prev ?? [];
      return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    });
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

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-forest-950">Lodge Information</h1>
          <p className="text-xs text-muted mt-1">
            {primaryLodge
              ? 'View and update property details, contact info, check-in/out times, and property amenities.'
              : 'Initialize property details for your lodge.'}
          </p>
        </div>
        {primaryLodge && (
          <Link to="/admin/lodge/images">
            <Button type="button" variant="outline" className="sm:self-start">
              <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              Manage Property Photos
            </Button>
          </Link>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {lodgesError && (
        <Alert variant="danger">
          {lodgesError.response?.data?.message || lodgesError.message}
        </Alert>
      )}

      {/* Lodge Details Form */}
      <Card className="p-6 sm:p-8 border-sand">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <h2 className="font-serif text-base font-bold text-forest-950 pb-2 border-b border-sand">Basic Details & Contact</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Input
              label="Lodge Name *"
              placeholder="e.g. Pinecrest Mountain Lodge"
              error={errors.name?.message}
              {...register('name')}
            />

            <Input
              label="Phone Number *"
              placeholder="e.g. +91 9876543210"
              error={errors.phone?.message}
              {...register('phone')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Input
              label="Email Address *"
              type="email"
              placeholder="e.g. info@pinecrestlodge.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Check-In Time *"
                type="text"
                placeholder="14:00"
                error={errors.checkInTime?.message}
                {...register('checkInTime')}
              />
              <Input
                label="Check-Out Time *"
                type="text"
                placeholder="11:00"
                error={errors.checkOutTime?.message}
                {...register('checkOutTime')}
              />
            </div>
          </div>

          <Textarea
            label="Lodge Description *"
            rows={3}
            placeholder="Describe your lodge location, views, and atmosphere..."
            error={errors.description?.message}
            {...register('description')}
          />

          <h2 className="font-serif text-base font-bold text-forest-950 pt-4 pb-2 border-b border-sand">Address & Location</h2>

          <Input
            label="Address Line *"
            placeholder="e.g. 100 Mountain View Trail"
            error={errors.addressLine?.message}
            {...register('addressLine')}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Input label="City *" placeholder="Manali" error={errors.city?.message} {...register('city')} />
            <Input label="State *" placeholder="Himachal Pradesh" error={errors.state?.message} {...register('state')} />
            <Input label="Country *" placeholder="India" error={errors.country?.message} {...register('country')} />
            <Input label="Pincode *" placeholder="175131" error={errors.pincode?.message} {...register('pincode')} />
          </div>

          <div className="space-y-2">
            <Input
              label="Google Maps Location Link"
              type="url"
              placeholder="Paste your lodge's Google Maps share link"
              error={errors.googleMapsUrl?.message}
              {...register('googleMapsUrl')}
            />
            <p className="text-[11px] text-muted">
              Open Google Maps, find your lodge, click Share, then Copy Link.
            </p>
            {primaryLodge?.googleMapsUrl && (
              <div className="pt-1">
                <a
                  href={primaryLodge.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-xs font-semibold text-gold-700 hover:underline gap-1"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  Open Saved Location in Google Maps
                </a>
              </div>
            )}
          </div>

          <h2 className="font-serif text-base font-bold text-forest-950 pt-4 pb-2 border-b border-sand">House Rules</h2>

          <Textarea
            label="House Rules (Optional)"
            rows={3}
            placeholder="e.g. Quiet hours after 10 PM. No smoking inside rooms."
            error={errors.houseRules?.message}
            {...register('houseRules')}
          />

          <div className="flex justify-end pt-4">
            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting || saveLodgeMutation.isPending}
              className="px-8"
            >
              {primaryLodge ? 'Save Lodge Information' : 'Create Initial Lodge'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Lodge Property-Wide Amenities Section */}
      {primaryLodge && (
        <Card className="p-6 sm:p-8 border-sand space-y-6">
          <div>
            <h2 className="font-serif text-base font-bold text-forest-950">Property-Wide Amenities</h2>
            <p className="text-xs text-muted mt-1">
              Select amenities provided property-wide (e.g. Free Parking, Lounge Wi-Fi, Garden).
            </p>
          </div>

          {allAmenities.length === 0 ? (
            <p className="text-xs text-muted py-4">No global amenities created yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allAmenities.map((amenity) => {
                const isSelected = selectedAmenityIds.includes(amenity.id);
                return (
                  <button
                    key={amenity.id}
                    type="button"
                    onClick={() => handleAmenityToggle(amenity.id)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-semibold transition-all ${
                      isSelected
                        ? 'bg-gold-50 border-gold-300 text-gold-950 shadow-xs'
                        : 'bg-white border-sand text-charcoal hover:border-gold-300'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border text-xs ${
                        isSelected
                          ? 'bg-gold-600 border-gold-600 text-white'
                          : 'bg-white border-sand'
                      }`}
                    >
                      {isSelected && '✓'}
                    </div>
                    <span className="truncate">{amenity.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              variant="primary"
              onClick={handleSaveAmenities}
              isLoading={saveAmenitiesMutation.isPending}
              disabled={isLodgeAmenitiesLoading || saveAmenitiesMutation.isPending}
              className="px-6 text-xs"
            >
              Save Property Amenities
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

