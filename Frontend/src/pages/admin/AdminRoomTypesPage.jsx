import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { roomTypeFormSchema } from '../../schemas/roomType.schema.js';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import Card from '../../components/ui/Card.jsx';
import AuthLoadingSpinner from '../../components/ui/AuthLoadingSpinner.jsx';
import { Tag } from 'lucide-react';

export default function AdminRoomTypesPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoomType, setEditingRoomType] = useState(null);
  const [deletingRoomType, setDeletingRoomType] = useState(null);

  // Fetch primary lodge
  const { data: lodgesData } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: () => lodgeApi.getLodges(),
  });

  const primaryLodge = lodgesData?.data?.[0];
  const lodgeId = primaryLodge?.id;

  // Fetch room types
  const { data: roomTypesData, isLoading, error } = useQuery({
    queryKey: ['admin-room-types', lodgeId],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(roomTypeFormSchema),
    defaultValues: { name: '' },
  });

  const openCreateModal = () => {
    setEditingRoomType(null);
    reset({ name: '' });
    setIsModalOpen(true);
  };

  const openEditModal = (roomType) => {
    setEditingRoomType(roomType);
    reset({ name: roomType.name });
    setIsModalOpen(true);
  };

  // Create / Update Mutation
  const saveMutation = useMutation({
    mutationFn: (formData) => {
      if (editingRoomType) {
        return roomTypeApi.updateRoomType(editingRoomType.id, formData);
      }
      return roomTypeApi.createRoomType(lodgeId, formData);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-room-types', lodgeId] });
      setIsModalOpen(false);
      setFeedback({ type: 'success', message: res.message || 'Room type saved successfully' });
    },
    onError: (err) => {
      setFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Failed to save room type' });
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => roomTypeApi.deleteRoomType(id),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['admin-room-types', lodgeId] });
      setDeletingRoomType(null);
      setFeedback({ type: 'success', message: res.message || 'Room type deleted successfully' });
    },
    onError: (err) => {
      setDeletingRoomType(null);
      setFeedback({ type: 'danger', message: err.response?.data?.message || err.message || 'Failed to delete room type' });
    },
  });

  const onSubmit = (formData) => {
    setFeedback(null);
    saveMutation.mutate(formData);
  };

  const roomTypes = roomTypesData?.data || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Categories</h1>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
            Define categories for your physical rooms (e.g. Deluxe Suite, Standard Room, Mountain Cottage).
          </p>
        </div>
        <Button type="button" variant="primary" onClick={openCreateModal} disabled={!lodgeId}>
          <span className="mr-1.5 text-base">+</span> Add Category
        </Button>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {error && (
        <Alert variant="danger">
          {error.response?.data?.message || error.message}
        </Alert>
      )}

      {!lodgeId && !isLoading && (
        <Alert variant="warning">
          Please initialize your Lodge Information before adding room types.
        </Alert>
      )}

      {/* Room Types Table / Card List */}
      {isLoading ? (
        <AuthLoadingSpinner />
      ) : roomTypes.length === 0 ? (
        <Card className="p-12 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#B77952]/10 text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto">
            <Tag className="w-6 h-6 text-[#B77952] dark:text-[#D79B72]" />
          </div>
          <h3 className="font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">No room categories added yet</h3>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto">
            Create room categories to classify your physical room inventory.
          </p>
          <Button type="button" variant="primary" onClick={openCreateModal} disabled={!lodgeId} className="text-xs">
            Create First Category
          </Button>
        </Card>
      ) : (
        <Card className="border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8F4] dark:bg-[#101A20] text-[#38444B] dark:text-[#CDD5D8] text-[11px] font-semibold uppercase tracking-wider border-b border-[#DCD7CF] dark:border-[#40515A]">
                  <th className="py-3.5 px-6">Category Name</th>
                  <th className="py-3.5 px-6">Slug</th>
                  <th className="py-3.5 px-6">Created Date</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60 text-xs font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                {roomTypes.map((rt) => (
                  <tr key={rt.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#243640] transition-colors">
                    <td className="py-4 px-6 font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{rt.name}</td>
                    <td className="py-4 px-6">
                      <span className="font-mono text-xs px-2 py-0.5 bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] dark:text-[#C7B6A0] rounded-md">
                        {rt.slug}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-xs text-[#38444B] dark:text-[#CDD5D8]">
                      {new Date(rt.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openEditModal(rt)}
                        className="py-1 px-2.5 text-xs"
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => setDeletingRoomType(rt)}
                        className="py-1 px-2.5 text-xs"
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingRoomType ? 'Edit Room Category' : 'Create Room Category'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Category Name *"
            placeholder="e.g. Deluxe Mountain Suite"
            error={errors.name?.message}
            {...register('name')}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting || saveMutation.isPending}>
              {editingRoomType ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deletingRoomType)}
        onClose={() => setDeletingRoomType(null)}
        onConfirm={() => deleteMutation.mutate(deletingRoomType?.id)}
        title="Delete Room Category"
        message={`Are you sure you want to delete "${deletingRoomType?.name}"? Associated physical rooms will block deletion.`}
        confirmText="Delete Category"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

