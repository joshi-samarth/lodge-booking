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
import Card from '../../components/ui/Card.jsx';
import { CalendarDays, Wrench, Pencil, Trash2 } from 'lucide-react';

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
      <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
        <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading rooms inventory...</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Room Maintenance Blocks</h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Schedule date-specific room blocks for cleaning, repairs, or seasonal closures.
          </p>
        </div>
        {activeRoom && (
          <Button type="button" variant="primary" onClick={openCreateModal} className="sm:self-start">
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
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900/60'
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

      {/* Room Selection Bar */}
      <Card className="p-5 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] flex flex-col md:flex-row gap-4 items-center justify-between">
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
          <div className="flex items-center gap-4 bg-[#FAF8F4] dark:bg-[#101A20] p-3 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] w-full md:w-auto">
            <div>
              <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase tracking-wider">Status</p>
              <div className="mt-0.5">
                <Badge status={activeRoom.status} />
              </div>
            </div>
            <div className="border-l border-[#DCD7CF] dark:border-[#40515A] pl-4">
              <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] font-bold uppercase tracking-wider">Active Blocks</p>
              <p className="text-xs font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0]">{sortedBlocks.length} Windows</p>
            </div>
          </div>
        )}
      </Card>

      {/* Maintenance Info Banner */}
      <Card className="bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 p-4 text-xs text-amber-950 dark:text-amber-200 space-y-1">
        <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-200 font-serif">
          <CalendarDays className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <span>Date Range &amp; Maintenance Rules</span>
        </div>
        <p className="text-amber-900 dark:text-amber-300">
          • Blocks use half-open intervals <code className="font-mono bg-amber-100 dark:bg-amber-900/50 px-1 rounded">[startDate, endDate)</code>.
          A block from <strong>Oct 10 to Oct 12</strong> blocks nights Oct 10 & Oct 11; checkout is Oct 12.
        </p>
      </Card>

      {/* Main Blocks Table */}
      {isBlocksLoading ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
          <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading maintenance schedule...</p>
        </Card>
      ) : isError ? (
        <Card className="p-6 border-rose-200 text-rose-700 bg-rose-50 dark:bg-rose-950/30">
          <h3 className="font-bold text-base mb-1">Error Loading Blocks</h3>
          <p className="text-xs">{error?.response?.data?.message || 'Could not fetch maintenance schedule.'}</p>
        </Card>
      ) : sortedBlocks.length === 0 ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF8F4] dark:bg-[#101A20] text-[#B77952] flex items-center justify-center mx-auto border border-[#DCD7CF] dark:border-[#40515A]">
            <Wrench className="w-6 h-6 text-[#B77952]" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No Maintenance Blocks Scheduled</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto mt-1">
              Room {activeRoom?.roomNumber} has no scheduled maintenance blocks.
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Schedule First Block
          </Button>
        </Card>
      ) : (
        <Card className="border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#1F3442] dark:bg-[#101A20] text-white dark:text-[#F7F5F0] text-[11px] uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-4">Start Date (Check-in)</th>
                  <th className="py-3.5 px-4">End Date (Check-out)</th>
                  <th className="py-3.5 px-4">Reason / Notes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF] dark:divide-[#40515A] text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                {sortedBlocks.map((block) => {
                  const start = new Date(block.startDate).toISOString().split('T')[0];
                  const end = new Date(block.endDate).toISOString().split('T')[0];
                  return (
                    <tr key={block.id} className="hover:bg-[#FAF8F4]/80 dark:hover:bg-[#243640]/50 transition-colors">
                      <td className="py-4 px-4 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">{start}</td>
                      <td className="py-4 px-4 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">{end}</td>
                      <td className="py-4 px-4 font-medium text-[#1F3442] dark:text-[#F7F5F0]">
                        {block.reason || <span className="text-[#38444B] dark:text-[#CDD5D8] italic">No reason specified</span>}
                      </td>
                      <td className="py-4 px-4 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(block)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                          title="Edit Block Dates"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingBlock(block)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                          title="Delete Block"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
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
              label="Start Date *"
              type="date"
              error={errors.startDate?.message}
              {...register('startDate')}
            />
            <Input
              label="End Date *"
              type="date"
              error={errors.endDate?.message}
              {...register('endDate')}
            />
          </div>

          <p className="text-[11px] text-[#B77952] dark:text-[#D79B72] bg-[#B77952]/10 dark:bg-[#B77952]/20 p-2.5 rounded-xl border border-[#B77952]/30 dark:border-[#B77952]/40 font-medium">
            Note: End Date is the check-out date (guests can check in on this day).
          </p>

          <Input
            label="Reason / Servicing Notes"
            placeholder="e.g. Air Conditioner Repairs, Deep Cleaning"
            error={errors.reason?.message}
            {...register('reason')}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saveBlockMutation.isPending}>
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

