import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, DoorOpen, Info, RefreshCw, Pencil } from 'lucide-react';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi, ALL_ROOMS_LIMIT } from '../../api/room.api.js';
import { roomTypeApi } from '../../api/roomType.api.js';
import { availabilityApi } from '../../api/availability.api.js';
import { calculateNights, getTodayDateString, isValidCalendarDate } from '../../utils/dateValidation.js';
import {
  getRoomCapacity,
  summarizeCapacity,
  estimateTotal,
  formatGuests,
  formatStayDate,
} from '../../utils/bookingFlow.js';
import { useBooking } from '../../hooks/useBooking.js';
import Alert from '../../components/ui/Alert.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import BookingSearch from '../../components/booking/BookingSearch.jsx';
import BookingStepper from '../../components/booking/BookingStepper.jsx';
import RoomCard from '../../components/booking/RoomCard.jsx';
import SelectionPanel from '../../components/booking/SelectionPanel.jsx';

const SORTS = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'capacity', label: 'Capacity: largest first' },
];

function sortRooms(rooms, sort) {
  const list = [...rooms];
  if (sort === 'price-asc') list.sort((a, b) => Number(a.pricePerNight) - Number(b.pricePerNight));
  if (sort === 'price-desc') list.sort((a, b) => Number(b.pricePerNight) - Number(a.pricePerNight));
  if (sort === 'capacity') list.sort((a, b) => getRoomCapacity(b) - getRoomCapacity(a));
  return list;
}

