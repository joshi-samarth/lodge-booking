import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { roomApi } from '../../api/room.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { amenityApi } from '../../api/amenity.api.js';
import { roomFormSchema } from '../../schemas/room.schema.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Select from '../../components/ui/Select.jsx';
import Textarea from '../../components/ui/Textarea.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import { Link } from 'react-router-dom';

export default function AdminRoomsPage() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [deletingRoom, setDeletingRoom] = useState(null);
  const [feedback, setFeedback] = useState({ type: null, message: '' });

  // Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('');

  // 1. Fetch Lodge info
  const { data: lodgeData, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['lodge'],
    queryFn: async () => {
      const lodges = await lodgeApi.getAllLodges();
      return lodges?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;

  // 2. Fetch Room Types for dropdowns/filters
  const { data: roomTypesData } = useQuery({
    queryKey: ['room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: !!lodge?.id,
  });

  const roomTypes = roomTypesData?.data || [];

  // 3. Fetch All Amenities for multi-select
  const { data: amenitiesData } = useQuery({
    queryKey: ['amenities'],
    queryFn: () => amenityApi.getAllAmenities(),
  });

  const amenities = amenitiesData?.data || [];

  // 4. Fetch Physical Rooms
  const {
    data: roomsData,
    isLoading: isRoomsLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['rooms', lodge?.id],
    queryFn: () => roomApi.getRoomsByLodge(lodge.id),
    enabled: !!lodge?.id,
  });

  const rooms = roomsData?.data || [];

  // Form Setup
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(roomFormSchema),
    defaultValues: {
      roomNumber: '',
      name: '',
      description: '',
      roomTypeId: '',
      pricePerNight: '',
      maxAdults: 2,
      maxChildren: 0,
      maxOccupancy: 2,
      bedConfiguration: '',
      floor: '',
      status: 'ACTIVE',
      amenityIds: [],
    },
  });

  const selectedAmenityIds = watch('amenityIds') || [];

  // Toggle amenity selection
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

  // Status Change Mutation (quick status update from table/card)
  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => roomApi.updateRoomStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setFeedback({ type: 'success', message: 'Room status updated successfully.' });
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to update room status.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  // Save (Create/Update) Room Mutation
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveRoom = async (formData) => {
    if (!lodge?.id) return;
    setIsSaving(true);
    setFeedback({ type: null, message: '' });

    const { amenityIds, ...roomPayload } = formData;

    try {
      let savedRoom;
      if (editingRoom) {
        const res = await roomApi.updateRoom(editingRoom.id, roomPayload);
        savedRoom = res.data;
      } else {
        const res = await roomApi.createRoom(lodge.id, roomPayload);
        savedRoom = res.data;
      }

      // Step 2: Assign amenities
      let amenitySuccess = true;
      if (savedRoom?.id && amenityIds) {
        try {
          await roomApi.updateRoomAmenities(savedRoom.id, amenityIds);
        } catch (amenityErr) {
          amenitySuccess = false;
          console.error('Amenity assignment failed:', amenityErr);
        }
      }

      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });

      if (amenitySuccess) {
        setFeedback({
          type: 'success',
          message: editingRoom ? 'Room updated successfully!' : 'Room created successfully!',
        });
      } else {
        setFeedback({
          type: 'error',
          message: 'Room details saved, but amenity assignment encountered an error.',
        });
      }

      closeModal();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to save room details.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => roomApi.deleteRoom(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      setFeedback({ type: 'success', message: 'Room deleted successfully.' });
      setDeletingRoom(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete room. It may have booking records.';
      setFeedback({ type: 'error', message: msg });
      setDeletingRoom(null);
    },
  });

  const openCreateModal = () => {
    setEditingRoom(null);
    reset({
      roomNumber: '',
      name: '',
      description: '',
      roomTypeId: roomTypes[0]?.id || '',
      pricePerNight: '',
      maxAdults: 2,
      maxChildren: 0,
      maxOccupancy: 2,
      bedConfiguration: '1 King Bed',
      floor: 1,
      status: 'ACTIVE',
      amenityIds: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = async (room) => {
    setEditingRoom(room);
    setIsModalOpen(true);

    // Fetch room's currently assigned amenities
    let currentAmenityIds;
    try {
      const res = await roomApi.getRoomAmenities(room.id);
      currentAmenityIds = (res.data || []).map((a) => a.id || a.amenityId);
    } catch {
      // fallback
      currentAmenityIds = (room.roomAmenities || []).map((ra) => ra.amenityId || ra.amenity?.id);
    }

    reset({
      roomNumber: room.roomNumber || '',
      name: room.name || '',
      description: room.description || '',
      roomTypeId: room.roomTypeId || '',
      pricePerNight: room.pricePerNight || '',
      maxAdults: room.maxAdults ?? 2,
      maxChildren: room.maxChildren ?? 0,
      maxOccupancy: room.maxOccupancy ?? 2,
      bedConfiguration: room.bedConfiguration || '',
      floor: room.floor ?? '',
      status: room.status || 'ACTIVE',
      amenityIds: currentAmenityIds.filter(Boolean),
    });
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRoom(null);
  };

  // Filtered rooms list
  const filteredRooms = useMemo(() => {
    const rawRooms = roomsData?.data || [];
    return rawRooms.filter((room) => {
      const matchesSearch =
        !searchQuery.trim() ||
        room.roomNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        room.name?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = !selectedTypeFilter || room.roomTypeId === selectedTypeFilter;
      const matchesStatus = !selectedStatusFilter || room.status === selectedStatusFilter;

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [roomsData, searchQuery, selectedTypeFilter, selectedStatusFilter]);

  if (isLodgeLoading) {
    return (
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading lodge settings...</p>
      </div>
    );
  }

  if (!lodge) {
    return (
      <div className="bg-amber-50 p-8 rounded-2xl border border-amber-200 text-amber-900 space-y-4 text-center max-w-xl mx-auto">
        <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto text-amber-600 font-bold text-xl">
          !
        </div>
        <h2 className="text-lg font-bold">Lodge Setup Required</h2>
        <p className="text-sm text-amber-700">
          You must create or configure your lodge profile before managing physical rooms.
        </p>
        <Link to="/admin/lodge">
          <Button type="button" className="mt-2">
            Configure Lodge First
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Physical Room Inventory</h1>
          <p className="text-slate-500 text-sm mt-1">
            Manage your ~15 physical rooms, view operational statuses, prices, and assigned amenities.
          </p>
        </div>
        <Button type="button" onClick={openCreateModal} className="sm:self-start">
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Physical Room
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

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="w-full md:w-72">
          <Input
            placeholder="Search by room # or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="w-full sm:w-48">
            <Select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              options={[
                { value: '', label: 'All Room Types' },
                ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
              ]}
            />
          </div>

          <div className="w-full sm:w-44">
            <Select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'ACTIVE', label: 'ACTIVE' },
                { value: 'MAINTENANCE', label: 'MAINTENANCE' },
                { value: 'INACTIVE', label: 'INACTIVE' },
              ]}
            />
          </div>

          {(searchQuery || selectedTypeFilter || selectedStatusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedTypeFilter('');
                setSelectedStatusFilter('');
              }}
              className="text-xs text-purple-600 font-semibold hover:underline px-2"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Rooms Table/List */}
      {isRoomsLoading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading rooms list...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Error Loading Rooms</h3>
          <p className="text-sm">{error?.response?.data?.message || 'Could not fetch rooms inventory.'}</p>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              {rooms.length === 0 ? 'No Physical Rooms Added Yet' : 'No Rooms Match Filters'}
            </h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              {rooms.length === 0
                ? 'Click "Add Physical Room" to create room 101, 102, etc. and assign amenities.'
                : 'Try adjusting your search term or filter criteria.'}
            </p>
          </div>
          {rooms.length === 0 && (
            <Button type="button" onClick={openCreateModal}>
              Add First Room
            </Button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  <th className="py-3.5 px-4">Room #</th>
                  <th className="py-3.5 px-4">Name & Type</th>
                  <th className="py-3.5 px-4">Price / Night</th>
                  <th className="py-3.5 px-4">Occupancy</th>
                  <th className="py-3.5 px-4">Floor</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {filteredRooms.map((room) => {
                  const roomType = roomTypes.find((rt) => rt.id === room.roomTypeId) || room.roomType;
                  return (
                    <tr key={room.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-4 px-4 font-bold text-slate-900">
                        <span className="inline-block px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs">
                          {room.roomNumber}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-semibold text-slate-900 text-sm">{room.name}</p>
                        <p className="text-xs text-purple-600 font-medium">
                          {roomType ? roomType.name : 'Unknown Type'}
                        </p>
                      </td>
                      <td className="py-4 px-4 font-bold text-slate-900">
                        ₹{Number(room.pricePerNight).toLocaleString('en-IN')}
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-medium text-slate-800">{room.maxOccupancy} Persons</p>
                        <p className="text-[11px] text-slate-400">
                          {room.maxAdults} Adults, {room.maxChildren} Children
                        </p>
                      </td>
                      <td className="py-4 px-4 text-slate-600">
                        {room.floor !== null && room.floor !== undefined ? `Floor ${room.floor}` : 'N/A'}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              room.status === 'ACTIVE'
                                ? 'success'
                                : room.status === 'MAINTENANCE'
                                ? 'warning'
                                : 'neutral'
                            }
                          >
                            {room.status}
                          </Badge>
                          <select
                            value={room.status}
                            onChange={(e) =>
                              statusMutation.mutate({ id: room.id, status: e.target.value })
                            }
                            className="text-[11px] font-medium border border-slate-200 rounded-md px-1.5 py-0.5 bg-slate-50 text-slate-600 hover:border-slate-300 focus:outline-none"
                            title="Quick Status Change"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="MAINTENANCE">MAINTENANCE</option>
                            <option value="INACTIVE">INACTIVE</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right space-x-2">
                        <Link
                          to={`/admin/rooms/${room.id}/images`}
                          className="inline-block p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Manage Room Photos"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                        </Link>
                        <Link
                          to={`/admin/rooms/${room.id}/maintenance`}
                          className="inline-block p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Manage Room Maintenance Schedule"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(room)}
                          className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Edit Room Details & Amenities"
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
                          onClick={() => setDeletingRoom(room)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="Delete Room"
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

      {/* Create / Edit Room Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingRoom ? `Edit Room ${editingRoom.roomNumber}` : 'Add Physical Room'}
      >
        <form onSubmit={handleSubmit(handleSaveRoom)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Room Number *"
              placeholder="e.g. 101, 102, A-1"
              error={errors.roomNumber?.message}
              {...register('roomNumber')}
            />

            <Input
              label="Room Name *"
              placeholder="e.g. Executive Suite 101"
              error={errors.name?.message}
              {...register('name')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Room Type Category *"
              error={errors.roomTypeId?.message}
              options={[
                { value: '', label: '-- Select Room Type --' },
                ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
              ]}
              {...register('roomTypeId')}
            />

            <Input
              label="Price Per Night (₹ INR) *"
              type="number"
              step="0.01"
              placeholder="e.g. 2500"
              error={errors.pricePerNight?.message}
              {...register('pricePerNight')}
            />
          </div>

          <Textarea
            label="Room Description"
            placeholder="Detailed description of room view, furnishings, etc."
            rows={2}
            error={errors.description?.message}
            {...register('description')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Max Adults *"
              type="number"
              error={errors.maxAdults?.message}
              {...register('maxAdults')}
            />

            <Input
              label="Max Children *"
              type="number"
              error={errors.maxChildren?.message}
              {...register('maxChildren')}
            />

            <Input
              label="Max Occupancy *"
              type="number"
              error={errors.maxOccupancy?.message}
              {...register('maxOccupancy')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Bed Configuration"
              placeholder="e.g. 1 King Bed"
              error={errors.bedConfiguration?.message}
              {...register('bedConfiguration')}
            />

            <Input
              label="Floor Level"
              type="number"
              placeholder="e.g. 1"
              error={errors.floor?.message}
              {...register('floor')}
            />

            <Select
              label="Operational Status"
              error={errors.status?.message}
              options={[
                { value: 'ACTIVE', label: 'ACTIVE (Operational)' },
                { value: 'MAINTENANCE', label: 'MAINTENANCE' },
                { value: 'INACTIVE', label: 'INACTIVE' },
              ]}
              {...register('status')}
            />
          </div>

          {/* Room Amenities Multi-select */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Room Amenities Assignment
            </label>
            {amenities.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No amenities available in global catalog.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200">
                {amenities.map((amenity) => {
                  const isChecked = selectedAmenityIds.includes(amenity.id);
                  return (
                    <label
                      key={amenity.id}
                      className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        isChecked ? 'bg-purple-100 text-purple-900 border border-purple-200' : 'hover:bg-slate-200/60 text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleAmenityToggle(amenity.id)}
                        className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                      />
                      <span className="truncate">{amenity.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSaving}>
              {editingRoom ? 'Save Room Changes' : 'Create Room'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deletingRoom}
        onClose={() => setDeletingRoom(null)}
        onConfirm={() => deleteMutation.mutate(deletingRoom.id)}
        title="Delete Room"
        message={`Are you sure you want to delete room "${deletingRoom?.roomNumber} - ${deletingRoom?.name}"? This action cannot be undone.`}
        confirmText="Delete Room"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
