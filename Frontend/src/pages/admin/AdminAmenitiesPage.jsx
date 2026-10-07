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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Amenity Management</h1>
          <p className="text-slate-500 text-sm mt-1">
            Define properties and room features available across your lodge (e.g. Wi-Fi, Air Conditioning, TV).
          </p>
        </div>
        <Button type="button" onClick={openCreateModal} className="sm:self-start">
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Amenity
        </Button>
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

      {/* Main Content */}
      {isLoading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading amenities...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Error Loading Amenities</h3>
          <p className="text-sm">{error?.response?.data?.message || 'Could not fetch amenity list.'}</p>
        </div>
      ) : amenities.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">No Amenities Added Yet</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              Create your first amenity (e.g. Wi-Fi, Parking, TV) to assign them to lodge properties and rooms.
            </p>
          </div>
          <Button type="button" onClick={openCreateModal}>
            Add First Amenity
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {amenities.map((amenity) => (
            <div
              key={amenity.id}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center font-bold text-sm">
                  {amenity.icon ? (
                    <span className="text-xs uppercase font-mono">{amenity.icon.substring(0, 3)}</span>
                  ) : (
                    <span>✨</span>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-sm">{amenity.name}</h3>
                  {amenity.icon && <p className="text-xs text-slate-400 font-mono">Icon: {amenity.icon}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(amenity)}
                  className="p-2 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                  title="Edit Amenity"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingAmenity(amenity)}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Delete Amenity"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>
            </div>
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
            placeholder="e.g. Free Wi-Fi, Air Conditioning, Television"
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Icon identifier (optional)"
            placeholder="e.g. wifi, tv, snowflake, parking"
            error={errors.icon?.message}
            {...register('icon')}
          />
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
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
        message={`Are you sure you want to delete "${deletingAmenity?.name}"? If it is currently assigned to any room or lodge, deletion will be rejected.`}
        confirmText="Delete Amenity"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
