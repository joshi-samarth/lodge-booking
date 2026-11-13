import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DoorOpen, Camera, Wrench, Pencil, Trash2, Plus, Users, Search } from 'lucide-react';
import { roomApi, ALL_ROOMS_LIMIT } from '../../api/room.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import Badge from '../../components/ui/Badge.jsx';
import Alert from '../../components/ui/Alert.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import { formatCurrency } from '../../utils/formatCurrency.js';

const STATUS_LABEL = { ACTIVE: 'Active', MAINTENANCE: 'Maintenance', INACTIVE: 'Inactive' };
const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'INACTIVE', label: 'Inactive' },
];

const fieldClass =
  'min-h-11 w-full rounded-lg border border-[#DCD7CF] bg-white px-3 text-base text-[#1F3442] focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:border-[#40515A] dark:bg-[#101A20] dark:text-[#F7F5F0] dark:focus:ring-[#B77952]/40 sm:min-h-10 sm:text-sm';
const actionBase =
  'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#DCD7CF] px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A]';
const actionLink = `${actionBase} text-[#1F3442] hover:bg-[#F0EBE4] dark:text-[#F7F5F0] dark:hover:bg-[#243640]`;
const actionDanger = `${actionBase} text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30`;

export default function AdminRoomsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [deletingRoom, setDeletingRoom] = useState(null);
  const [feedback, setFeedback] = useState(
    location.state?.successMessage ? { type: 'success', message: location.state.successMessage } : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: lodge, isLoading: isLodgeLoading } = useQuery({
    queryKey: ['lodge'],
    queryFn: async () => (await lodgeApi.getAllLodges())?.data?.[0] || null,
  });

  const { data: roomTypesData } = useQuery({
    queryKey: ['room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });
  const roomTypes = useMemo(() => roomTypesData?.data || [], [roomTypesData]);

  const {
    data: roomsData,
    isLoading: isRoomsLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['rooms', lodge?.id],
    queryFn: () => roomApi.getRoomsByLodge(lodge.id, { limit: ALL_ROOMS_LIMIT }),
    enabled: Boolean(lodge?.id),
  });
  const rooms = useMemo(() => roomsData?.data || [], [roomsData]);

  const counts = useMemo(
    () => ({
      total: rooms.length,
      ACTIVE: rooms.filter((r) => r.status === 'ACTIVE').length,
      MAINTENANCE: rooms.filter((r) => r.status === 'MAINTENANCE').length,
      INACTIVE: rooms.filter((r) => r.status === 'INACTIVE').length,
    }),
    [rooms]
  );

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => roomApi.updateRoomStatus(id, status),
    onSuccess: (_data, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-rooms'] });
      setFeedback({ type: 'success', message: `Room status changed to ${STATUS_LABEL[status].toLowerCase()}.` });
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.response?.data?.message || 'The status could not be changed.' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => roomApi.deleteRoom(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-rooms'] });
      setFeedback({ type: 'success', message: 'Room deleted.' });
      setDeletingRoom(null);
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.response?.data?.message || 'The room could not be deleted.' });
      setDeletingRoom(null);
    },
  });

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      const matchesSearch = !q || room.roomNumber?.toLowerCase().includes(q) || room.name?.toLowerCase().includes(q);
      return (
        matchesSearch &&
        (!typeFilter || room.roomTypeId === typeFilter) &&
        (!statusFilter || room.status === statusFilter)
      );
    });
  }, [rooms, searchQuery, typeFilter, statusFilter]);

  const typeName = (room) => roomTypes.find((rt) => rt.id === room.roomTypeId)?.name || room.roomType?.name || 'No type';
  const hasFilters = Boolean(searchQuery || typeFilter || statusFilter);

  if (isLodgeLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-4" aria-busy="true">
        <Skeleton variant="rect" className="h-16" />
        <Skeleton variant="rect" className="h-64" />
      </div>
    );
  }

  if (!lodge) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          title="Set up your lodge first"
          description="Create the lodge profile before adding rooms."
          actionLabel="Go to lodge profile"
          actionTo="/admin/lodge"
        />
      </div>
    );
  }

  const statusControl = (room) => (
    <select
      aria-label={`Change status of room ${room.roomNumber}`}
      value={room.status}
      disabled={statusMutation.isPending}
      onChange={(e) => statusMutation.mutate({ id: room.id, status: e.target.value })}
      className="min-h-10 cursor-pointer rounded-lg border border-[#DCD7CF] bg-white px-2 text-sm text-[#1F3442] focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:border-[#40515A] dark:bg-[#101A20] dark:text-[#F7F5F0]"
    >
      {STATUS_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F3442] dark:text-[#F7F5F0]">Rooms</h1>
          <p className="mt-1 text-sm text-[#38444B] dark:text-[#CDD5D8]">
            Add rooms, set prices and capacity, and control which rooms guests can book.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin/rooms/new')}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#1F3442] px-5 text-sm font-semibold text-white hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] focus-visible:ring-offset-2 dark:bg-[#B77952] dark:text-[#101A20]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add room
        </button>
      </div>

      {feedback && <Alert type={feedback.type} message={feedback.message} onClose={() => setFeedback(null)} />}

      {/* Status summary doubles as a quick filter */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Filter rooms by status">
        {[
          { key: '', label: 'All rooms', value: counts.total },
          { key: 'ACTIVE', label: 'Active', value: counts.ACTIVE },
          { key: 'MAINTENANCE', label: 'Maintenance', value: counts.MAINTENANCE },
          { key: 'INACTIVE', label: 'Inactive', value: counts.INACTIVE },
        ].map((item) => {
          const on = statusFilter === item.key;
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={on}
              onClick={() => setStatusFilter(item.key)}
              className={`cursor-pointer rounded-xl border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] ${
                on
                  ? 'border-[#1F3442] bg-white dark:border-[#B77952] dark:bg-[#243640]'
                  : 'border-[#DCD7CF] bg-white hover:bg-[#FAF8F4] dark:border-[#40515A] dark:bg-[#1B2A32] dark:hover:bg-[#243640]'
              }`}
            >
              <span className="block text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">{item.value}</span>
              <span className="text-sm text-[#38444B] dark:text-[#CDD5D8]">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#38444B]/60 dark:text-[#CDD5D8]/60" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search rooms by number or name"
            placeholder="Search by room number or name"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`${fieldClass} pl-9`}
          />
        </div>
        <select
          aria-label="Filter by room type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className={`${fieldClass} cursor-pointer`}
        >
          <option value="">All room types</option>
          {roomTypes.map((rt) => (
            <option key={rt.id} value={rt.id}>
              {rt.name}
            </option>
          ))}
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTypeFilter('');
              setStatusFilter('');
            }}
            className="min-h-11 cursor-pointer px-3 text-sm font-semibold text-[#B77952] hover:underline dark:text-[#D79B72] sm:min-h-10"
          >
            Clear filters
          </button>
        )}
      </div>

      {isRoomsLoading ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton variant="rect" className="h-24" />
          <Skeleton variant="rect" className="h-24" />
          <Skeleton variant="rect" className="h-24" />
        </div>
      ) : isError ? (
        <EmptyState
          title="Rooms could not be loaded"
          description={error?.response?.data?.message || 'Check your connection and try again.'}
          actionLabel="Try again"
          onAction={() => refetch()}
        />
      ) : filteredRooms.length === 0 ? (
        <EmptyState
          icon={<DoorOpen className="h-6 w-6" />}
          title={rooms.length === 0 ? 'No rooms yet' : 'No rooms match these filters'}
          description={
            rooms.length === 0
              ? 'Add your first room so guests can start booking.'
              : 'Try a different search or clear the filters.'
          }
          actionLabel={rooms.length === 0 ? 'Add room' : undefined}
          onAction={rooms.length === 0 ? () => navigate('/admin/rooms/new') : undefined}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-[#DCD7CF] bg-white dark:border-[#40515A] dark:bg-[#1B2A32] md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">Rooms</caption>
              <thead>
                <tr className="bg-[#F0EBE4] text-xs font-semibold uppercase tracking-wider text-[#38444B] dark:bg-[#243640] dark:text-[#CDD5D8]">
                  <th scope="col" className="px-4 py-3">Room</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  <th scope="col" className="px-4 py-3">Price / night</th>
                  <th scope="col" className="px-4 py-3">Guests</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF] text-sm text-[#1F3442] dark:divide-[#40515A] dark:text-[#F7F5F0]">
                {filteredRooms.map((room) => (
                  <tr key={room.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#243640]/50">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{room.name}</p>
                      <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                        Room {room.roomNumber}
                        {room.floor !== null && room.floor !== undefined ? ` · Floor ${room.floor}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#38444B] dark:text-[#CDD5D8]">{typeName(room)}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(room.pricePerNight)}</td>
                    <td className="px-4 py-3">{room.maxOccupancy}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge status={room.status}>{STATUS_LABEL[room.status] || room.status}</Badge>
                        {statusControl(room)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link to={`/admin/rooms/${room.id}/edit`} className={actionLink}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                        </Link>
                        <Link
                          to={`/admin/rooms/${room.id}/images`}
                          className={actionLink}
                          aria-label={`Photos for room ${room.roomNumber}`}
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" /> Photos
                        </Link>
                        <Link
                          to={`/admin/rooms/${room.id}/maintenance`}
                          className={actionLink}
                          aria-label={`Maintenance for room ${room.roomNumber}`}
                        >
                          <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> Maintenance
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeletingRoom(room)}
                          aria-label={`Delete room ${room.roomNumber}`}
                          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#38444B] hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-[#CDD5D8] dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {filteredRooms.map((room) => (
              <li
                key={room.id}
                className="space-y-3 rounded-xl border border-[#DCD7CF] bg-white p-4 dark:border-[#40515A] dark:bg-[#1B2A32]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#B77952] dark:text-[#D79B72]">
                      Room {room.roomNumber} · {typeName(room)}
                    </p>
                    <h2 className="mt-0.5 truncate text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">{room.name}</h2>
                  </div>
                  <Badge status={room.status}>{STATUS_LABEL[room.status] || room.status}</Badge>
                </div>
                <div className="flex items-center justify-between text-sm text-[#38444B] dark:text-[#CDD5D8]">
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                    {formatCurrency(room.pricePerNight)} <span className="font-normal">/ night</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4" aria-hidden="true" /> {room.maxOccupancy} guests
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor={`status-${room.id}`} className="text-sm text-[#38444B] dark:text-[#CDD5D8]">
                    Status
                  </label>
                  <select
                    id={`status-${room.id}`}
                    value={room.status}
                    disabled={statusMutation.isPending}
                    onChange={(e) => statusMutation.mutate({ id: room.id, status: e.target.value })}
                    className={`${fieldClass} flex-1 cursor-pointer`}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/admin/rooms/${room.id}/edit`}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1F3442] text-sm font-semibold text-white dark:bg-[#B77952] dark:text-[#101A20]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
                  </Link>
                  <Link to={`/admin/rooms/${room.id}/images`} className={`${actionLink} min-h-11 justify-center`}>
                    <Camera className="h-4 w-4" aria-hidden="true" /> Photos
                  </Link>
                  <Link to={`/admin/rooms/${room.id}/maintenance`} className={`${actionLink} min-h-11 justify-center`}>
                    <Wrench className="h-4 w-4" aria-hidden="true" /> Maintenance
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeletingRoom(room)}
                    className={`${actionDanger} min-h-11 cursor-pointer justify-center`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(deletingRoom)}
        onClose={() => setDeletingRoom(null)}
        onConfirm={() => deleteMutation.mutate(deletingRoom.id)}
        title={`Delete room ${deletingRoom?.roomNumber || ''}?`}
        message="The room will be removed from your inventory. Rooms with bookings may not be deletable; set them to inactive instead."
        confirmText="Delete room"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
