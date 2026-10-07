import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { roomBlockApi } from '../../api/roomBlock.api.js';
import { roomBlockFormSchema } from '../../schemas/roomBlock.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

export default function AdminMaintenancePage() {
  const queryClient = useQueryClient();
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState(null);
  const [deletingBlock, setDeletingBlock] = useState(null);
  const [feedback, setFeedback] = useState({ type: null, message: '' });

  // 1. Fetch primary lodge
  const { data: lodgeData, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['admin-lodges'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;

  // 2. Fetch all physical rooms
  const { data: roomsData, isLoading: isRoomsLoading } = useQuery({
    queryKey: ['rooms', lodge?.id],
    queryFn: () => roomApi.getRoomsByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });

  const rooms = roomsData?.data || [];
  const activeRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0];
  const activeRoomId = activeRoom?.id || '';

  // 3. Fetch scheduled maintenance blocks for selected room
  const {
    data: blocksData,
    isLoading: isBlocksLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['room-blocks', activeRoomId],
    queryFn: () => roomBlockApi.getRoomBlocks(activeRoomId),
    enabled: Boolean(activeRoomId),
  });

  // Chronological sorting by startDate ascending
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

  // Create / Edit Mutations
  const saveBlockMutation = useMutation({
    mutationFn: ({ id, data }) => {
      if (id) {
        return roomBlockApi.updateRoomBlock(id, data);
      }
      return roomBlockApi.createRoomBlock(activeRoomId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-blocks', activeRoomId] });
      setFeedback({
        type: 'success',
        message: editingBlock ? 'Maintenance block updated successfully.' : 'Maintenance block created successfully.',
      });
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to save maintenance block. Please check for date overlaps.';
      setFeedback({ type: 'error', message: msg });
      // Keep modal open so form values are preserved for correction
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => roomBlockApi.deleteRoomBlock(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['room-blocks', activeRoomId] });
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
      reason: 'Scheduled Routine Maintenance',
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

  if (isLodgeLoading || isRoomsLoading) {
    return (
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading rooms inventory...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Room Maintenance Scheduling</h1>
          <p className="text-slate-500 text-sm mt-1">
            Schedule date-specific maintenance blocks to prevent bookings during repairs or servicing.
          </p>
        </div>
        {activeRoom && (
          <Button type="button" onClick={openCreateModal} className="sm:self-start">
            <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Schedule Block
          </Button>
        )}
      </div>

      {/* Feedback Alert */}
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

      {/* Room Selection & Overview Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="w-full md:w-80">
          <Select
            label="Select Physical Room"
            value={activeRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            options={rooms.map((r) => ({
              value: r.id,
              label: `Room ${r.roomNumber} — ${r.name} (${r.status})`,
            }))}
          />
        </div>

        {activeRoom && (
          <div className="flex items-center gap-4 bg-slate-50 p-3 rounded-xl border border-slate-200 w-full md:w-auto">
            <div>
              <p className="text-xs text-slate-400 font-semibold uppercase">Operational Status</p>
              <div className="mt-0.5">
                <Badge status={activeRoom.status} />
              </div>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <p className="text-xs text-slate-400 font-semibold uppercase">Scheduled Blocks</p>
              <p className="text-sm font-bold text-slate-900">{sortedBlocks.length} Blocked Windows</p>
            </div>
          </div>
        )}
      </div>

      {/* Range Semantics & Status Distinction Banner */}
      <div className="bg-purple-50/80 border border-purple-200/80 p-4 rounded-2xl text-xs text-purple-900 space-y-1">
        <div className="flex items-center gap-2 font-bold text-purple-950">
          <svg className="w-4 h-4 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>Date Range Semantics & Status Rules</span>
        </div>
        <p>
          • Maintenance blocks use half-open interval semantics <code className="font-mono bg-purple-100 px-1 rounded">[startDate, endDate)</code>.
          A block from <strong>Oct 10 to Oct 12</strong> locks nights Oct 10 & Oct 11; guest check-out occurs on Oct 12.
        </p>
        <p>
          • Scheduling a RoomBlock locks specific date ranges without modifying the room&apos;s permanent operational status tag.
        </p>
      </div>

      {/* Main Blocks Table / List */}
      {isBlocksLoading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading maintenance schedule...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Error Loading Maintenance Blocks</h3>
          <p className="text-sm">{error?.response?.data?.message || 'Could not fetch room block schedule.'}</p>
        </div>
      ) : sortedBlocks.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">No Maintenance Blocks Scheduled</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              Room {activeRoom?.roomNumber} has no scheduled maintenance windows. Click &quot;Schedule Block&quot; to reserve service dates.
            </p>
          </div>
          <Button type="button" onClick={openCreateModal}>
            Schedule First Block
          </Button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  <th className="py-3.5 px-4">Start Date (Check-in)</th>
                  <th className="py-3.5 px-4">End Date (Check-out)</th>
                  <th className="py-3.5 px-4">Reason / Notes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {sortedBlocks.map((block) => {
                  const start = new Date(block.startDate).toISOString().split('T')[0];
                  const end = new Date(block.endDate).toISOString().split('T')[0];
                  return (
                    <tr key={block.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-4 px-4 font-bold text-slate-900 font-mono">{start}</td>
                      <td className="py-4 px-4 font-bold text-slate-900 font-mono">{end}</td>
                      <td className="py-4 px-4 font-medium text-slate-800">
                        {block.reason || <span className="text-slate-400 italic">No reason provided</span>}
                      </td>
                      <td className="py-4 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(block)}
                          className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Edit Block Dates"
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
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={
          editingBlock
            ? `Edit Maintenance Block (Room ${activeRoom?.roomNumber})`
            : `Schedule Maintenance Block (Room ${activeRoom?.roomNumber})`
        }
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

          <p className="text-[11px] text-purple-700 bg-purple-50 p-2.5 rounded-xl border border-purple-100">
            Note: Half-open interval range. End Date is the check-out date (unblocked).
          </p>

          <Input
            label="Reason / Notes (optional)"
            placeholder="e.g. AC Servicing, Painting, Bathroom Plumbing"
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

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deletingBlock}
        onClose={() => setDeletingBlock(null)}
        onConfirm={() => deleteMutation.mutate(deletingBlock.id)}
        title="Delete Maintenance Block"
        message="Are you sure you want to remove this maintenance block? Room availability will be restored for these dates."
        confirmText="Remove Block"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