export default function PublicRoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [sort, setSort] = useState('recommended');
  const [editingSearch, setEditingSearch] = useState(false);

  const {
    searchCriteria,
    setSearchCriteria,
    selectedRooms,
    toggleRoomSelection,
    removeRoomSelection,
    clearRoomSelection,
    isRoomSelected,
  } = useBooking();

  const today = getTodayDateString();
  const checkIn = searchParams.get('checkIn') || searchCriteria.checkIn || '';
  const checkOut = searchParams.get('checkOut') || searchCriteria.checkOut || '';
  const adults = Number(searchParams.get('adults') || searchCriteria.adults || 2);
  const children = Number(searchParams.get('children') ?? searchCriteria.children ?? 0);
  const roomTypeId = searchParams.get('roomTypeId') || '';

  const datesInPast = isValidCalendarDate(checkIn) && checkIn < today;
  const hasValidDates =
    isValidCalendarDate(checkIn) && isValidCalendarDate(checkOut) && checkOut > checkIn && !datesInPast;
  const nights = hasValidDates ? calculateNights(checkIn, checkOut) : 0;

  // Keep the shared booking context in step with the URL so checkout reads the same stay
  useEffect(() => {
    if (!hasValidDates) return;
    if (
      searchCriteria.checkIn !== checkIn ||
      searchCriteria.checkOut !== checkOut ||
      searchCriteria.adults !== adults ||
      searchCriteria.children !== children ||
      searchCriteria.roomTypeId !== roomTypeId
    ) {
      setSearchCriteria({ checkIn, checkOut, adults, children, roomTypeId });
    }
  }, [hasValidDates, checkIn, checkOut, adults, children, roomTypeId, searchCriteria, setSearchCriteria]);

  const { data: lodge } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => (await lodgeApi.getAllLodges())?.data?.[0] || null,
  });

  const { data: roomTypesData } = useQuery({
    queryKey: ['public-room-types', lodge?.id],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodge.id),
    enabled: Boolean(lodge?.id),
  });
  const roomTypes = roomTypesData?.data || [];

  // Availability is searched by dates only. The backend would otherwise hide every room that
  // cannot hold the whole party by itself, which makes multi-room bookings impossible to find.
  // Party size is handled below as capacity guidance across the rooms the guest picks.
  const availability = useQuery({
    queryKey: ['public-availability', lodge?.id, checkIn, checkOut],
    queryFn: () =>
      availabilityApi.getAllAvailableRooms({
        lodgeId: lodge.id,
        checkIn,
        checkOut,
        limit: 100,
      }),
    enabled: Boolean(hasValidDates && lodge?.id),
    staleTime: 30 * 1000,
  });

  const catalog = useQuery({
    queryKey: ['public-rooms-catalog', lodge?.id],
    queryFn: () => roomApi.getRooms({ lodgeId: lodge.id, limit: ALL_ROOMS_LIMIT }),
    enabled: Boolean(!hasValidDates && lodge?.id),
  });

  const active = hasValidDates ? availability : catalog;
  const allRooms = useMemo(
    () => (hasValidDates ? availability.data?.data?.rooms : catalog.data?.data) || [],
    [hasValidDates, availability.data, catalog.data]
  );

  // Never present a stale selection as available. Rooms the backend no longer offers for
  // these dates are flagged (and block continuing); remaining rooms use fresh prices.
  const liveRooms = useMemo(
    () => new Map((hasValidDates ? availability.data?.data?.rooms || [] : []).map((r) => [r.id, r])),
    [hasValidDates, availability.data]
  );
  const availabilityKnown = hasValidDates && availability.isSuccess && !availability.isFetching;
  const unavailableSelected = availabilityKnown ? selectedRooms.filter((r) => !liveRooms.has(r.id)) : [];

  // Rooms that someone else now holds are dropped from the selection automatically, so the guest never has to
  // find and remove them by hand.
  const [releasedNotice, setReleasedNotice] = useState('');
  const unavailableKey = unavailableSelected.map((r) => r.id).join(',');
  useEffect(() => {
    if (!unavailableKey) return;
    const names = unavailableSelected.map((r) => r.name || `Room ${r.roomNumber}`);
    unavailableKey.split(',').forEach((id) => removeRoomSelection(id));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to fresh availability data from the server
    setReleasedNotice(
      `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} no longer available for these dates and ${
        names.length === 1 ? 'was' : 'were'
      } removed from your selection. Please choose another room.`
    );
    // unavailableSelected is derived from unavailableKey's inputs; the key is the change signal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unavailableKey, removeRoomSelection]);

  const effectiveSelected = selectedRooms
    .filter((r) => !availabilityKnown || liveRooms.has(r.id))
    .map((r) => (liveRooms.has(r.id) ? { ...r, ...liveRooms.get(r.id) } : r));

  const visibleRooms = useMemo(() => {
    const filtered = roomTypeId ? allRooms.filter((r) => r.roomTypeId === roomTypeId) : allRooms;
    return sortRooms(filtered, sort);
  }, [allRooms, roomTypeId, sort]);

  const partySize = adults + children;
  const largestRoom = allRooms.reduce((max, r) => Math.max(max, getRoomCapacity(r)), 0);
  const needsMultipleRooms = hasValidDates && largestRoom > 0 && partySize > largestRoom;
  const selectionTotal = estimateTotal(effectiveSelected, nights);
  const capacity = summarizeCapacity(effectiveSelected, adults, children);

  const handleSearch = ({ queryString }) => {
    setEditingSearch(false);
    setSearchParams(new URLSearchParams(queryString));
  };

  const handleCategory = (id) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('roomTypeId', id);
    else next.delete('roomTypeId');
    setSearchParams(next, { replace: true });
  };

  const handleContinue = () => {
    if (effectiveSelected.length === 0 || capacity.shortBy > 0 || unavailableSelected.length > 0) return;
    navigate('/checkout');
  };

  const detailsUrl = (room) => {
    const q = hasValidDates
      ? new URLSearchParams({ checkIn, checkOut, adults: String(adults), children: String(children) })
      : null;
    return `/rooms/${room.id}${q ? `?${q.toString()}` : ''}`;
  };

  return (
    <div className={`mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 `}>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Choose your rooms</h1>
          <p className="mt-1 text-sm text-foreground-secondary">
            {lodge?.name ? `${lodge.name}. ` : ''}Select as many rooms as your party needs.
          </p>
        </div>
        <BookingStepper current="select" />
      </div>

      {/* Search: compact summary that expands, so the room list starts high on small screens */}
      <div className="mb-6">
        {hasValidDates && !editingSearch ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
            <p className="text-sm font-semibold text-foreground">
              {formatStayDate(checkIn)} to {formatStayDate(checkOut)}
              <span className="font-normal text-foreground-secondary">
                {' '}
                · {nights} {nights === 1 ? 'night' : 'nights'} · {formatGuests(adults, children)}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setEditingSearch(true)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-semibold text-foreground hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Change
            </button>
          </div>
        ) : (
          <>
            {datesInPast && (
              <Alert
                type="info"
                className="mb-3"
                message="Your saved check-in date has passed. Choose new dates to see availability."
              />
            )}
            <BookingSearch
              initialCheckIn={datesInPast ? '' : checkIn}
              initialCheckOut={datesInPast ? '' : checkOut}
              initialAdults={adults}
              initialChildren={children}
              initialRoomTypeId={roomTypeId}
              onSearch={handleSearch}
              submitLabel="Update"
            />
          </>
        )}
      </div>

      {releasedNotice && (
        <Alert
          type="warning"
          className="mb-4"
          title="Selection updated"
          message={releasedNotice}
          onClose={() => setReleasedNotice('')}
        />
      )}

      {needsMultipleRooms && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <p>
            Your party of {partySize} is larger than any single room (up to {largestRoom} guests). Select several
            rooms; the panel tracks whether they hold everyone.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section aria-label="Available rooms" className="min-w-0 space-y-5">
          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {roomTypes.length > 1 ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0" role="group" aria-label="Filter by room type">
                {[{ id: '', name: 'All rooms' }, ...roomTypes].map((type) => {
                  const on = roomTypeId === type.id;
                  return (
                    <button
                      key={type.id || 'all'}
                      type="button"
                      onClick={() => handleCategory(type.id)}
                      aria-pressed={on}
                      className={`min-h-10 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        on
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-surface text-foreground hover:bg-surface-secondary'
                      }`}
                    >
                      {type.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <label htmlFor="room-sort" className="text-xs font-semibold text-foreground-secondary">
                Sort
              </label>
              <select
                id="room-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-10 cursor-pointer rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {active.isLoading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
              <Skeleton variant="card" count={3} />
            </div>
          ) : active.isError ? (
            <EmptyState
              icon={<AlertTriangle className="h-6 w-6 text-destructive" />}
              title="Could not load rooms"
              description={
                active.error?.response?.data?.message ||
                active.error?.message ||
                'Something went wrong while checking availability.'
              }
              actionLabel="Try again"
              onAction={() => active.refetch()}
            />
          ) : visibleRooms.length === 0 ? (
            <EmptyState
              icon={<DoorOpen className="h-6 w-6" />}
              title={hasValidDates ? 'No rooms available for these dates' : 'No rooms found'}
              description={
                hasValidDates
                  ? roomTypeId
                    ? 'Try a different room type or change your dates.'
                    : 'Every room is booked or under maintenance. Try different dates.'
                  : 'There are no active rooms to show right now.'
              }
              actionLabel={hasValidDates ? 'Change dates' : undefined}
              onAction={hasValidDates ? () => setEditingSearch(true) : undefined}
            />
          ) : (
            <>
              <p className="flex items-center gap-2 text-sm text-foreground-secondary" aria-live="polite">
                {visibleRooms.length} {visibleRooms.length === 1 ? 'room' : 'rooms'}
                {hasValidDates ? ' available' : ''}
                {availability.isFetching && hasValidDates && (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-label="Refreshing" />
                )}
              </p>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {visibleRooms.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    nights={nights}
                    hasDates={hasValidDates}
                    isSelected={isRoomSelected(room.id)}
                    fitsParty={hasValidDates && partySize > 0 ? getRoomCapacity(room) >= partySize : null}
                    detailsUrl={detailsUrl(room)}
                    onToggle={() =>
                      toggleRoomSelection({
                        ...room,
                        pricePerNight: Number(room.pricePerNight) || 0,
                      })
                    }
                  />
                ))}
              </div>
            </>
          )}
        </section>

        <SelectionPanel
          rooms={effectiveSelected}
          disabled={unavailableSelected.length > 0}
          checkIn={checkIn}
          checkOut={checkOut}
          nights={nights || 1}
          adults={adults}
          children={children}
          total={selectionTotal}
          onRemove={removeRoomSelection}
          onClear={clearRoomSelection}
          onContinue={handleContinue}
          continueLabel="Continue to details"
        />
      </div>
    </div>
  );
}
