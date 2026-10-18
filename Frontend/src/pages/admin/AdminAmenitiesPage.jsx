import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { amenityApi } from '../../api/amenity.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { amenityFormSchema } from '../../schemas/amenity.schema.js';
import {
  PERMITTED_AMENITY_ICONS,
  PREDEFINED_AMENITY_CATALOG,
  getAmenityIconComponent,
} from '../../utils/amenityIcons.js';
import { useToast } from '../../context/ToastContext.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import Card from '../../components/ui/Card.jsx';
import Alert from '../../components/ui/Alert.jsx';
import {
  Sparkles,
  Pencil,
  Trash2,
  Plus,
  Search,
  CheckCircle2,
  Check,
  Building2,
  DoorOpen,
} from 'lucide-react';

export default function AdminAmenitiesPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAmenity, setEditingAmenity] = useState(null);
  const [deletingAmenity, setDeletingAmenity] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [selectedIconId, setSelectedIconId] = useState('Sparkles');

  // Query: Get all amenities
  const {
    data: amenitiesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  // Query: Get primary lodge to inspect assigned lodge amenities for scope indicators
  const { data: lodgesData } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getAllLodges(),
  });

  const lodge = lodgesData?.data?.[0];
  const lodgeAmenityIds = useMemo(() => {
    return new Set((lodge?.amenities || []).map((la) => la.amenityId || la.amenity?.id));
  }, [lodge]);

  const amenities = useMemo(() => amenitiesData?.data || [], [amenitiesData]);

  // Form Setup
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(amenityFormSchema),
    defaultValues: {
      name: '',
      icon: 'Sparkles',
    },
  });

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: (data) => amenityApi.createAmenity(data),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: `Amenity "${vars.name}" created successfully.` });
      toast.success(`Amenity "${vars.name}" created.`);
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to create amenity.';
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    },
  });

  // Update Mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => amenityApi.updateAmenity(id, data),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: `Amenity updated successfully.` });
      toast.success('Amenity updated.');
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to update amenity.';
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => amenityApi.deleteAmenity(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['admin-lodges'] });
      setFeedback({ type: 'success', message: 'Amenity deleted successfully.' });
      toast.success('Amenity deleted.');
      setDeletingAmenity(null);
    },
    onError: (err) => {
      const msg =
        err?.response?.data?.message ||
        'Failed to delete amenity. It may currently be assigned to physical rooms or lodge.';
      setFeedback({ type: 'error', message: msg });
      toast.error(msg);
      setDeletingAmenity(null);
    },
  });

  const openCreateModal = (prefill = null) => {
    setEditingAmenity(null);
    const initialIcon = prefill?.icon || 'Sparkles';
    setSelectedIconId(initialIcon);
    reset({
      name: prefill?.name || '',
      icon: initialIcon,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (amenity) => {
    setEditingAmenity(amenity);
    const currentIcon = amenity.icon || 'Sparkles';
    setSelectedIconId(currentIcon);
    reset({
      name: amenity.name || '',
      icon: currentIcon,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingAmenity(null);
    reset({ name: '', icon: 'Sparkles' });
  };

  const onSubmit = (formData) => {
    setFeedback(null);
    const payload = {
      name: formData.name.trim(),
      icon: selectedIconId,
    };

    if (editingAmenity) {
      updateMutation.mutate({ id: editingAmenity.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleQuickAdd = (predefined) => {
    // Check if already exists in catalog (case-insensitive)
    const exists = amenities.some(
      (a) => a.name.trim().toLowerCase() === predefined.name.trim().toLowerCase()
    );
    if (exists) {
      toast.info(`"${predefined.name}" is already in your catalog.`);
      return;
    }

    createMutation.mutate({
      name: predefined.name,
      icon: predefined.icon,
    });
  };

  // Filter amenities by search query
  const filteredAmenities = useMemo(() => {
    if (!searchQuery.trim()) return amenities;
    const q = searchQuery.toLowerCase();
    return amenities.filter(
      (a) => a.name.toLowerCase().includes(q) || (a.icon && a.icon.toLowerCase().includes(q))
    );
  }, [amenities, searchQuery]);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-8 max-w-6xl mx-auto font-sans pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#B77952] dark:text-[#D79B72]">
            Facilities & Services
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight mt-1">
            Amenity Catalog Management
          </h1>
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Configure global property facilities and in-room amenities with validated Lucide icons.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={() => openCreateModal()}
          className="sm:self-start inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add Custom Amenity
        </Button>
      </div>

      {/* Feedback Messages */}
      {feedback && (
        <Alert
          type={feedback.type}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Predefined Amenity Quick Catalog (B1) */}
      <Card className="p-5 sm:p-6 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
          <div>
            <h2 className="text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B77952]" />
              Curated Facility Suggestions (1-Click Add)
            </h2>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
              Quickly populate standard hospitality facilities into your catalog without duplicate records.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#38444B] dark:text-[#CDD5D8]">
            {amenities.length} in Catalog
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {PREDEFINED_AMENITY_CATALOG.map((item) => {
            const Icon = getAmenityIconComponent(item.icon, item.name);
            const isAlreadyAdded = amenities.some(
              (a) => a.name.trim().toLowerCase() === item.name.trim().toLowerCase()
            );

            return (
              <button
                key={item.name}
                type="button"
                onClick={() => handleQuickAdd(item)}
                disabled={isAlreadyAdded || isSaving}
                title={isAlreadyAdded ? 'Already added to catalog' : `Add ${item.name}`}
                className={`p-3 rounded-xl border text-left transition-all flex flex-col items-start gap-2 focus:outline-none ${
                  isAlreadyAdded
                    ? 'bg-[#F7F5F0]/60 dark:bg-[#101A20]/60 border-[#DCD7CF] dark:border-[#40515A] opacity-65 cursor-default'
                    : 'bg-white dark:bg-[#243640] border-[#DCD7CF] dark:border-[#40515A] hover:border-[#B77952] dark:hover:border-[#D79B72] hover:shadow-sm cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-7 h-7 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] text-[#B77952] dark:text-[#D79B72] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  {isAlreadyAdded ? (
                    <span className="text-[10px] font-bold text-[#1EAA64] flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> In Catalog
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-[#B77952] dark:text-[#D79B72]">
                      + Add
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] truncate w-full">
                  {item.name}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#38444B]/60 dark:text-[#CDD5D8]/60" />
          <input
            type="text"
            placeholder="Search amenity catalog..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-xl text-xs text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 focus:outline-none focus:ring-1 focus:ring-[#B77952]"
          />
        </div>
        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
          Showing {filteredAmenities.length} of {amenities.length} amenities
        </p>
      </div>

      {/* Amenity Cards Grid (B4) */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card className="p-8 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] col-span-full">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
            <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">
              Loading amenity catalog...
            </p>
          </Card>
        </div>
      ) : isError ? (
        <Card className="p-6 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/40">
          <h3 className="font-bold text-base mb-1">Error Loading Catalog</h3>
          <p className="text-xs mb-3">{error?.response?.data?.message || 'Could not fetch amenities.'}</p>
          <Button type="button" variant="primary" onClick={() => refetch()}>
            Retry
          </Button>
        </Card>
      ) : filteredAmenities.length === 0 ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#B77952]/10 text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              {searchQuery ? 'No Matching Amenities Found' : 'Catalog is Currently Empty'}
            </h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto mt-1">
              {searchQuery
                ? `No amenities matched "${searchQuery}". Clear your search or create a new one.`
                : 'Click any suggestion above or add a custom amenity to get started.'}
            </p>
          </div>
          {searchQuery && (
            <Button type="button" variant="outline" onClick={() => setSearchQuery('')}>
              Clear Search
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAmenities.map((amenity) => {
            const Icon = getAmenityIconComponent(amenity.icon, amenity.name);
            const isAssignedToLodge = lodgeAmenityIds.has(amenity.id);

            return (
              <Card
                key={amenity.id}
                className="p-4 sm:p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] flex items-center justify-between shadow-xs transition-all hover:border-[#B77952]/60 dark:hover:border-[#D79B72]/60"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] dark:text-[#D79B72] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs sm:text-sm text-[#1F3442] dark:text-[#F7F5F0] truncate">
                      {amenity.name}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-mono text-[#38444B] dark:text-[#CDD5D8] bg-[#F7F5F0] dark:bg-[#243640] px-1.5 py-0.5 rounded border border-[#DCD7CF] dark:border-[#40515A]">
                        {amenity.icon || 'Sparkles'}
                      </span>
                      {isAssignedToLodge && (
                        <span className="text-[10px] font-semibold text-[#B77952] dark:text-[#D79B72] flex items-center gap-0.5">
                          <Building2 className="w-3 h-3" /> Lodge-Wide
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(amenity)}
                    className="p-2 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#F7F5F0] dark:hover:bg-[#243640] rounded-lg transition-colors cursor-pointer"
                    title="Edit Amenity & Icon"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingAmenity(amenity)}
                    className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                    title="Delete Amenity"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal with Lucide Icon Picker (B2) */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingAmenity ? `Edit Amenity: ${editingAmenity.name}` : 'Create New Amenity'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <Input
            label="Amenity Name *"
            placeholder="e.g. Free High-Speed Wi-Fi, Air Conditioning, Hot Water"
            error={errors.name?.message}
            {...register('name')}
          />

          {/* Lucide Icon Picker Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                Choose Lucide Icon *
              </label>
              <span className="text-[11px] font-mono text-[#B77952] dark:text-[#D79B72]">
                Selected: {selectedIconId}
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto p-2 border border-[#DCD7CF] dark:border-[#40515A] rounded-xl bg-[#F7F5F0]/40 dark:bg-[#101A20]/40">
              {PERMITTED_AMENITY_ICONS.map((opt) => {
                const IconComponent = opt.icon;
                const isSelected = selectedIconId === opt.id;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedIconId(opt.id);
                      setValue('icon', opt.id);
                    }}
                    className={`p-2 rounded-xl flex flex-col items-center gap-1 text-center transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] border-[#1F3442] dark:border-[#B77952] shadow-xs'
                        : 'bg-white dark:bg-[#1B2A32] text-[#38444B] dark:text-[#CDD5D8] border-[#DCD7CF] dark:border-[#40515A] hover:border-[#B77952]'
                    }`}
                    title={opt.label}
                  >
                    <IconComponent className="w-4 h-4 shrink-0" />
                    <span className="text-[9px] font-medium truncate w-full">{opt.id}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
            <Button type="button" variant="secondary" onClick={closeModal} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving
                ? 'Saving...'
                : editingAmenity
                ? 'Save Changes'
                : 'Create Amenity'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deletingAmenity)}
        onClose={() => setDeletingAmenity(null)}
        onConfirm={() => deleteMutation.mutate(deletingAmenity.id)}
        title="Delete Amenity"
        message={`Are you sure you want to delete "${deletingAmenity?.name}"? If it is currently assigned to physical rooms or lodge property, deletion will be safely rejected.`}
        confirmText="Delete Amenity"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
