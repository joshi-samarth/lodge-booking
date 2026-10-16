import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { amenityApi } from '../../api/amenity.api.js';
import { amenityFormSchema } from '../../schemas/amenity.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import Card from '../../components/ui/Card.jsx';
import { Sparkles, Pencil, Trash2 } from 'lucide-react';

export default function AdminAmenitiesPage() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAmenity, setEditingAmenity] = useState(null);
  const [deletingAmenity, setDeletingAmenity] = useState(null);
  const [feedback, setFeedback] = useState({ type: null, message: '' });

  // Query: Get all amenities
  const {
    data: amenitiesData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  const amenities = amenitiesData?.data || [];

  // Form Setup
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(amenityFormSchema),
    defaultValues: {
      name: '',
      icon: '',
    },
  });

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: (data) => amenityApi.createAmenity(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['all-amenities'] });
      setFeedback({ type: 'success', message: 'Amenity created successfully!' });
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to create amenity.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  // Update Mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => amenityApi.updateAmenity(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['all-amenities'] });
      setFeedback({ type: 'success', message: 'Amenity updated successfully!' });
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to update amenity.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => amenityApi.deleteAmenity(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['amenities'] });
      queryClient.invalidateQueries({ queryKey: ['all-amenities'] });
      setFeedback({ type: 'success', message: 'Amenity deleted successfully!' });
      setDeletingAmenity(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete amenity. It may be assigned to rooms or lodges.';
      setFeedback({ type: 'error', message: msg });
      setDeletingAmenity(null);
    },
  });

  const openCreateModal = () => {
    setEditingAmenity(null);
    reset({ name: '', icon: '' });
    setIsModalOpen(true);
  };

  const openEditModal = (amenity) => {
    setEditingAmenity(amenity);
    reset({
      name: amenity.name || '',
      icon: amenity.icon || '',
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingAmenity(null);
    reset({ name: '', icon: '' });
  };

  const onSubmit = (formData) => {
    setFeedback({ type: null, message: '' });
    if (editingAmenity) {
      updateMutation.mutate({ id: editingAmenity.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Amenity Catalog</h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Define global property and in-room features (Wi-Fi, AC, Parking, Swimming Pool).
          </p>
        </div>
        <Button type="button" variant="primary" onClick={openCreateModal} className="sm:self-start">
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Amenity
        </Button>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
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

      {/* Main Content */}
      {isLoading ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
          <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading amenities catalog...</p>
        </Card>
      ) : isError ? (
        <Card className="p-6 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30">
          <h3 className="font-bold text-base mb-1">Error Loading Amenities</h3>
          <p className="text-xs">{error?.response?.data?.message || 'Could not fetch amenity list.'}</p>
        </Card>
      ) : amenities.length === 0 ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#B77952]/10 text-[#B77952] dark:text-[#C7B6A0] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6 text-[#B77952]" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No Amenities Added Yet</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto mt-1">
              Create your first amenity (e.g. Wi-Fi, Parking, TV) to assign to rooms and property.
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Add First Amenity
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {amenities.map((amenity) => (
            <Card
              key={amenity.id}
              className="p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] flex items-center justify-between shadow-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] dark:text-[#C7B6A0] flex items-center justify-center font-bold text-sm">
                  {amenity.icon ? (
                    <span className="text-xs font-mono">{amenity.icon.substring(0, 3)}</span>
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#B77952]" />
                  )}
                </div>
                <div>
                  <h3 className="font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{amenity.name}</h3>
                  {amenity.icon && <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-mono">Icon: {amenity.icon}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(amenity)}
                  className="p-2 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                  title="Edit Amenity"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingAmenity(amenity)}
                  className="p-2 text-[#38444B] dark:text-[#CDD5D8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                  title="Delete Amenity"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingAmenity ? 'Edit Amenity' : 'Create Amenity'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Amenity Name *"
            placeholder="e.g. Free Wi-Fi, Air Conditioning, Swimming Pool"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Icon Key (optional)"
            placeholder="e.g. wifi, tv, pool, parking"
            error={errors.icon?.message}
            {...register('icon')}
          />
          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
              {editingAmenity ? 'Save Changes' : 'Create Amenity'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deletingAmenity}
        onClose={() => setDeletingAmenity(null)}
        onConfirm={() => deleteMutation.mutate(deletingAmenity.id)}
        title="Delete Amenity"
        message={`Are you sure you want to delete "${deletingAmenity?.name}"? If assigned to rooms or lodge, deletion will be rejected.`}
        confirmText="Delete Amenity"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

