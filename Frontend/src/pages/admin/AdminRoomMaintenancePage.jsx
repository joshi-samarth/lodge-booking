import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { roomApi } from '../../api/room.api.js';
import { roomBlockApi } from '../../api/roomBlock.api.js';
import { roomBlockFormSchema } from '../../schemas/roomBlock.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

export default function AdminRoomMaintenancePage() {
  const { roomId } = useParams();
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [deletingBlock, setDeletingBlock] = useState(null);
  const [feedback, setFeedback] = useState({ type: null, message: '' });

  // 1. Fetch Physical Room details
  const {
    data: roomData,
    isLoading: isRoomLoading,
    isError: isRoomError,
  } = useQuery({
    queryKey: ['room', roomId],
    queryFn: () => roomApi.getRoomById(roomId),
    enabled: Boolean(roomId),
  });

  const room = roomData?.data;

  // 2. Fetch scheduled maintenance blocks
  const {
    data: blocksData,
    isLoading: isBlocksLoading,
    isError: isBlocksError,
    error: blocksError,
  } = useQuery({
    queryKey: ['room-blocks', roomId],
    queryFn: () => roomBlockApi.getRoomBlocks(roomId),
    enabled: Boolean(roomId),
  });

  const sortedBlocks = useMemo(() => {
    const rawBlocks = blocksData?.data || [];
    return [...rawBlocks].sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  }, [blocksData]);

  // Form Setup
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(roomBlockFormSchema),
    defaultValues: {
      startDate: '',
      endDate: '',
      reason: '',
    },
  });

  // Mutations
  const saveBlockMutation = useMutation({
    mutationFn: ({ id, data }) => {
      if (id) {
        return roomBlockApi.updateRoomBlock(id, data);
      }
      return roomBlockApi.createRoomBlock(roomId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-blocks', roomId] });
      setFeedback({
        type: 'success',
        message: editingBlock ? 'Maintenance block updated successfully.' : 'Maintenance block created successfully.',
      });
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to save maintenance block. Check for date overlaps.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => roomBlockApi.deleteRoomBlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-blocks', roomId] });
      setFeedback({ type: 'success', message: 'Maintenance block deleted successfully.' });
      setDeletingBlock(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete maintenance block.';
      setFeedback({ type: 'error', message: msg });
      setDeletingBlock(null);
    },
  });

  const openCreateModal = () => {
    setEditingBlock(null);
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    reset({
      startDate: today,
      endDate: tomorrow,
      reason: 'Scheduled Servicing',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (block) => {
    setEditingBlock(block);
    const startStr = new Date(block.startDate).toISOString().split('T')[0];
    const endStr = new Date(block.endDate).toISOString().split('T')[0];
    reset({
      startDate: startStr,
      endDate: endStr,
      reason: block.reason || '',
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingBlock(null);
  };

  const onSubmit = (formData) => {
    setFeedback({ type: null, message: '' });
    saveBlockMutation.mutate({
      id: editingBlock?.id,
      data: formData,
    });
  };

  if (isRoomLoading) {
    return (
      <div className="bg-white dark:bg-[#1B2A32] p-12 text-center rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading room information...</p>
      </div>
    );
  }

  if (isRoomError || !room) {
    return (
      <div className="bg-rose-50 dark:bg-rose-950/30 p-8 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200 space-y-4 text-center max-w-xl mx-auto">
        <h2 className="text-lg font-bold">Physical Room Not Found</h2>
        <p className="text-sm text-rose-700 dark:text-rose-300">The requested room could not be loaded.</p>
        <Link to="/admin/rooms">
          <Button type="button">Back to Physical Rooms</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#C7B6A0] mb-1">
            <Link to="/admin/rooms" className="hover:underline">
              Rooms Inventory
            </Link>
            <span>/</span>
            <span className="text-[#38444B] dark:text-[#CDD5D8]">Room {room.roomNumber} Maintenance</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
              Maintenance Schedule — Room {room.roomNumber}
            </h1>
            <Badge status={room.status} />
          </div>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-sm mt-1">
            {room.name} ({room.roomType?.name || 'Standard'}) • Max Occupancy: {room.maxOccupancy}
          </p>
        </div>
        <div className="flex items-center gap-3 sm:self-start">
          <Link to="/admin/rooms">
            <Button type="button" variant="secondary">
              ← Back to Rooms
            </Button>
          </Link>
          <Button type="button" onClick={openCreateModal}>
            Schedule Block
          </Button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between ${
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

      {/* Range Semantics Banner */}
      <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 p-4 rounded-2xl text-xs text-amber-900 dark:text-amber-200 space-y-1">
        <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-100">
          <svg className="w-4 h-4 text-[#B77952]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>Half-Open Range Semantics [startDate, endDate)</span>
        </div>
        <p className="text-amber-800 dark:text-amber-300">
          End Date is non-inclusive (check-out date). Setting Start: 2026-10-10 & End: 2026-10-12 blocks nights 10 & 11.
        </p>
      </div>

      {/* Main Blocks Table */}
      {isBlocksLoading ? (
        <div className="bg-white dark:bg-[#1B2A32] p-12 text-center rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading maintenance schedule...</p>
        </div>
      ) : isBlocksError ? (
        <div className="bg-rose-50 dark:bg-rose-950/30 p-6 rounded-2xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200">
          <h3 className="font-bold text-base mb-1">Error Loading Blocks</h3>
          <p className="text-sm">{blocksError?.response?.data?.message || 'Could not fetch blocks.'}</p>
        </div>
      ) : sortedBlocks.length === 0 ? (
        <div className="bg-white dark:bg-[#1B2A32] p-12 text-center rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs space-y-4">
          <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No Scheduled Maintenance Blocks</h3>
          <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">
            Room {room.roomNumber} has no maintenance dates reserved. Click &quot;Schedule Block&quot; to add one.
          </p>
          <Button type="button" onClick={openCreateModal}>
            Schedule Block
          </Button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1B2A32] rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8F4] dark:bg-[#101A20] border-b border-[#DCD7CF] dark:border-[#40515A] text-[11px] uppercase tracking-wider font-bold text-[#38444B] dark:text-[#CDD5D8]">
                  <th className="py-3.5 px-4">Start Date</th>
                  <th className="py-3.5 px-4">End Date</th>
                  <th className="py-3.5 px-4">Reason / Notes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60 text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                {sortedBlocks.map((block) => {
                  const start = new Date(block.startDate).toISOString().split('T')[0];
                  const end = new Date(block.endDate).toISOString().split('T')[0];
                  return (
                    <tr key={block.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#243640] transition-colors">
                      <td className="py-4 px-4 font-bold font-mono text-[#1F3442] dark:text-[#F7F5F0]">{start}</td>
                      <td className="py-4 px-4 font-bold font-mono text-[#1F3442] dark:text-[#F7F5F0]">{end}</td>
                      <td className="py-4 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">{block.reason || 'N/A'}</td>
                      <td className="py-4 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(block)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] dark:hover:text-[#C7B6A0] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded-lg transition-colors cursor-pointer"
                          title="Edit Block"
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
                          onClick={() => setDeletingBlock(block)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                          title="Delete Block"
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingBlock ? 'Edit Maintenance Block' : 'Schedule Maintenance Block'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Start Date (YYYY-MM-DD) *"
              type="date"
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              label="End Date (YYYY-MM-DD) *"
              type="date"
              error={errors.endDate?.message}
              {...register('endDate')}
            />
          </div>

          <Input
            label="Reason / Notes"
            placeholder="e.g. AC Repair"
            error={errors.reason?.message}
            {...register('reason')}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saveBlockMutation.isPending}>
              {editingBlock ? 'Save Changes' : 'Create Block'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={!!deletingBlock}
        onClose={() => setDeletingBlock(null)}
        onConfirm={() => deleteMutation.mutate(deletingBlock.id)}
        title="Delete Maintenance Block"
        message="Are you sure you want to delete this maintenance block?"
        confirmText="Delete Block"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
