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
import Card from '../../components/ui/Card.jsx';
import { Link, useNavigate } from 'react-router-dom';
import { DoorOpen, Camera, Wrench, Pencil, Trash2, Plus } from 'lucide-react';

export default function AdminRoomsPage() {
  const navigate = useNavigate();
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
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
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
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });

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
      queryClient.invalidateQueries({ queryKey: ['admin-rooms'] });
      setFeedback({ type: 'success', message: 'Room deleted successfully.' });
      setDeletingRoom(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete room.';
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

    let currentAmenityIds;
    try {
      const res = await roomApi.getRoomAmenities(room.id);
      currentAmenityIds = (res.data || []).map((a) => a.id || a.amenityId);
    } catch {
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
      <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
        <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading lodge settings...</p>
      </Card>
    );
  }

  if (!lodge) {
    return (
      <Card className="p-8 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 space-y-4 text-center max-w-xl mx-auto bg-amber-50 dark:bg-amber-950/40">
        <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/60 rounded-full flex items-center justify-center mx-auto text-amber-700 dark:text-amber-300 font-bold text-xl">
          !
        </div>
        <h2 className="font-serif text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">Lodge Setup Required</h2>
        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
          You must create or configure your lodge profile before managing physical rooms.
        </p>
        <Link to="/admin/lodge">
          <Button type="button" variant="primary" className="mt-2">
            Configure Lodge First
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Physical Room Inventory</h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Manage physical rooms, operational status, nightly pricing, and assigned amenities.
          </p>
        </div>
        <Button type="button" variant="primary" onClick={() => navigate('/admin/rooms/new')} className="sm:self-start inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" />
          Add Physical Room
        </Button>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between ${feedback.type === 'success'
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
      <Card className="p-4 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] flex flex-col md:flex-row gap-4 items-center justify-between">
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
              className="text-xs text-[#B77952] dark:text-[#D79B72] font-semibold hover:underline px-2 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </Card>

      {/* Main Rooms Table/List */}
      {isRoomsLoading ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
          <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading rooms list...</p>
        </Card>
      ) : isError ? (
        <Card className="p-6 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40">
          <h3 className="font-bold text-base mb-1">Error Loading Rooms</h3>
          <p className="text-xs">{error?.response?.data?.message || 'Could not fetch rooms inventory.'}</p>
        </Card>
      ) : filteredRooms.length === 0 ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#B77952]/10 text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto">
            <DoorOpen className="w-6 h-6 text-[#B77952] dark:text-[#D79B72]" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              {rooms.length === 0 ? 'No Physical Rooms Added Yet' : 'No Rooms Match Filters'}
            </h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto mt-1">
              {rooms.length === 0
                ? 'Click "Add Physical Room" to add rooms 101, 102, etc. to your lodge inventory.'
                : 'Try adjusting your search term or filter criteria.'}
            </p>
          </div>
          {rooms.length === 0 && (
            <Button type="button" variant="primary" onClick={() => navigate('/admin/rooms/new')}>
              Add First Room
            </Button>
          )}
        </Card>
      ) : (
        <Card className="border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#1F3442] dark:bg-[#101A20] text-white dark:text-[#F7F5F0] text-[11px] uppercase tracking-wider font-semibold">
                  <th className="py-3.5 px-4">Room #</th>
                  <th className="py-3.5 px-4">Name & Category</th>
                  <th className="py-3.5 px-4">Price / Night</th>
                  <th className="py-3.5 px-4">Capacity</th>
                  <th className="py-3.5 px-4">Floor</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF] dark:divide-[#40515A] text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                {filteredRooms.map((room) => {
                  const roomType = roomTypes.find((rt) => rt.id === room.roomTypeId) || room.roomType;
                  return (
                    <tr key={room.id} className="hover:bg-[#FAF8F4]/80 dark:hover:bg-[#243640]/50 transition-colors">
                      <td className="py-4 px-4 font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                        <span className="inline-block px-2.5 py-1 bg-[#FAF8F4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] rounded-md font-mono text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                          {room.roomNumber}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">{room.name}</p>
                        <p className="text-xs text-[#B77952] dark:text-[#D79B72] font-medium">
                          {roomType ? roomType.name : 'Unassigned Category'}
                        </p>
                      </td>
                      <td className="py-4 px-4 font-serif font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                        ₹{Number(room.pricePerNight).toLocaleString('en-IN')}
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-medium text-[#1F3442] dark:text-[#F7F5F0]">{room.maxOccupancy} Guests</p>
                        <p className="text-[10px] text-[#38444B] dark:text-[#CDD5D8]">
                          {room.maxAdults} Adults, {room.maxChildren} Children
                        </p>
                      </td>
                      <td className="py-4 px-4 text-[#38444B] dark:text-[#CDD5D8]">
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
                            className="text-[10px] font-medium border border-[#DCD7CF] dark:border-[#40515A] rounded px-1.5 py-0.5 bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none"
                            title="Quick Status Change"
                          >
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="MAINTENANCE">MAINTENANCE</option>
                            <option value="INACTIVE">INACTIVE</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right space-x-1">
                        <Link
                          to={`/admin/rooms/${room.id}/images`}
                          className="inline-block p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#B77952] dark:hover:text-[#D79B72] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors"
                          title="Manage Room Photos"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          to={`/admin/rooms/${room.id}/maintenance`}
                          className="inline-block p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-amber-600 dark:hover:text-amber-400 hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors"
                          title="Manage Room Maintenance"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(room)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                          title="Edit Details & Amenities"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingRoom(room)}
                          className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                          title="Delete Room"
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

      {/* Create / Edit Room Modal grouped into 5 required sections */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingRoom ? `Edit Room ${editingRoom.roomNumber}` : 'Add Physical Room'}
      >
        <form onSubmit={handleSubmit(handleSaveRoom)} className="space-y-6">
          {/* Section 1: Basic Information */}
          <fieldset className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] space-y-4">
            <legend className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#B77952] dark:text-[#C7B6A0] bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-md">
              1. Basic Information
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Room Number *"
                placeholder="e.g. 101, 102, A-1"
                error={errors.roomNumber?.message}
                {...register('roomNumber')}
              />

              <Input
                label="Room Name *"
                placeholder="e.g. Deluxe Garden Room 101"
                error={errors.name?.message}
                {...register('name')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Room Category / Type *"
                error={errors.roomTypeId?.message}
                options={[
                  { value: '', label: '-- Select Room Category --' },
                  ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
                ]}
                {...register('roomTypeId')}
              />

              <Input
                label="Floor Level"
                type="number"
                placeholder="e.g. 1"
                error={errors.floor?.message}
                {...register('floor')}
              />
            </div>

            <Textarea
              label="Room Description"
              placeholder="Detailed description of room views, balcony, furnishings, etc."
              rows={2}
              error={errors.description?.message}
              {...register('description')}
            />
          </fieldset>

          {/* Section 2: Pricing */}
          <fieldset className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] space-y-4">
            <legend className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#B77952] dark:text-[#C7B6A0] bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-md">
              2. Pricing
            </legend>
            <Input
              label="Nightly Price (₹ INR) *"
              type="number"
              step="0.01"
              placeholder="e.g. 3500"
              error={errors.pricePerNight?.message}
              {...register('pricePerNight')}
            />
          </fieldset>

          {/* Section 3: Occupancy */}
          <fieldset className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] space-y-4">
            <legend className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#B77952] dark:text-[#C7B6A0] bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-md">
              3. Occupancy Capacity
            </legend>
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
                label="Total Max Guests *"
                type="number"
                error={errors.maxOccupancy?.message}
                {...register('maxOccupancy')}
              />
            </div>
          </fieldset>

          {/* Section 4: Room Features & Amenities */}
          <fieldset className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] space-y-4">
            <legend className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#B77952] dark:text-[#C7B6A0] bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-md">
              4. Room Features & Amenities
            </legend>
            <Input
              label="Bed Configuration"
              placeholder="e.g. 1 King Bed or 2 Twin Beds"
              error={errors.bedConfiguration?.message}
              {...register('bedConfiguration')}
            />

            <div>
              <label className="block text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider mb-2">
                Assigned In-Room Amenities
              </label>
              {amenities.length === 0 ? (
                <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] italic">No amenities found in global catalog.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-36 overflow-y-auto p-2.5 bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A]">
                  {amenities.map((amenity) => {
                    const isChecked = selectedAmenityIds.includes(amenity.id);
                    return (
                      <label
                        key={amenity.id}
                        className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${isChecked
                            ? 'bg-[#B77952]/10 text-[#B77952] dark:text-[#C7B6A0] border border-[#B77952]/30'
                            : 'hover:bg-[#FAF8F4] dark:hover:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0]'
                          }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleAmenityToggle(amenity.id)}
                          className="rounded border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] focus:ring-[#B77952]"
                        />
                        <span className="truncate">{amenity.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </fieldset>

          {/* Section 5: Status */}
          <fieldset className="p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-[#FAF8F4] dark:bg-[#101A20] space-y-4">
            <legend className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#B77952] dark:text-[#C7B6A0] bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-md">
              5. Operational Status
            </legend>
            <Select
              label="Room Status *"
              error={errors.status?.message}
              options={[
                { value: 'ACTIVE', label: 'ACTIVE (Operational & Visible)' },
                { value: 'MAINTENANCE', label: 'MAINTENANCE (Blocked)' },
                { value: 'INACTIVE', label: 'INACTIVE (Hidden)' },
              ]}
              {...register('status')}
            />
          </fieldset>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSaving}>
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

